import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { commandById, isVisible, keysFor, runCommand } from '../state/commands'
import { displayCombo } from '../core/shortcuts'
import { menuOpen } from '../state/ui'
import { activeDoc } from '../state/documents'
import { clearRecent, recent } from '../state/recent'
import { openFiles } from '../state/actions'
import { baseName } from '../platform'
import { Icon } from './Icon'
import { KindIcon } from './KindIcon'
import { msg, t } from '../i18n'
import { isMenuBarMenu } from '../core/menus'
import { useInWindow } from './useInWindow'

/** A command id, '-' for a separator, or '#Heading' for a group heading. */
type Entry = string

/** Menu names and group headings, marked for translation (they're shown with t()). */
export const MENU_TEXT = [
  msg('File'), msg('Edit'), msg('View'), msg('Go'), msg('Pages'), msg('Markup'), msg('Image'), msg('Help'),
  msg('Sidebar'), msg('Page layout')
]

const HELP: Entry[] = ['help.feedback', 'help.github', '-', 'help.updates', 'help.about']
/** Stands for the Open Recent submenu. */
const RECENT = '@recent'
const ZOOM: Entry[] = ['view.zoomIn', 'view.zoomOut', 'view.actualSize', 'view.zoomToFit']

/** Each kind of file gets its own menu bar, like separate apps would. */
export const MENUS: Record<'none' | 'pdf' | 'image' | 'model' | 'preview' | 'notice', Record<string, Entry[]>> = {
  none: {
    File: ['file.open', RECENT, 'file.newFromClipboard', 'file.scan', 'file.newWindow', '-', 'file.batch', 'file.collage', '-', 'file.makeDefault', 'file.settings'],
    Help: HELP
  },
  pdf: {
    File: ['file.open', RECENT, 'file.openWith', 'file.newFromClipboard', 'file.scan', 'file.newWindow', '-', 'file.save', 'file.saveAs', 'file.versions', 'file.export', 'file.split', 'file.cleanup', 'file.reduce', '-', 'file.unlock', 'file.removePassword', '-', 'file.share', 'file.print', '-', 'file.showInFolder', 'file.copyPath', '-', 'file.close', '-', 'file.makeDefault', 'file.settings'],
    Edit: ['edit.undo', 'edit.redo', '-', 'edit.delete', 'edit.selectAll', '-', 'edit.find', 'edit.findNext', 'edit.findPrevious', '-', 'edit.addBookmark', '-', 'tools.ocr'],
    View: [
      '#Sidebar', 'view.hideSidebar', 'view.thumbnails', 'view.toc', 'view.notes', 'view.bookmarks', '-',
      '#Page layout', 'view.continuous', 'view.single', 'view.two', 'view.contactSheet', '-',
      ...ZOOM, '-',
      'view.darkPdf', 'view.hideTopBar', 'view.collapseTabs', 'view.sideTabs', 'view.fullscreen', 'view.slideshow', '-', 'view.inspector', 'view.askAi', 'view.signatures', 'view.customizeToolbar'
    ],
    Go: ['go.previous', 'go.next', 'go.first', 'go.last', 'go.page', '-', 'go.nextTab', 'go.previousTab'],
    Pages: [
      'edit.insertBlank', 'edit.insertFile', 'edit.duplicatePages', 'edit.deletePages', '-',
      'tools.rotateLeft', 'tools.rotateRight', '-', 'edit.stamps', '-', 'file.exportPages', 'file.split'
    ],
    Markup: [
      'tools.markup', 'tools.highlight', 'tools.text', 'tools.note', 'tools.signature', 'tools.certSign', '-',
      'tools.redact', 'tools.redactText', 'tools.applyRedactions'
    ],
    Help: HELP
  },
  image: {
    File: ['file.open', RECENT, 'file.openWith', 'file.newFromClipboard', 'file.scan', 'file.newWindow', '-', 'file.save', 'file.saveAs', 'file.versions', 'file.export', '-', 'image.setWallpaper', 'image.setLockScreen', '-', 'file.batch', 'file.collage', '-', 'file.share', 'file.print', '-', 'file.showInFolder', 'file.copyPath', '-', 'file.close', '-', 'file.makeDefault', 'file.settings'],
    Edit: ['edit.undo', 'edit.redo', '-', 'edit.copyImage', 'edit.delete', 'edit.invertSelection', '-', 'tools.copyImageText'],
    // Multi-page images (TIFF, comic archives) also get the sidebar and Go menu.
    View: ['view.hideSidebar', 'view.thumbnails', '-', ...ZOOM, '-', 'view.hideTopBar', 'view.collapseTabs', 'view.sideTabs', 'view.fullscreen', 'view.slideshow', '-', 'view.inspector', 'view.askAi', 'view.customizeToolbar'],
    Go: ['go.previous', 'go.next', 'go.first', 'go.last', 'go.page', '-', 'go.previousImage', 'go.nextImage', '-', 'go.nextTab', 'go.previousTab'],
    Image: [
      'tools.adjustColor', 'tools.adjustSize', '-',
      'tools.crop', 'tools.instantAlpha', 'tools.removeBackground', 'tools.copySubject', '-',
      'tools.rotateLeft', 'tools.rotateRight', 'tools.straighten', 'tools.flipHorizontal', 'tools.flipVertical'
    ],
    Markup: ['tools.markup', 'tools.text', 'tools.signature', '-', 'tools.redact', 'tools.applyRedactions'],
    Help: HELP
  },
  model: {
    File: ['file.open', RECENT, 'file.openWith', 'file.newFromClipboard', 'file.scan', 'file.newWindow', '-', 'file.export', '-', 'file.share', '-', 'file.showInFolder', 'file.copyPath', '-', 'file.close', '-', 'file.makeDefault', 'file.settings'],
    View: [...ZOOM, 'model.resetView', '-', 'model.view.front', 'model.view.back', 'model.view.left', 'model.view.right', 'model.view.top', 'model.view.bottom', '-', 'model.wireframe', 'model.autoRotate', 'model.shadow', 'model.grid', '-', 'view.hideTopBar', 'view.collapseTabs', 'view.sideTabs', 'view.fullscreen', '-', 'view.inspector', 'view.askAi', 'view.customizeToolbar'],
    Go: ['go.nextTab', 'go.previousTab'],
    Help: HELP
  },
  preview: {
    File: ['file.open', RECENT, 'file.openWith', 'file.newWindow', '-', 'file.share', 'file.print', '-', 'file.showInFolder', 'file.copyPath', '-', 'file.close', '-', 'file.makeDefault', 'file.settings'],
    Edit: ['edit.find', 'edit.findNext', 'edit.findPrevious'],
    View: [...ZOOM, '-', 'view.hideTopBar', 'view.collapseTabs', 'view.sideTabs', 'view.fullscreen', '-', 'view.inspector', 'view.askAi', 'view.customizeToolbar'],
    Go: ['go.previous', 'go.next', 'go.first', 'go.last', '-', 'go.nextTab', 'go.previousTab'],
    Help: HELP
  },
  notice: {
    File: ['file.open', RECENT, 'file.openWith', 'file.newFromClipboard', 'file.scan', 'file.newWindow', '-', 'file.showInFolder', 'file.copyPath', '-', 'file.close', '-', 'file.makeDefault', 'file.settings'],
    Go: ['go.nextTab', 'go.previousTab'],
    Help: HELP
  }
}

