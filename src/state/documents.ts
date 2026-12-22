import { batch, computed, signal, type Signal } from '@preact/signals'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { History } from './history'
import { openPdf, readOutline, PasswordRequired, type OutlineNode } from '../pdf/engine'
import { forgetBrowserFile, pathPolicy, releaseFile, type Probe } from '../platform'
import { remapPages, transformForImage, type Markup, type PageMap, type Redaction } from '../core/markup'
import type { Raster } from '../core/image/raster'
import type { Backdrop, CameraView, Lighting, Look } from '../model/viewer'
import { t } from '../i18n'
import type { Affine } from '../core/image/transform'
import { previewExt, previewFlavor, type PreviewFlavor } from '../core/previews'
import { pathKey } from '../core/paths'
import type { Protection } from '../core/protect'
import type { Finder } from './find'
import { toast } from './ui'

let seq = 0
const nextId = (): string => `doc${++seq}`

export type Zoom = number | 'fit-width' | 'fit-page'
export type ViewMode = 'continuous' | 'single' | 'two'
export type SidebarMode = 'thumbnails' | 'toc' | 'notes' | 'bookmarks' | 'none'

abstract class BaseDoc {
  readonly id = nextId()
  readonly name: Signal<string>
  /** On-disk path; null for documents that must be saved with Save As. */
  readonly path: Signal<string | null>
  readonly dirty = signal(false)
  readonly sidebar = signal<SidebarMode>('thumbnails')

  constructor(name: string, path: string | null) {
    this.name = signal(name)
    this.path = signal(path)
  }
}

export class PdfDoc extends BaseDoc implements MarkupHost {
  readonly kind = 'pdf' as const
  bytes: Uint8Array = new Uint8Array()
  password?: string
  /** Set when the PDF came from PostScript/EPS conversion or an .ai file. */
  readonly convertedFrom: string | null
  readonly proxy = signal<PDFDocumentProxy | null>(null)
  readonly pageCount = signal(0)
  /** Bumped whenever page content changes; thumbnails key their cache on it. */
  readonly revision = signal(0)
  readonly current = signal(0)
  readonly selection = signal<number[]>([])
  readonly zoom = signal<Zoom>('fit-width')
  /** Scale actually in effect (fit modes resolve to a number in the view). */
  readonly effectiveScale = signal(1)
  readonly viewMode = signal<ViewMode>('continuous')
  readonly outline = signal<OutlineNode[]>([])
  readonly contactSheet = signal(false)
  /** Scroll requests from page controls, sidebar, search and shortcuts. */
  readonly jump = signal<{ page: number; seq: number } | null>(null)
  /** The last request that was carried out: opening the tab again must not repeat it. */
  jumped = 0
  /** Where the reader was: the page at the top of the view and how far down it (0..1). */
  place = { page: 0, frac: 0, left: 0 }
  /** Editable markup, kept outside the page bytes until save (ADR 0003). */
  readonly markup = signal<Markup[]>([])
  /** Marked but not yet applied redactions (ADR 0005). */
  readonly redactions = signal<Redaction[]>([])
  readonly history = new History<Snapshot>(40)
  readonly historyVersion = signal(0)
  /**
   * Why the pages can't be changed: the author restricted the file, or its protection
   * is of a kind Glance can't take off. `bytes` then stay encrypted.
   */
  readonly locked = signal<'restricted' | 'unsupported' | null>(null)
  /** Set for a protected file that is open for editing: `bytes` are plain, and saving protects them again. */
  readonly protection = signal<Protection | null>(null)
  /** The protected file as it was read, for as long as `bytes` still say the same. */
  original: { file: Uint8Array; plain: Uint8Array } | null = null

  constructor(name: string, path: string | null, convertedFrom: string | null = null) {
    super(name, path)
    this.convertedFrom = convertedFrom
  }

  goTo(page: number): void {
    const p = Math.min(Math.max(page, 0), this.pageCount.peek() - 1)
    this.current.value = p
    this.jump.value = { page: p, seq: (this.jump.peek()?.seq ?? 0) + 1 }
  }

  /**
   * Shows these bytes. `commit` runs in the same step as the switch: anything watching
   * (autosave above all) must never see the new content while the document still says
   * it is unchanged, or it takes the edit for what is on disk and drops it.
   */
  async load(bytes: Uint8Array, commit?: () => void): Promise<void> {
    const proxy = await openPdf(bytes, this.password)
    const old = this.proxy.peek()
    batch(() => {
      this.bytes = bytes
      this.proxy.value = proxy
      this.pageCount.value = proxy.numPages
      this.current.value = Math.min(this.current.peek(), proxy.numPages - 1)
      this.selection.value = this.selection.peek().filter((i) => i < proxy.numPages)
      this.revision.value++
      commit?.()
    })
    readOutline(proxy).then((o) => (this.outline.value = o)).catch(() => (this.outline.value = []))
    if (old) void old.loadingTask.destroy()
  }

