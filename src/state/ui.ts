import { computed, signal } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { t } from '../i18n'
import { isWindows } from '../platform'
import { explainFileError } from '../core/fileErrors'

export interface DialogButton<T> {
  label: string
  value: T
  primary?: boolean
}

export interface DialogRequest {
  id: number
  title: string
  body: ComponentChildren
  buttons: DialogButton<unknown>[]
  /** When set, the dialog shows a text field and resolves with its value for the primary button. */
  input?: { label: string; password?: boolean; initial?: string }
  resolve: (value: unknown) => void
}

/** Requests waiting for an answer. One shows at a time, so none is ever dropped unanswered. */
export const dialogs = signal<DialogRequest[]>([])
export const dialog = computed(() => dialogs.value[0] ?? null)
let dialogSeq = 0

/** Fluent-style content dialog. Resolves with the clicked button's value (or null on Esc). */
export function showDialog<T>(opts: Omit<DialogRequest, 'id' | 'resolve' | 'buttons'> & { buttons: DialogButton<T>[] }): Promise<T | null> {
  return new Promise((resolve) => {
    dialogs.value = [...dialogs.value, { ...opts, id: ++dialogSeq, resolve: resolve as (v: unknown) => void } as DialogRequest]
  })
}

export async function promptText(title: string, label: string, opts: { password?: boolean; initial?: string; ok?: string } = {}): Promise<string | null> {
  const res = await showDialog<string | null>({
    title,
    body: null,
    input: { label, password: opts.password, initial: opts.initial },
    buttons: [
      { label: t('Cancel'), value: null },
      { label: opts.ok ?? t('OK'), value: '__input__', primary: true }
    ]
  })
  return res
}

export async function alertDialog(title: string, body: ComponentChildren): Promise<void> {
  await showDialog({ title, body, buttons: [{ label: t('OK'), value: true, primary: true }] })
}

export interface Toast {
  id: number
  text: string
  kind: 'info' | 'error'
}
export const toasts = signal<Toast[]>([])
let toastSeq = 0
export function toast(text: string, kind: Toast['kind'] = 'info'): void {
  const item = { id: ++toastSeq, text, kind }
  toasts.value = [...toasts.value, item]
  setTimeout(() => (toasts.value = toasts.value.filter((x) => x.id !== item.id)), kind === 'error' ? 7000 : 3500)
}

/** Runs something nobody waits for; if it fails, says so instead of doing nothing. */
export function report(work: Promise<unknown>): void {
  work.catch((e) => {
    console.error(e)
    toast(explainFileError(e, isWindows), 'error')
  })
}

const busyStack = signal<{ label: string }[]>([])
/** What's running, shown while it lasts; the most recent when several overlap. */
export const busy = computed(() => busyStack.value.at(-1)?.label ?? null)
export async function withBusy<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const entry = { label }
  busyStack.value = [...busyStack.value, entry]
  try {
    return await fn()
  } finally {
    busyStack.value = busyStack.value.filter((b) => b !== entry)
  }
}

/** The file the browser version is reading in, for its loading card. */
export const opening = signal<{ name: string; index: number; total: number } | null>(null)

export const findQuery = signal('')
export const findOpen = signal(false)
/** Bumped to put the cursor in the search box, also when it is open already. */
export const findFocus = signal(0)
export const settingsOpen = signal(false)
export const customizeOpen = signal(false)
export const menuOpen = signal<string | null>(null)
/** Narrow windows (phones) show the sidebar over the document, so it starts closed. */
export const narrowWindow = signal(typeof matchMedia !== 'undefined' && matchMedia('(max-width: 700px)').matches)
export const sidebarVisible = signal(!narrowWindow.peek())
export const slideshow = signal(false)

export interface ContextMenuItem {
  label: string
  /** The shortcut, as shown. */
  keys?: string
  run?: () => unknown
  disabled?: boolean
  /** Nested items (one level), e.g. "Copy to ▸ document". */
  items?: ContextMenuItem[]
}
/** Right-click menu; '-' entries are separators. */
export const contextMenu = signal<{ x: number; y: number; items: (ContextMenuItem | '-')[] } | null>(null)

/** Tools → Remove Sensitive Text (search-and-redact). */
export const redactTextOpen = signal(false)

/** Tools → Show Inspector (Ctrl+I). */
export const inspectorOpen = signal(false)

/** View → Signatures: the certificate signatures in a PDF. */
export const signaturesOpen = signal(false)

/** View → Ask AI: the AI sidebar (src/ui/ai). */
export const aiOpen = signal(false)

/** File → Clean Up PDF. */
export const cleanupOpen = signal(false)

/** File → Create Collage. */
export const collageOpen = signal(false)

/** File → Reduce File Size. */
export const reduceOpen = signal(false)
export const scanOpen = signal(false)

/** Help → Send Feedback. */
export const feedbackOpen = signal(false)

/** Pages → Header, Footer & Watermark. */
export const stampOpen = signal(false)