export function menusFor(kind: keyof typeof MENUS | undefined): Record<string, Entry[]> {
  return MENUS[kind ?? 'none']
}

/**
 * The entries that apply to the open file: hidden commands are dropped, then any
 * heading or separator left without commands under it.
 */
export function visibleEntries(items: Entry[]): Entry[] {
  const groups: Entry[][] = [[]]
  for (const id of items) {
    if (id === '-') groups.push([])
    else if (id === RECENT ? recent.value.length : id.startsWith('#') || isVisible(id)) groups[groups.length - 1].push(id)
  }
  return groups
    .map((g) => (g.some((id) => !id.startsWith('#')) ? g.filter((id, k) => !id.startsWith('#') || g.slice(k + 1).some((n) => !n.startsWith('#'))) : []))
    .filter((g) => g.length)
    .flatMap((g, k) => (k ? ['-', ...g] : g))
}

/** File → Open Recent, opening to the side. */
function RecentMenu({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const entry = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // Fixed beside its row: a File menu that scrolls would cut it off.
  useLayoutEffect(() => {
    if (!open || !list.current) return
    const row = entry.current!.getBoundingClientRect()
    const menu = list.current
    const left = row.right + 2 + menu.offsetWidth > innerWidth - 8 ? row.left - 2 - menu.offsetWidth : row.right + 2
    menu.style.left = `${Math.max(8, left)}px`
    menu.style.top = `${Math.max(8, Math.min(row.top - 5, innerHeight - 8 - menu.offsetHeight))}px`
  }, [open])
  return (
    <div class="menu-entry" ref={entry} onPointerEnter={() => setOpen(true)} onPointerLeave={() => setOpen(false)}>
      <button
        class="menu-item"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowRight') return
          e.preventDefault()
          e.stopPropagation()
          const entry = e.currentTarget.parentElement!
          setOpen(true)
          requestAnimationFrame(() => entry.querySelector<HTMLElement>('.submenu button')?.focus())
        }}
      >
        <span class="menu-check" />
        <span class="menu-label">{t('Open Recent')}</span>
        <span class="menu-keys"><Icon name="right" size={12} /></span>
      </button>
      {open && (
        <div class="menu submenu fixed plain" role="menu" ref={list}>
          {recent.value.map(({ path }) => (
            <button key={path} class="menu-item" role="menuitem" title={path} onClick={() => (onDone(), void openFiles([path]))}>
              <span class="menu-label"><KindIcon name={path} /> {baseName(path)}</span>
            </button>
          ))}
          <div class="menu-sep" role="separator" />
          <button class="menu-item" role="menuitem" onClick={() => (onDone(), clearRecent())}>
            <span class="menu-label">{t('Clear Recent Files')}</span>
          </button>
        </div>
      )}
    </div>
  )
}

