import { useEffect, useRef, useState } from 'preact/hooks'
import { activeDoc, activeId, docs, type Doc } from '../state/documents'
import { closeDoc, openWithDialog } from '../state/actions'
import { keysFor } from '../state/commands'
import { displayCombo } from '../core/shortcuts'
import { folderHints } from '../core/tabNames'
import { Icon } from './Icon'
import { KindIcon } from './KindIcon'
import { menuKey } from './MenuBar'
import { tabBarItems } from './TabStrip'
import { useInWindow } from './useInWindow'
import { t } from '../i18n'

function FileList({ onDone }: { onDone: (refocus?: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useInWindow(ref)
  useEffect(() => ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus(), [])
  const list = docs.value
  const hints = folderHints(list.map((d) => ({ name: d.name.value, path: d.path.value })))
  const openKeys = keysFor('file.open')[0]
  // Closing a file keeps the list open, with the keyboard on the file that is shown next.
  const close = async (doc: Doc): Promise<void> => {
    await closeDoc(doc)
    if (docs.peek().length) ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
  }
  return (
    <div ref={ref} class="menu plain tab-menu" role="menu" aria-label={t('Open files')} onKeyDown={(e) => menuKey(e)}>
      {list.map((doc, i) => (
        <div key={doc.id} class="menu-entry tab-row">
          <button
            class="menu-item"
            role="menuitemradio"
            aria-checked={doc.id === activeId.value}
            title={doc.path.value ?? doc.name.value}
            onClick={() => {
              activeId.value = doc.id
              onDone(true)
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Delete') return
              e.preventDefault()
              e.stopPropagation()
              void close(doc)
            }}
          >
            <span class="menu-label">
              <KindIcon name={doc.path.value ?? doc.name.value} /> {doc.name.value}
              {hints[i] && <span class="tab-folder"> {hints[i]}</span>}
            </span>
            <span class="menu-keys">{doc.dirty.value && <span class="tab-dirty" aria-label={t('Edited')}>•</span>}</span>
          </button>
          <button class="tab-close" tabIndex={-1} aria-label={t('Close {name}', { name: doc.name.value })} onClick={() => void close(doc)}>
            <Icon name="close" size={16} />
          </button>
        </div>
      ))}
      <div class="menu-sep" role="separator" />
      <button class="menu-item" role="menuitem" onClick={() => (onDone(), void openWithDialog())}>
        <span class="menu-label">{t('Open file')}</span>
        <span class="menu-keys">{openKeys ? displayCombo(openKeys) : ''}</span>
      </button>
      {tabBarItems().map((item) => (
        <button key={item.label} class="menu-item" role="menuitem" onClick={() => (void item.run?.(), onDone())}>
          <span class="menu-label">{item.label}</span>
          <span class="menu-keys">{item.keys}</span>
        </button>
      ))}
    </div>
  )
}

/** Stands in for the collapsed tab bar: the open file and how many there are, listing them all. */
export function TabSwitcher() {
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const done = (refocus = false): void => {
    setOpen(false)
    if (refocus) ref.current?.querySelector<HTMLElement>('.tab-switch')?.focus()
  }
  useEffect(() => {
    if (!open) return
    const press = (e: PointerEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') done(true)
    }
    window.addEventListener('pointerdown', press)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', press)
      window.removeEventListener('keydown', esc)
    }
  }, [open])

  const doc = activeDoc.value
  if (!doc) return null
  const count = docs.value.length
  const name = doc.name.value
  const label = t('{name}, {count, plural, one {# open file} other {# open files}}', { name, count })
  return (
    <div class="tab-switcher" ref={ref}>
      <button
        class={`tab-switch ${open ? 'active' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={doc.path.value ?? name}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown') return
          e.preventDefault()
          e.stopPropagation()
          setOpen(true)
        }}
      >
        <KindIcon name={doc.path.value ?? name} />
        <span class="tab-title">
          <span class="tab-name">{name}</span>
        </span>
        {doc.dirty.value && <span class="tab-dirty" aria-hidden="true">•</span>}
        {count > 1 && <span class="tab-count" aria-hidden="true">{count}</span>}
        <Icon name="chevronSmall" size={12} />
      </button>
      {open && <FileList onDone={done} />}
    </div>
  )
}
