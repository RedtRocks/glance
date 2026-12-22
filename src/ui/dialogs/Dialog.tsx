import { useEffect, useRef, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { dialog, dialogs } from '../../state/ui'

/** Open modals, the front one last: only that one answers the keyboard. */
const stack: symbol[] = []

/** Whether any modal is open, so shortcuts stay with it. */
export const modalShown = (): boolean => stack.length > 0

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

/** Fluent ContentDialog shell used by every modal in Glance. */
export function Modal({ title, children, footer, onClose, wide, class: extra }: { title: string; children: ComponentChildren; footer?: ComponentChildren; onClose: () => void; wide?: boolean; class?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const me = Symbol(title)
    stack.push(me)
    const box = ref.current!
    // A field to fill in first, then the main button; never Cancel just because it comes first.
    const first = box.querySelector<HTMLElement>('.modal-body :is(input:not([type="radio"]), input:checked, select, textarea):not(:disabled)') ?? box.querySelector<HTMLElement>('button.primary:not(:disabled)') ?? box.querySelector<HTMLElement>(FOCUSABLE) ?? box
    // On a touch screen focusing a field brings up the keyboard over the dialog, so only when typing is all it asks for.
    const more = box.querySelectorAll('.modal-body :is(input, select, textarea, button, canvas)').length > 1
    ;(more && matchMedia('(pointer: coarse)').matches ? box : first).focus()
    const key = (e: KeyboardEvent): void => {
      if (stack.at(-1) !== me) return
      if (e.key === 'Escape') {
        e.stopPropagation()
        close.current()
      } else if (e.key === 'Tab') {
        // Keep Tab inside the dialog.
        const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null)
        if (!items.length) return e.preventDefault()
        const at = items.indexOf(document.activeElement as HTMLElement)
        const edge = e.shiftKey ? at <= 0 : at < 0 || at === items.length - 1
        if (!edge) return
        e.preventDefault()
        items[e.shiftKey ? items.length - 1 : 0].focus()
      }
    }
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('keydown', key, true)
      stack.splice(stack.indexOf(me), 1)
      prev?.focus?.()
    }
  }, [])
  return (
    <div class="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div class={`modal ${wide ? 'wide' : ''} ${extra ?? ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <h2 class="modal-title">{title}</h2>
        <div class="modal-body">{children}</div>
        {footer && <div class="modal-footer">{footer}</div>}
      </div>
    </div>
  )
}

/** Renders the pending `showDialog` / `promptText` request. */
export function DialogHost() {
  const req = dialog.value
  const [text, setText] = useState('')
  useEffect(() => setText(req?.input?.initial ?? ''), [req])
  if (!req) return null
  const done = (value: unknown): void => {
    dialogs.value = dialogs.value.filter((d) => d !== req)
    req.resolve(value === '__input__' ? text : value)
  }
  const primary = req.buttons.find((b) => b.primary)
  return (
    <Modal
      key={req.id}
      title={req.title}
      onClose={() => done(null)}
      footer={req.buttons.map((b) => (
        <button key={b.label} class={`btn ${b.primary ? 'primary' : ''}`} onClick={() => done(b.value)}>
          {b.label}
        </button>
      ))}
    >
      {req.body && <div>{req.body}</div>}
      {req.input && (
        <label class="field">
          <span>{req.input.label}</span>
          <input
            type={req.input.password ? 'password' : 'text'}
            value={text}
            onInput={(e) => setText((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !primary) return
              // Or the key press would go on to press whatever gets the focus back.
              e.preventDefault()
              done(primary.value)
            }}
          />
        </label>
      )}
    </Modal>
  )
}
