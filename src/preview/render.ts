/**
 * Read-only previews drawn as HTML into a container. Loaded only when such a file
 * is opened (see ui/views/PreviewView.tsx).
 *
 *   Word          docx-preview (Apache-2.0); Word 97-2003 .doc in preview/doc.ts
 *   PowerPoint    @aiden0z/pptx-renderer (Apache-2.0); the text of 97-2003 .ppt slides in preview/ppt.ts
 *   Excel         preview/xlsx.ts, Excel 97-2003 in preview/xls.ts; CSV and TSV are parsed here
 *   Text, code    preview/text.ts, highlight.js (BSD-3-Clause)
 *   Markdown      preview/markdown.ts, marked (MIT) and DOMPurify (Apache-2.0)
 *   Video, audio  preview/media.ts, the web view's own players
 *   EPUB          preview/ebook.ts
 *   Fonts         preview/font.ts
 *   Email         preview/email.ts, postal-mime (MIT-0) and @kenjiuno/msgreader (Apache-2.0)
 */
import type { PreviewFlavor } from '../core/previews'
import { previewExt } from '../core/previews'
import * as platform from '../platform'
import { matchRanges, revealRange, showMatches } from '../ui/findHighlight'
import type { GridSheet } from './grid'
import { t } from '../i18n'

export interface PreviewRendering {
  /** Pages (Word), slides, sheets or chapters. */
  pageCount: number
  /** Sheet names, for a workbook's tabs. */
  sheetNames: string[]
  goTo(index: number): void
  setZoom(scale: number): void
  /** Marks every match and returns how many there are; undefined where there is no text. */
  find?(query: string): number
  showMatch?(index: number): void | Promise<void>
  /** The file laid out for paper. */
  print?(): HTMLElement | Promise<HTMLElement>
  /** Extra lines for the Inspector. */
  facts?(): Record<string, string | number>
  dispose(): void
}

export interface RenderOptions {
  /** The element that scrolls; slides use it to track which one is in view. */
  scroller: HTMLElement
  onCurrent(index: number): void
  /** Opens a web or mail link outside the app. */
  openLink(href: string): void
  /** Opens a file carried inside this one (an email attachment) in its own tab. */
  openAttachment(name: string, bytes: Uint8Array): void
}

export interface PreviewFile {
  name: string
  path: string
}

export async function renderPreview(flavor: PreviewFlavor, file: PreviewFile, container: HTMLElement, opts: RenderOptions): Promise<PreviewRendering> {
  container.replaceChildren()
  const ext = previewExt(file.name)
  // Players stream the file themselves; everything else reads it whole.
  if (flavor === 'video' || flavor === 'audio') return (await import('./media')).renderMedia(flavor, file, container)
  const bytes = await platform.readFile(file.path)
  let rendering: PreviewRendering
  switch (flavor) {
    case 'word':
      rendering = ext === 'doc' || ext === 'dot' ? await renderLegacyWord(bytes, container, opts) : await renderWord(bytes, container, opts)
      break
    case 'slides':
      rendering = ['ppt', 'pps', 'pot'].includes(ext) ? await renderLegacySlides(bytes, container, opts) : await renderSlides(bytes, container, opts)
      break
    case 'sheets':
      rendering = await renderSheets(ext, bytes, container, opts)
      break
    case 'text':
      rendering = await (await import('./text')).renderText(ext, bytes, container)
      break
    case 'markdown':
      rendering = await (await import('./markdown')).renderMarkdown(bytes, container)
      break
    case 'ebook':
      rendering = await (await import('./ebook')).renderEbook(bytes, container, opts)
      break
    case 'font':
      rendering = await (await import('./font')).renderFont(ext, file.name, bytes, container)
      break
    case 'email':
      rendering = await (await import('./email')).renderEmail(ext, bytes, container, opts)
      break
  }
  defuseLinks(container)
  return flavor === 'font' ? rendering : { ...htmlText(container, opts.scroller), ...rendering }
}

/** Find and print for previews that are plain HTML from start to end. */
function htmlText(container: HTMLElement, scroller: HTMLElement): Pick<PreviewRendering, 'find' | 'showMatch' | 'print'> {
  let ranges: Range[] = []
  return {
    find: (query) => {
      ranges = matchRanges(container, query)
      showMatches(container, ranges)
      return ranges.length
    },
    showMatch: (i) => {
      showMatches(container, ranges, i)
      revealRange(ranges[i], scroller)
    },
    print: () => {
      const copy = container.cloneNode(true) as HTMLElement
      // On paper everything is at its own size, whatever the zoom on screen.
      for (const el of copy.querySelectorAll<HTMLElement>('[style*="zoom"]')) el.style.zoom = ''
      return copy
    }
  }
}

