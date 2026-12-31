import { useLayoutEffect, useRef } from 'preact/hooks'
import { folderHints } from '../core/tabNames'
import { activeId, docs, moveDoc, type Doc } from '../state/documents'
import { contextMenu, type ContextMenuItem } from '../state/ui'
import * as platform from '../platform'
import { closeDoc, openWithDialog } from '../state/actions'
import { Icon } from './Icon'
import { KindIcon } from './KindIcon'
import { commandItems } from './documentMenu'
import { keysFor, runCommand } from '../state/commands'
import { displayCombo } from '../core/shortcuts'
import { dropTabId } from './dragState'
import { settings, updateSettings } from '../state/settings'
import { t } from '../i18n'

function openTip(): string {
  const k = keysFor('file.open')[0]
  return k ? t('Open ({shortcut})', { shortcut: displayCombo(k) }) : t('Open')
}

function tip(label: string, command: string): string {
  const k = keysFor(command)[0]
  return k ? t('{label} ({shortcut})', { label, shortcut: displayCombo(k) }) : label
}

/** Runs a command that swaps the tab bar for another control, and moves a keyboard user's focus there. */
export function changeTabs(command: 'view.collapseTabs' | 'view.sideTabs'): void {
  const keyboard = !!document.activeElement?.matches(':focus-visible')
  void runCommand(command)
  if (keyboard) requestAnimationFrame(() => document.querySelector<HTMLElement>(command === 'view.sideTabs' ? '.tab-side, .tab-switch' : '.tab-switch, .tab-collapse')?.focus())
}

/** Menu items that collapse or move the tab bar. */
export function tabBarItems(): ContextMenuItem[] {
  const { tabs, tabsCollapsed } = settings.peek()
  const keys = (id: string): string => (keysFor(id)[0] ? displayCombo(keysFor(id)[0]) : '')
  return [
    { label: tabsCollapsed ? t('Expand Tabs') : t('Collapse Tabs'), keys: keys('view.collapseTabs'), run: () => changeTabs('view.collapseTabs') },
    { label: tabs === 'side' ? t('Move Tabs to the Top') : t('Move Tabs to the Side'), keys: keys('view.sideTabs'), run: () => changeTabs('view.sideTabs') }
  ]
}

async function closeAll(list: Doc[]): Promise<void> {
  for (const doc of list) {
    await closeDoc(doc)
    // Cancelled in "Save changes?": keep the rest too.
    if (docs.peek().includes(doc)) return
  }
}

function tabMenu(doc: Doc, x: number, y: number): void {
  activeId.value = doc.id
  const list = docs.peek()
  const after = list.slice(list.indexOf(doc) + 1)
  const file = commandItems('file.showInFolder', 'file.copyPath')
  contextMenu.value = {
    x,
    y,
    items: [
      { label: t('Close Tab'), run: () => closeDoc(doc) },
      { label: t('Close Other Tabs'), run: () => closeAll(list.filter((d) => d !== doc)), disabled: list.length < 2 },
      { label: t('Close Tabs After This One'), run: () => closeAll(after), disabled: !after.length },
      ...(file.length ? (['-', ...file] as const) : []),
      ...(platform.isTauri ? (['-', ...tabBarItems()] as const) : [])
    ]
  }
}

