import { activeId, docs, moveDoc, type Doc } from '../state/documents'
import { contextMenu, type ContextMenuItem } from '../state/ui'
import { closeDoc, openWithDialog } from '../state/actions'
import { Icon } from './Icon'
import { commandById, isVisible, keysFor, runCommand } from '../state/commands'
import { displayCombo } from '../core/shortcuts'
import { dropTabId } from './dragState'
import { settings, updateSettings } from '../state/settings'
import { t } from '../i18n'

function openTip(): string {
  const k = keysFor('file.open')[0]
  return k ? t('Open ({shortcut})', { shortcut: displayCombo(k) }) : t('Open')
}

function kindIcon(doc: Doc) {
  if (doc.kind === 'image') return <Icon name="image" size={16} />
  return <Icon name="document" size={16} />
}

function collapseTip(collapsed: boolean): string {
  const label = collapsed ? t('Expand tabs') : t('Collapse tabs')
  const k = keysFor('view.collapseTabs')[0]
  return k ? t('{label} ({shortcut})', { label, shortcut: displayCombo(k) }) : label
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
  const command = (id: string): ContextMenuItem[] => (isVisible(id) ? [{ label: t(commandById.get(id)!.label), run: () => runCommand(id), disabled: !doc.path.peek() }] : [])
  const file = [...command('file.showInFolder'), ...command('file.copyPath')]
  contextMenu.value = {
    x,
    y,
    items: [
      { label: t('Close Tab'), run: () => closeDoc(doc) },
      { label: t('Close Other Tabs'), run: () => closeAll(list.filter((d) => d !== doc)), disabled: list.length < 2 },
      { label: t('Close Tabs After This One'), run: () => closeAll(after), disabled: !after.length },
      ...(file.length ? (['-', ...file] as const) : [])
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
 * Collapsed tabs shrink to their icons; the open tab keeps its name when they run across the top.
 */
export function TabStrip({ vertical = false }: { vertical?: boolean }) {
  const list = docs.value
  const collapsed = settings.value.tabsCollapsed
  const toggle = (
    <button
      class="tab-collapse"
      aria-label={collapsed ? t('Expand tabs') : t('Collapse tabs')}
      aria-pressed={collapsed}
      title={collapseTip(collapsed)}
      onClick={() => updateSettings({ tabsCollapsed: !collapsed })}
    >
      <Icon name={vertical ? 'sidebar' : collapsed ? 'right' : 'left'} size={16} />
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
      class={`tabstrip ${vertical ? 'vertical' : ''} ${collapsed ? 'collapsed' : ''}`}
      role="tablist"
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
    >
      {vertical && (
        <div class="tab-head">
          {toggle}
          {newTab}
        </div>
      )}
      {list.map((doc) => {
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
            {kindIcon(doc)}
            <span class="tab-title">{doc.name.value}</span>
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
      {!vertical && newTab}
      {!vertical && <span class="tab-spacer" />}
      {!vertical && toggle}
    </div>
  )
}