/** Zooms a block of HTML with CSS zoom; most previews need nothing more. */
export function zoomable(el: HTMLElement, dispose: () => void = () => {}, pageCount = 1): PreviewRendering {
  return {
    pageCount,
    sheetNames: [],
    goTo: () => {},
    setZoom: (scale) => (el.style.zoom = String(scale)),
    dispose
  }
}

/**
 * Links in a document are the file author's, not ours: only web and mail links
 * survive, and they open outside the app (the view hands clicks to the platform).
 */
export function defuseLinks(root: HTMLElement): void {
  for (const a of root.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = a.getAttribute('href') ?? ''
    if (href.startsWith('#')) continue
    if (!/^(https?:|mailto:)/i.test(href)) a.removeAttribute('href')
  }
}

// ---------------------------------------------------------------------------
// Word

async function renderWord(bytes: Uint8Array, container: HTMLElement, opts: RenderOptions): Promise<PreviewRendering> {
  const { renderAsync } = await import('docx-preview')
  const styles = document.createElement('div')
  const body = document.createElement('div')
  body.className = 'office-word'
  container.append(styles, body)
  await renderAsync(bytes, body, styles, {
    className: 'docx',
    inWrapper: true,
    breakPages: true,
    ignoreLastRenderedPageBreak: true,
    experimental: true,
    useBase64URL: true,
    renderChanges: false,
    renderComments: false,
    // Embedded HTML fragments: never shown.
    renderAltChunks: false
  })
  const pages = () => [...body.querySelectorAll<HTMLElement>('section.docx')]
  const observer = trackCurrent(pages(), opts)
  return {
    pageCount: Math.max(1, pages().length),
    sheetNames: [],
    goTo: (i) => pages()[i]?.scrollIntoView({ block: 'start' }),
    setZoom: (scale) => (body.style.zoom = String(scale)),
    dispose: () => observer.disconnect()
  }
}

/** Word 97-2003: the text and its basic formatting on plain pages, one per page break. */
async function renderLegacyWord(bytes: Uint8Array, container: HTMLElement, opts: RenderOptions): Promise<PreviewRendering> {
  const { readDoc, DocError } = await import('./doc')
  let blocks
  try {
    blocks = readDoc(bytes)
  } catch (e) {
    if (e instanceof DocError) throw new Error(e.message === 'encrypted' ? t('The document is password-protected.') : t('This isn’t a Word 97-2003 document.'))
    throw e
  }
  const body = document.createElement('div')
  body.className = 'office-word'
  const wrapper = document.createElement('div')
  wrapper.className = 'docx-wrapper doc-legacy'
  body.append(wrapper)
  container.append(body)
  const newPage = (): HTMLElement => {
    const section = document.createElement('section')
    section.className = 'docx'
    wrapper.append(section)
    return section
  }
  let page = newPage()
  for (const b of blocks) {
    if (b.type === 'break') page = newPage()
    else if (b.type === 'table') {
      const table = document.createElement('table')
      for (const row of b.rows) {
        const tr = table.insertRow()
        for (const cell of row) tr.insertCell().append(...cell.map(legacyParagraph))
      }
      page.append(table)
    } else page.append(legacyParagraph(b))
  }
  const pages = () => [...wrapper.querySelectorAll<HTMLElement>('section.docx')]
  const observer = trackCurrent(pages(), opts)
  return {
    pageCount: pages().length,
    sheetNames: [],
    goTo: (i) => pages()[i]?.scrollIntoView({ block: 'start' }),
    setZoom: (scale) => (body.style.zoom = String(scale)),
    dispose: () => observer.disconnect()
  }
}

function legacyParagraph(p: import('./doc').DocParagraph): HTMLElement {
  const el = document.createElement(p.heading ? `h${Math.min(p.heading, 6)}` : 'p')
  if (p.align) el.style.textAlign = p.align
  if (p.marker) {
    el.classList.add('list')
    el.style.paddingLeft = `${1.5 + (p.level ?? 0) * 1.5}em`
    const marker = document.createElement('span')
    marker.className = 'marker'
    marker.textContent = p.marker
    el.append(marker)
  }
  for (const r of p.runs) {
    const span = document.createElement(r.link && /^(https?:|mailto:)/i.test(r.link) ? 'a' : 'span')
    if (span instanceof HTMLAnchorElement) span.href = r.link!
    span.textContent = r.text
    const st = span.style
    if (r.bold) st.fontWeight = '700'
    if (r.italic) st.fontStyle = 'italic'
    if (r.underline || r.strike) st.textDecoration = [r.underline && 'underline', r.strike && 'line-through'].filter(Boolean).join(' ')
    if (r.size) st.fontSize = `${r.size}pt`
    if (r.color) st.color = r.color
    el.append(span)
  }
  // An empty paragraph still takes a line.
  if (!p.runs.length) el.append(document.createElement('br'))
  return el
}

