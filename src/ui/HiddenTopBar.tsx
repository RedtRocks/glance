import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { contextMenu, menuOpen } from '../state/ui'
import { keysFor, runCommand } from '../state/commands'
import { displayCombo } from '../core/shortcuts'
import { pageDrag } from './dragState'
import { Icon } from './Icon'
import { t } from '../i18n'

/** Long enough that a pointer passing the edge, or pressing the handle, doesn't drop the bar. */
const OPEN_MS = 250
const CLOSE_MS = 400

/** Hides the top bar or puts it back; a keyboard user's focus goes to the button that undoes it. */
export function toggleTopBar(): void {
  const keyboard = !!document.activeElement?.matches(':focus-visible')
  void runCommand('view.hideTopBar')
  if (keyboard) requestAnimationFrame(() => document.querySelector<HTMLElement>('.top-handle, .hide-top-bar')?.focus())
}

export function withKeys(label: string, command: string): string {
  const k = keysFor(command)[0]
  return k ? t('{label} ({shortcut})', { label, shortcut: displayCombo(k) }) : label
}

/**
 * The tabs, menus and toolbar while the top bar is hidden (View → Hide Top Bar). They wait
 * above the window and slide over the document, without moving it, when the pointer rests at
 * the top edge or the keyboard reaches them (Tab, Ctrl+F). The handle puts the bar back.
 */
export function HiddenTopBar({ children }: { children: ComponentChildren }) {
  const bar = useRef<HTMLElement>(null)
  const timer = useRef(0)
  const [near, setNear] = useState(false)
  const [focused, setFocused] = useState(false)
  // A page being dragged needs the tabs to drop on.
  const shown = near || focused || !!menuOpen.value || !!pageDrag.value

  const later = (ms: number, run: () => void): void => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(run, ms)
  }
  const leave = (): void =>
    later(CLOSE_MS, () => {
      // One of the bar's menus is still open: look again later.
      if (contextMenu.peek() || bar.current?.querySelector('[aria-expanded="true"]')) leave()
      else setNear(false)
    })
  useEffect(() => () => clearTimeout(timer.current), [])

  const label = t('Show top bar')
  return (
    <>
      <div class="top-edge" onPointerEnter={() => later(OPEN_MS, () => setNear(true))} onPointerLeave={leave}>
        <button class="top-handle" aria-label={label} title={withKeys(label, 'view.hideTopBar')} onClick={toggleTopBar}>
          <Icon name="down" size={16} />
        </button>
      </div>
      <header
        ref={bar}
        class={`chrome top-over ${shown ? 'shown' : ''}`}
        onPointerEnter={() => {
          clearTimeout(timer.current)
          setNear(true)
        }}
        onPointerLeave={leave}
        // Only focus from the keyboard or in a text field: a clicked button keeps focus after
        // the pointer has gone.
        onFocusCapture={(e) => setFocused((e.target as HTMLElement).matches(':focus-visible'))}
        onBlurCapture={(e) => {
          if (!bar.current?.contains(e.relatedTarget as Node | null)) setFocused(false)
        }}
      >
        {children}
      </header>
    </>
  )
}