  /** The file's own bytes when nothing changed yet: certificate signatures cover these. */
  get signedBytes(): Uint8Array {
    return this.original && this.original.plain === this.bytes ? this.original.file : this.bytes
  }

  private lockedMessage(): string {
    return this.locked.peek() === 'restricted'
      ? t('This PDF is locked against changes. Choose Unlock Editing to enter its password.')
      : t('Glance can’t change PDFs with this kind of protection.')
  }

  private snapshot(): Snapshot {
    return { bytes: this.bytes, markup: this.markup.peek(), redactions: this.redactions.peek() }
  }

  /** Marks one more edit; call inside the batch that makes it. */
  private changed(): void {
    this.historyVersion.value++
    this.dirty.value = true
  }

  private async restore(snap: Snapshot): Promise<void> {
    const commit = (): void => {
      this.markup.value = snap.markup
      this.redactions.value = snap.redactions
      this.changed()
    }
    if (snap.bytes !== this.bytes) await this.load(snap.bytes, commit)
    else batch(commit)
  }

  private queue: Promise<unknown> = Promise.resolve()

  /**
   * Runs document operations one at a time, so e.g. Save issued right after Rotate
   * waits for the rotation instead of writing the old bytes.
   */
  exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn)
    this.queue = run.catch(() => undefined)
    return run
  }

  /** Waits for operations already started, so closing right after Rotate sees the edit. */
  settled(): Promise<void> {
    return this.exclusive(async () => undefined)
  }

  /**
   * Bytes including form values typed into the page since the last load. Page
   * operations start from these so filled-in fields are never lost.
   */
  async currentBytes(): Promise<Uint8Array> {
    const proxy = this.proxy.peek()
    if (proxy && proxy.annotationStorage.size > 0 && this.formsEdited) {
      this.bytes = await proxy.saveDocument()
      this.formsEdited = false
    }
    return this.bytes
  }
  formsEdited = false

  /**
   * Applies a byte-level operation as one undoable step. `pages` tells where each
   * old page ended up, so markup and redactions stay on their pages.
   */
  async apply(
    label: string,
    op: (bytes: Uint8Array) => Promise<Uint8Array | { bytes: Uint8Array; markup?: Markup[]; pages?: PageMap }>,
    pages?: PageMap
  ): Promise<void> {
    return this.exclusive(() => this.applyNow(label, op, pages))
  }

  private async applyNow(
    label: string,
    op: (bytes: Uint8Array) => Promise<Uint8Array | { bytes: Uint8Array; markup?: Markup[]; pages?: PageMap }>,
    pages?: PageMap
  ): Promise<void> {
    if (this.locked.peek()) throw new Error(this.lockedMessage())
    const before = this.snapshot()
    const result = await op(await this.currentBytes())
    const next = result instanceof Uint8Array ? { bytes: result } : result
    await this.load(next.bytes, () => {
      pages ??= next.pages
      if (pages) {
        this.markup.value = remapPages(this.markup.peek(), pages)
        this.redactions.value = remapPages(this.redactions.peek(), pages)
      }
      if (next.markup?.length) this.markup.value = [...this.markup.peek(), ...next.markup]
      this.history.push(label, before)
      this.changed()
    })
  }

  /** Markup/redaction edits: no page re-render, still one undo step each. */
  edit(label: string, change: { markup?: Markup[]; redactions?: Redaction[] }): void {
    if (this.locked.peek()) return toast(this.lockedMessage())
    batch(() => {
      this.history.push(label, this.snapshot())
      if (change.markup) this.markup.value = change.markup
      if (change.redactions) this.redactions.value = change.redactions
      this.changed()
    })
  }

  async undo(): Promise<void> {
    return this.exclusive(() => this.step('undo'))
  }

  async redo(): Promise<void> {
    return this.exclusive(() => this.step('redo'))
  }

  private async step(dir: 'undo' | 'redo'): Promise<void> {
    const entry = dir === 'undo' ? this.history.undo(this.snapshot()) : this.history.redo(this.snapshot())
    if (entry) await this.restore(entry.state)
  }

}

interface Snapshot {
  bytes: Uint8Array
  markup: Markup[]
  redactions: Redaction[]
}