/** Dragging a tab along the strip puts it somewhere else. */
function dragTab(e: PointerEvent, doc: Doc, vertical: boolean): void {
  const el = e.currentTarget as HTMLElement
  const at = (ev: PointerEvent): number => (vertical ? ev.clientY : ev.clientX)
  const start = at(e)
  let moving = false
  const move = (ev: PointerEvent): void => {
    if (!moving && Math.abs(at(ev) - start) < 8) return
    if (!moving) el.setPointerCapture(ev.pointerId)
    moving = true
    el.classList.add('moving')
    const others = [...el.parentElement!.querySelectorAll<HTMLElement>('[data-tab-id]')].filter((t) => t !== el)
    // As many tabs before it as have their middle before the pointer.
    moveDoc(doc.id, others.filter((o) => {
      const r = o.getBoundingClientRect()
      return at(ev) > (vertical ? r.top + r.height / 2 : r.left + r.width / 2)
    }).length)
  }
  const end = (): void => {
    el.classList.remove('moving')
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', end)
    window.removeEventListener('pointercancel', end)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', end)
  window.addEventListener('pointercancel', end)
}

function tabKey(e: KeyboardEvent, doc: Doc): void {
  if (e.target !== e.currentTarget) return
  const list = docs.peek()
  const i = list.indexOf(doc)
  const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]
  if (e.key === 'Delete') void closeDoc(doc)
  else if (step || e.key === 'Home' || e.key === 'End') {
    const next = step ? list[(i + step + list.length) % list.length] : list[e.key === 'Home' ? 0 : list.length - 1]
    activeId.value = next.id
    ;(e.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>(`[data-tab-id="${next.id}"]`)?.focus()
  } else return
  e.preventDefault()
  e.stopPropagation()
}

/**
 * `vertical`: the tabs run down the left side of the window (Settings → Customise → Tabs).
 * Collapsed side tabs shrink to their icons. Collapsed top tabs do too in the browser version;
 * in the desktop app they leave the window (TabSwitcher) and come back `floating` over the
 * command bar while pages are dragged.
 */
export function TabStrip({ vertical = false, floating = false }: { vertical?: boolean; floating?: boolean }) {
  const list = docs.value
  const hints = folderHints(list.map((d) => ({ name: d.name.value, path: d.path.value })))
  const strip = useRef<HTMLDivElement>(null)
  // More tabs than fit scroll; the open one is always in view.
  useLayoutEffect(() => {
    strip.current?.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeId.value, list.length])
  const collapsed = settings.value.tabsCollapsed && !floating
  const toggle = (
    <button
      class="tab-collapse"
      aria-label={collapsed ? t('Expand tabs') : t('Collapse tabs')}
      aria-pressed={collapsed}
      title={tip(collapsed ? t('Expand tabs') : t('Collapse tabs'), 'view.collapseTabs')}
      onClick={() => (platform.isTauri ? changeTabs('view.collapseTabs') : updateSettings({ tabsCollapsed: !collapsed }))}
    >
      <Icon name={vertical ? 'sidebar' : platform.isTauri ? 'up' : collapsed ? 'right' : 'left'} size={16} />
    </button>
  )
  const sideLabel = vertical ? t('Move tabs to the top') : t('Move tabs to the side')
  const side = platform.isTauri && (
    <button class="tab-side" aria-label={sideLabel} title={tip(sideLabel, 'view.sideTabs')} onClick={() => changeTabs('view.sideTabs')}>
      <Icon name={vertical ? 'tabsTop' : 'tabsSide'} size={16} />
      {vertical && <span class="tab-new-label">{t('Move to top')}</span>}
    </button>
  )
  const newTab = (
    <button class="tab-new" aria-label={t('Open file')} title={openTip()} onClick={() => void openWithDialog()}>
      <Icon name="add" size={16} />
      {vertical && <span class="tab-new-label">{t('Open file')}</span>}
    </button>
  )
  return (
    <div
      class={`tabstrip ${vertical ? 'vertical' : ''} ${collapsed ? 'collapsed' : ''} ${floating ? 'floating' : ''}`}
      onContextMenu={(e) => {
        // The empty part of the bar; a tab has its own menu.
        if (!platform.isTauri || (e.target as HTMLElement).closest('.tab, button')) return
        e.preventDefault()
        contextMenu.value = { x: e.clientX, y: e.clientY, items: tabBarItems() }
      }}
    >
      {vertical && (
        <div class="tab-head">
          {toggle}
          {newTab}
        </div>
      )}
      <div
        ref={strip}
        class="tab-list"
        role="tablist"
        aria-orientation={vertical ? 'vertical' : 'horizontal'}
        onWheel={(e) => {
          if (!vertical && !e.deltaX && !e.ctrlKey) e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        {list.map((doc, i) => {
          const active = doc.id === activeId.value
          return (
            <div
              key={doc.id}
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onKeyDown={(e) => tabKey(e, doc)}
              data-tab-id={doc.id}
              class={`tab ${active ? 'active' : ''} ${dropTabId.value === doc.id ? 'drop-target' : ''}`}
              title={doc.path.value ?? doc.name.value}
              onPointerDown={(e) => {
                if (e.button === 1) {
                  e.preventDefault()
                  void closeDoc(doc)
                } else if (e.button === 0) {
                  activeId.value = doc.id
                  dragTab(e, doc, vertical)
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault()
                const r = e.currentTarget.getBoundingClientRect()
                // The Menu key sends no position.
                const pointer = e.clientX || e.clientY
                tabMenu(doc, pointer ? e.clientX : r.left + 12, pointer ? e.clientY : r.bottom)
              }}
            >
              <KindIcon name={doc.path.value ?? doc.name.value} />
              <span class="tab-title">
                <span class="tab-name">{doc.name.value}</span>
                {hints[i] && <span class="tab-folder">{hints[i]}</span>}
              </span>
              {doc.dirty.value && <span class="tab-dirty" aria-label={t('Edited')}>•</span>}
              <button
                class="tab-close"
                tabIndex={-1}
                aria-label={t('Close {name}', { name: doc.name.value })}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => void closeDoc(doc)}
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          )
        })}
      </div>
      {!vertical && newTab}
      {!vertical && <span class="tab-spacer" />}
      {side}
      {!vertical && toggle}
    </div>
  )
}