/** Reports the page, slide or chapter that fills most of the view. */
export function trackCurrent(items: HTMLElement[], opts: RenderOptions): IntersectionObserver {
  const ratios = new Map<Element, number>()
  const observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) ratios.set(e.target, e.intersectionRatio)
      let best = -1
      let bestRatio = 0
      items.forEach((el, i) => {
        const r = ratios.get(el) ?? 0
        if (r > bestRatio) [best, bestRatio] = [i, r]
      })
      if (best >= 0) opts.onCurrent(best)
    },
    { root: opts.scroller, threshold: [0, 0.25, 0.5, 0.75, 1] }
  )
  for (const el of items) observer.observe(el)
  return observer
}

// ---------------------------------------------------------------------------
// PowerPoint

async function renderSlides(bytes: Uint8Array, container: HTMLElement, opts: RenderOptions): Promise<PreviewRendering> {
  const { PptxViewer, RECOMMENDED_ZIP_LIMITS } = await import('@aiden0z/pptx-renderer')
  const host = document.createElement('div')
  host.className = 'office-slides'
  container.append(host)
  const viewer = await PptxViewer.open(bytes, host, {
    zipLimits: RECOMMENDED_ZIP_LIMITS,
    fitMode: 'contain',
    scrollContainer: opts.scroller,
    lazySlides: true,
    lazyMedia: true,
    listOptions: { windowed: true },
    onSlideChange: (i) => opts.onCurrent(i)
  })
  let hits: ReturnType<typeof viewer.searchText> = []
  let wanted = ''
  let seq = 0
  return {
    pageCount: Math.max(1, viewer.slideCount),
    sheetNames: [],
    goTo: (i) => void viewer.goToSlide(i),
    setZoom: (scale) => void viewer.setZoom(Math.round(scale * 100)),
    // Only slides near the view exist as HTML, so the viewer searches the deck itself.
    find: (query) => {
      seq++
      wanted = query.trim()
      hits = wanted ? viewer.searchText(wanted) : []
      showMatches(host, matchRanges(host, wanted))
      return hits.length
    },
    showMatch: async (i) => {
      const run = ++seq
      viewer.clearSearchHighlights()
      // The viewer finds the text box; the words in it are marked like everywhere else.
      const box = await viewer.highlightSearchResult(hits[i], { className: 'slide-match', scrollIntoView: { block: 'center' } })
      if (run !== seq || !box) return
      const ranges = matchRanges(host, wanted)
      const area = box.element.getBoundingClientRect()
      const at = ranges.findIndex((r) => {
        const m = r.getBoundingClientRect()
        return m.top >= area.top - 4 && m.left >= area.left - 4 && m.bottom <= area.bottom + 40 && m.right <= area.right + 40
      })
      showMatches(host, ranges, at)
      if (at >= 0) revealRange(ranges[at], opts.scroller)
    },
    print: () => {
      const all = document.createElement('div')
      all.className = 'print-slides'
      for (let i = 0; i < viewer.slideCount; i++) {
        const page = document.createElement('div')
        page.className = 'print-slide'
        page.style.width = `${viewer.slideWidth}px`
        page.style.height = `${viewer.slideHeight}px`
        viewer.renderSlideToContainer(i, page, 1)
        all.append(page)
      }
      return all
    },
    dispose: () => host.replaceChildren()
  }
}

/** PowerPoint 97-2003: each slide's titles and text, on a blank slide of the deck's size. */
async function renderLegacySlides(bytes: Uint8Array, container: HTMLElement, opts: RenderOptions): Promise<PreviewRendering> {
  const { readPpt, PptError } = await import('./ppt')
  let deck
  try {
    deck = readPpt(bytes)
  } catch (e) {
    if (e instanceof PptError) throw new Error(e.message === 'encrypted' ? t('The presentation is password-protected.') : e.message === 'empty' ? t('The presentation has no slides.') : t('This isn’t a PowerPoint 97-2003 presentation.'))
    throw e
  }
  const host = document.createElement('div')
  host.className = 'office-slides ppt-legacy'
  container.append(host)
  // Points to pixels.
  const width = Math.round((deck.width * 4) / 3)
  const items = deck.slides.map((slide) => {
    const el = document.createElement('div')
    el.className = 'ppt-slide'
    el.style.width = `${width}px`
    el.style.aspectRatio = `${deck.width} / ${deck.height}`
    for (const box of slide.texts) {
      if (box.title) {
        const h = document.createElement('h2')
        h.textContent = box.paragraphs.join('\n')
        el.append(h)
      } else {
        const ul = document.createElement('ul')
        for (const p of box.paragraphs) {
          const li = document.createElement('li')
          li.textContent = p
          if (!p.trim()) li.className = 'blank'
          ul.append(li)
        }
        el.append(ul)
      }
    }
    host.append(el)
    return el
  })
  const observer = trackCurrent(items, opts)
  return {
    pageCount: items.length,
    sheetNames: [],
    goTo: (i) => items[i]?.scrollIntoView({ block: 'start' }),
    setZoom: (scale) => (host.style.zoom = String(scale)),
    dispose: () => observer.disconnect()
  }
}