/** What the markup layer needs from a document (PDF pages or an image). */
export interface MarkupHost {
  readonly id: string
  readonly markup: Signal<Markup[]>
  readonly redactions: Signal<Redaction[]>
  edit(label: string, change: { markup?: Markup[]; redactions?: Redaction[] }): void
}

interface ImageSnapshot {
  raster: Raster | null
  markup: Markup[]
  redactions: Redaction[]
}

/** Formats Glance can write back in place (see src-tauri/src/encode.rs). */
export const WRITABLE_IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'jfif', 'webp', 'bmp', 'dib', 'tif', 'tiff', 'tga', 'qoi', 'ico']

export class ImageDoc extends BaseDoc implements MarkupHost {
  readonly kind = 'image' as const
  readonly probe: Probe
  readonly pageCount: Signal<number>
  readonly current = signal(0)
  readonly selection = signal<number[]>([])
  readonly zoom = signal<number | 'fit'>('fit')
  readonly effectiveScale = signal(1)
  /** Display rotation for view-only images (editable images rotate their pixels). */
  readonly rotation = signal(0)
  readonly natural = signal<{ width: number; height: number } | null>(null)
  readonly notice: string | null
  /** Decoded pixels, created on the first edit; until then the <img> path is used. */
  readonly raster = signal<Raster | null>(null)
  readonly markup = signal<Markup[]>([])
  readonly redactions = signal<Redaction[]>([])
  readonly history = new History<ImageSnapshot>(12)
  readonly historyVersion = signal(0)
  /** Where the reader was when zoomed in, so coming back to the tab returns there. */
  place: { top: number; left: number } | null = null
  /** Temporary pixels shown instead of `raster` (live Adjust Color preview). */
  readonly preview = signal<Raster | null>(null)

  constructor(probe: Probe, notice: string | null = null) {
    super(probe.name, probe.path)
    this.probe = probe
    this.pageCount = signal(Math.max(1, probe.pages))
    this.notice = notice
    if (this.pageCount.value <= 1) this.sidebar.value = 'none'
  }

  /** Multi-page images (TIFF, CBZ) and EPS previews are view-only for now. */
  get editable(): boolean {
    return this.pageCount.peek() <= 1 && !this.notice
  }

  get writableInPlace(): boolean {
    const ext = /\.([^.\\/]+)$/.exec(this.path.peek() ?? '')?.[1]?.toLowerCase() ?? ''
    return WRITABLE_IMAGE_EXTS.includes(ext)
  }

  private queue: Promise<unknown> = Promise.resolve()
  exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn)
    this.queue = run.catch(() => undefined)
    return run
  }

  /** Waits for operations already started. */
  settled(): Promise<void> {
    return this.exclusive(async () => undefined)
  }

  private snapshot(): ImageSnapshot {
    return { raster: this.raster.peek(), markup: this.markup.peek(), redactions: this.redactions.peek() }
  }

  /**
   * Replaces the pixels as one undoable step. `op` must not mutate its input. When the
   * pixels move (rotate, crop, resize…), `geometry` gives the pixel-space map from old
   * to new so markup and redactions move with them in the same step.
   */
  async applyPixels(label: string, op: (r: Raster) => Promise<Raster> | Raster, geometry?: (before: Raster, after: Raster) => Affine): Promise<void> {
    return this.exclusive(async () => {
      const current = this.raster.peek()
      if (!current) throw new Error('image not loaded')
      const next = await op(current)
      batch(() => {
        this.history.push(label, this.snapshot())
        if (geometry && (this.markup.peek().length || this.redactions.peek().length)) {
          const moved = transformForImage(this.markup.peek(), this.redactions.peek(), geometry(current, next), current, next)
          this.markup.value = moved.markup
          this.redactions.value = moved.redactions
        }
        this.raster.value = next
        this.natural.value = { width: next.width, height: next.height }
        this.historyVersion.value++
        this.dirty.value = true
      })
    })
  }

  edit(label: string, change: { markup?: Markup[]; redactions?: Redaction[] }): void {
    batch(() => {
      this.history.push(label, this.snapshot())
      if (change.markup) this.markup.value = change.markup
      if (change.redactions) this.redactions.value = change.redactions
      this.historyVersion.value++
      this.dirty.value = true
    })
  }

  private restore(s: ImageSnapshot): void {
    batch(() => {
      this.raster.value = s.raster
      if (s.raster) this.natural.value = { width: s.raster.width, height: s.raster.height }
      this.markup.value = s.markup
      this.redactions.value = s.redactions
      this.historyVersion.value++
      this.dirty.value = true
    })
  }

  async undo(): Promise<void> {
    const e = this.history.undo(this.snapshot())
    if (e) this.restore(e.state)
  }

  async redo(): Promise<void> {
    const e = this.history.redo(this.snapshot())
    if (e) this.restore(e.state)
  }
}