/** Arrow keys inside an open menu; Left and Right go to the menus beside it. */
export function menuKey(e: KeyboardEvent, beside?: (dir: 1 | -1) => void): void {
  const menu = (e.target as HTMLElement).closest('.menu')
  const items = [...(menu?.querySelectorAll<HTMLElement>(':scope > .menu-item:not(:disabled), :scope > .menu-entry > .menu-item') ?? [])]
  const i = items.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') items[(i + (e.key === 'ArrowDown' ? 1 : items.length - (i < 0 ? 0 : 1))) % items.length]?.focus()
  else if (e.key === 'Home') items[0]?.focus()
  else if (e.key === 'End') items.at(-1)?.focus()
  else if (e.key === 'ArrowRight') beside?.(1)
  else if (e.key === 'ArrowLeft') {
    const entry = menu?.classList.contains('submenu') ? menu.closest('.menu-entry') : null
    if (entry) entry.querySelector<HTMLElement>('button')?.focus()
    else beside?.(-1)
  } else return
  e.preventDefault()
  e.stopPropagation()
}

export function MenuItems({ items, onDone, beside }: { items: Entry[]; onDone: () => void; beside?: (dir: 1 | -1) => void }) {
  const shown = visibleEntries(items)
  // The column for check marks takes no room in menus without any.
  const plain = !shown.some((id) => commandById.get(id)?.checked)
  const ref = useRef<HTMLDivElement>(null)
  useInWindow(ref)
  return (
    <div ref={ref} class={`menu ${plain ? 'plain' : ''}`} role="menu" onKeyDown={(e) => menuKey(e, beside)}>
      {shown.map((id, i) => {
        if (id === RECENT) return <RecentMenu key={i} onDone={onDone} />
        if (id === '-') return <div key={i} class="menu-sep" role="separator" />
        if (id.startsWith('#')) {
          const heading = id.slice(1) // marked in MENU_TEXT
          return <div key={i} class="menu-heading" role="presentation">{t(heading)}</div>
        }
        const cmd = commandById.get(id)
        if (!cmd) return null
        const enabled = cmd.enabled ? cmd.enabled() : true
        const checked = cmd.checked?.()
        const keys = keysFor(id)
        const radio = !!cmd.radio
        return (
          <button
            key={id}
            class="menu-item"
            role={radio ? 'menuitemradio' : checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={checked}
            disabled={!enabled}
            onClick={() => {
              onDone()
              void runCommand(id)
            }}
          >
            <span class="menu-check">{checked ? radio ? <span class="radio-dot" aria-hidden="true" /> : <Icon name="check" size={16} /> : null}</span>
            <span class="menu-label">{t(cmd.label)}</span>
            <span class="menu-keys">{keys[0] ? displayCombo(keys[0]) : ''}</span>
          </button>
        )
      })}
    </div>
  )
}

export function MenuBar() {
  const ref = useRef<HTMLDivElement>(null)
  const open = menuOpen.value

  const names = Object.entries(menusFor(activeDoc.value?.kind))
    .filter(([, items]) => visibleEntries(items).length > 0)
    .map(([name]) => name)
  const beside = (dir: 1 | -1): void => {
    const next = names[(names.indexOf(open ?? '') + dir + names.length) % names.length]
    ref.current?.querySelector<HTMLElement>(`[data-menu="${next}"]`)?.focus()
    if (open) menuOpen.value = next
  }

  useEffect(() => {
    if (!isMenuBarMenu(open)) return
    // Opened or changed with the keyboard: go straight to the first item.
    const button = ref.current?.querySelector<HTMLElement>(`[data-menu="${open}"]`)
    if (button?.matches(':focus-visible')) ref.current?.querySelector<HTMLElement>('.menu .menu-item:not(:disabled)')?.focus()
    const close = (e: PointerEvent): void => {
      if (!ref.current?.contains(e.target as Node)) menuOpen.value = null
    }
    const esc = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      menuOpen.value = null
      ref.current?.querySelector<HTMLElement>(`[data-menu="${open}"]`)?.focus()
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <div class="menubar" ref={ref} role="menubar">
      {Object.entries(menusFor(activeDoc.value?.kind))
        .filter(([, items]) => visibleEntries(items).length > 0)
        .map(([name, items]) => (
        <div class="menubar-entry" key={name}>
          <button
            class={`menubar-button ${open === name ? 'active' : ''}`}
            data-menu={name}
            aria-haspopup="menu"
            aria-expanded={open === name}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') menuOpen.value = name
              else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') beside(e.key === 'ArrowRight' ? 1 : -1)
              else return
              e.preventDefault()
              e.stopPropagation()
            }}
            onClick={() => (menuOpen.value = open === name ? null : name)}
            onPointerEnter={() => {
              if (open && open !== name) menuOpen.value = name
            }}
          >
            {t(name)}
          </button>
          {open === name && <MenuItems items={items} beside={beside} onDone={() => (menuOpen.value = null)} />}
        </div>
      ))}
    </div>
  )
}
