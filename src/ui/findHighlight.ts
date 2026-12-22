/**
 * Marks search matches on the page with the CSS Custom Highlight API, which paints
 * exactly the matching letters without touching the document's own elements.
 */
import { findAll } from '../core/textSearch'

const BREAKS = new Set(['BR', 'P', 'DIV', 'LI', 'TR', 'TD', 'TH', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'SECTION', 'TABLE', 'PRE', 'BLOCKQUOTE', 'DT', 'DD', 'FIGCAPTION'])
/** Copies kept for drawing or for screen readers only; their text isn't on the page. */
const SKIP = new Set(['STYLE', 'SCRIPT', 'SVG', 'IFRAME'])

/** Every match of `query` under `root`, in reading order. `breaks`: tags that end a line. */
export function matchRanges(root: Element, query: string, breaks: ReadonlySet<string> = BREAKS): Range[] {
  if (!query.trim()) return []
  let text = ''
  const nodes: { node: Text; start: number }[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, (n) =>
    n instanceof Element && (SKIP.has(n.tagName.toUpperCase()) || n.getAttribute('aria-hidden') === 'true') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  )
  while (walker.nextNode()) {
    const n = walker.currentNode
    if (n instanceof Text) {
      if (!n.data) continue
      nodes.push({ node: n, start: text.length })
      text += n.data
    } else if (breaks.has((n as Element).tagName) && !text.endsWith('\n')) text += '\n'
  }
  const length = query.trim().replace(/\s+/g, ' ').length
  let k = 0
  return findAll(text, query).map((at) => {
    const place = (pos: number, end: boolean): [Text, number] => {
      while (k + 1 < nodes.length && nodes[k + 1].start < pos + (end ? 0 : 1)) k++
      return [nodes[k].node, Math.min(pos - nodes[k].start, nodes[k].node.length)]
    }
    const range = document.createRange()
    range.setStart(...place(at, false))
    range.setEnd(...place(at + length, true))
    return range
  })
}

const LINE_BREAK = new Set(['BR'])
/** Matches in a PDF.js text layer, in the same order as in the page's text content. */
export const textLayerMatches = (layer: Element, query: string): Range[] => matchRanges(layer, query, LINE_BREAK)

/** Each view (a PDF page, a preview) keeps its own matches; together they are what's painted. */
const shown = new Map<object, { ranges: Range[]; current: number }>()

export function showMatches(owner: object, ranges: Range[], current = -1): void {
  if (ranges.length) shown.set(owner, { ranges, current })
  else if (!shown.delete(owner)) return
  if (typeof Highlight === 'undefined' || !CSS.highlights) return
  const all: Range[] = []
  const now: Range[] = []
  for (const s of shown.values()) s.ranges.forEach((r, i) => (i === s.current ? now : all).push(r))
  CSS.highlights.set('find', new Highlight(...all))
  CSS.highlights.set('find-current', new Highlight(...now))
}

/** Scrolls a match into the middle of `scroller` unless it can already be seen. */
export function revealRange(range: Range, scroller: HTMLElement): void {
  const r = range.getBoundingClientRect()
  const v = scroller.getBoundingClientRect()
  if (!r.width && !r.height) return
  if (r.top < v.top + 8 || r.bottom > v.bottom - 8) scroller.scrollTop += r.top - v.top - v.height / 3
  if (r.left < v.left + 8 || r.right > v.right - 8) scroller.scrollLeft += r.left - v.left - v.width / 3
}