export interface NoticeAction {
  label: string
  run: () => void
}

/** Stand-in tab for files Glance can't show yet, with an explanation and next steps. */
export class NoticeDoc extends BaseDoc {
  readonly kind = 'notice' as const
  constructor(
    name: string,
    path: string | null,
    readonly title: string,
    readonly message: string,
    readonly actions: NoticeAction[] = []
  ) {
    super(name, path)
    this.sidebar.value = 'none'
  }
}

/** A 3D model (GLB, OBJ, STL, …), shown in the lazy-loaded three.js viewer. */
export class ModelDoc extends BaseDoc {
  readonly kind = 'model' as const
  readonly probe: Probe
  readonly pageCount = signal(1)
  readonly current = signal(0)
  readonly wireframe = signal(false)
  readonly autoRotate = signal(false)
  readonly lighting = signal<Lighting>('studio')
  readonly backdrop = signal<Backdrop>('theme')
  readonly look = signal<Look>('original')
  readonly shadow = signal(false)
  readonly grid = signal(false)
  /** View requests from commands (zoom in/out, reset); the view consumes them. */
  readonly viewRequest = signal<{ kind: 'zoom'; dir: 1 | -1 } | { kind: 'reset' } | { kind: 'view'; view: CameraView } | { kind: 'snapshot' } | null>(null)
  constructor(probe: Probe) {
    super(probe.name, probe.path)
    this.probe = probe
    this.sidebar.value = 'none'
  }
}

/** A file previewed read-only as HTML by the lazy-loaded preview/render.ts: Office files, text, Markdown, media, books, fonts or email. */
export class PreviewDoc extends BaseDoc {
  readonly kind = 'preview' as const
  readonly probe: Probe
  readonly flavor: PreviewFlavor
  /** Slides in a deck or sheets in a workbook, once the file is laid out; 1 for Word. */
  readonly pageCount = signal(1)
  readonly current = signal(0)
  readonly zoom = signal(1)
  /** Searches what's shown; set by the view once the file is laid out. */
  readonly finder = signal<Finder | null>(null)
  /** Lays the file out for paper; set by the view, null where printing makes no sense. */
  print: (() => HTMLElement | Promise<HTMLElement>) | null = null
  /** More about the file, for the Inspector. */
  readonly facts = signal<Record<string, string | number>>({})
  /** Where the reader was, so coming back to the tab returns there. */
  place: { top: number; left: number } | null = null
  /** Sheet names for a workbook's tabs. */
  readonly sheetNames = signal<string[]>([])
  constructor(probe: Probe) {
    super(probe.name, probe.path)
    this.probe = probe
    this.flavor = previewFlavor(previewExt(probe.name)) ?? 'text'
    this.sidebar.value = 'none'
  }
}

export type Doc = PdfDoc | ImageDoc | NoticeDoc | ModelDoc | PreviewDoc

export const docs = signal<Doc[]>([])
export const activeId = signal<string | null>(null)
export const activeDoc = computed(() => docs.value.find((d) => d.id === activeId.value) ?? null)

export function addDoc(doc: Doc, activate = true): void {
  docs.value = [...docs.value, doc]
  if (activate) activeId.value = doc.id
}

/** Puts a tab at another place in the strip. */
export function moveDoc(id: string, to: number): void {
  const list = [...docs.peek()]
  const from = list.findIndex((d) => d.id === id)
  if (from < 0 || from === to) return
  const [doc] = list.splice(from, 1)
  list.splice(to, 0, doc)
  docs.value = list
}

export function removeDoc(id: string): void {
  const list = docs.value
  const idx = list.findIndex((d) => d.id === id)
  if (idx < 0) return
  const doc = list[idx]
  if (doc.kind === 'pdf') void doc.proxy.peek()?.loadingTask.destroy()
  const path = doc.path.peek() ?? (doc.kind === 'pdf' ? doc.convertedFrom : null)
  if (path) {
    void releaseFile(path)
    // Release browser files and cached pages, including desktop HEIF decoded in the webview.
    forgetBrowserFile(path)
  }
  const next = list.filter((d) => d.id !== id)
  docs.value = next
  if (activeId.value === id) activeId.value = next[Math.min(idx, next.length - 1)]?.id ?? null
}

export function findByPath(path: string): Doc | undefined {
  const norm = pathKey(path, pathPolicy)
  return docs.value.find((d) => d.path.value !== null && pathKey(d.path.value, pathPolicy) === norm)
}

export { PasswordRequired }