// ---------------------------------------------------------------------------
// Excel, CSV and TSV

async function renderSheets(ext: string, bytes: Uint8Array, container: HTMLElement, opts: RenderOptions): Promise<PreviewRendering> {
  const { columnName, findCells, fullTable, gridView, PRINT_ROWS } = await import('./grid')
  const sheets = ext === 'csv' || ext === 'tsv' ? [await delimitedSheet(ext, bytes)] : await workbookSheets(ext, bytes)
  const host = document.createElement('div')
  host.className = 'office-sheets'
  container.append(host)
  let shown = -1
  let view: import('./grid').GridView | null = null
  let hits: { sheet: number; r: number; c: number }[] = []
  let current = -1
  const mark = (): void => view?.mark(hits.filter((h) => h.sheet === shown), current < 0 ? -1 : hits.filter((h) => h.sheet === shown).indexOf(hits[current]))
  const show = (i: number): void => {
    const next = Math.min(Math.max(i, 0), sheets.length - 1)
    if (next === shown) return
    shown = next
    view?.dispose()
    view = gridView(sheets[shown], opts.scroller)
    host.replaceChildren(view.el)
    opts.scroller.scrollTop = opts.scroller.scrollLeft = 0
    mark()
  }
  show(0)
  return {
    pageCount: sheets.length,
    sheetNames: sheets.map((s) => s.name),
    goTo: show,
    setZoom: (scale) => (host.style.zoom = String(scale)),
    find: (query) => {
      hits = sheets.flatMap((s, sheet) => findCells(s, query).map((cell) => ({ sheet, ...cell })))
      current = -1
      mark()
      return hits.length
    },
    showMatch: (i) => {
      current = i
      const hit = hits[i]
      if (hit.sheet !== shown) {
        show(hit.sheet)
        opts.onCurrent(hit.sheet)
      }
      mark()
      view?.reveal(hit)
    },
    print: () => {
      const page = document.createElement('div')
      page.className = 'office-sheets'
      const sheet = sheets[shown]
      page.append(fullTable(sheet, PRINT_ROWS))
      if (sheet.rows > PRINT_ROWS) {
        const note = document.createElement('p')
        note.textContent = t('Rows after {row} aren’t printed.', { row: PRINT_ROWS })
        page.append(note)
      }
      return page
    },
    // What the Inspector says about the file.
    facts: () => ({ [t('Rows')]: sheets[shown].rows, [t('Columns')]: `${sheets[shown].cols} (A–${columnName(Math.max(0, sheets[shown].cols - 1))})` }),
    dispose: () => {
      view?.dispose()
      host.replaceChildren()
    }
  }
}

async function delimitedSheet(ext: string, bytes: Uint8Array): Promise<GridSheet> {
  const [{ decodeText }, { guessSeparator, looksNumeric, parseDelimited }] = await Promise.all([import('./text'), import('../core/delimited')])
  const text = decodeText(bytes)
  const sep = ext === 'tsv' ? '\t' : guessSeparator(text)
  const rows = parseDelimited(text.replace(/^sep=.\r?\n/i, ''), sep)
  return {
    name: '',
    rows: rows.length,
    cols: rows.reduce((n, r) => Math.max(n, r.length), 0),
    cell: (r, c) => {
      const v = rows[r]?.[c]
      return v ? { text: v, number: looksNumeric(v) } : undefined
    }
  }
}

async function workbookSheets(ext: string, bytes: Uint8Array): Promise<GridSheet[]> {
  const workbook = ext === 'xls' || ext === 'xlt' ? (await import('./xls')).readXls(bytes) : await (await import('./xlsx')).readXlsx(bytes)
  return workbook.map((s) => ({ name: s.name, rows: s.rows, cols: s.cols, widths: s.widths, heights: s.heights, merges: s.merges, cell: (r, c) => s.cells.get(`${r}:${c}`) }))
}
