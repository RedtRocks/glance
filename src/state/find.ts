/** Find (Ctrl+F) in PDFs and previews: what was found in the open file, and where we are in it. */
import { computed, effect, signal } from '@preact/signals'
import { findAll } from '../core/textSearch'
import { activeDoc, PdfDoc, PreviewDoc, type Doc } from './documents'
import { findQuery } from './ui'

/** Searches a preview; made by the view once the file is laid out. */
export interface Finder {
  /** Marks every match and returns how many there are. */
  find(query: string): number
  /** Brings one match into view and marks it as the current one. */
  show(index: number): void
}

interface Hit {
  page: number
  /** Which match on its page, counting from 0. */
  nth: number
}

const found = signal<{ docId: string; count: number; index: number; hits: Hit[] } | null>(null)
export const searching = signal(false)

const mine = computed(() => (found.value && found.value.docId === activeDoc.value?.id ? found.value : null))
export const hitCount = computed(() => mine.value?.count ?? 0)
export const hitIndex = computed(() => mine.value?.index ?? -1)
/** The match a PDF should show; `seq` changes each time it should be scrolled to. */
export const pdfHit = signal<(Hit & { docId: string; seq: number }) | null>(null)

/** Whether Find has anything to look through in this file. */
export function canFind(doc: Doc | null): doc is PdfDoc | PreviewDoc {
  return doc instanceof PdfDoc || (doc instanceof PreviewDoc && !['video', 'audio', 'font'].includes(doc.flavor))
}

const textCache = new WeakMap<PdfDoc, { revision: number; pages: string[] }>()

async function pageTexts(doc: PdfDoc): Promise<string[]> {
  const revision = doc.revision.peek()
  const cached = textCache.get(doc)
  if (cached?.revision === revision) return cached.pages
  const proxy = doc.proxy.peek()
  if (!proxy) return []
  const pages: string[] = []
  for (let i = 1; i <= proxy.numPages; i++) {
    const content = await (await proxy.getPage(i)).getTextContent()
    pages.push(content.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : '') : '')).join(''))
  }
  textCache.set(doc, { revision, pages })
  return pages
}

let seq = 0

/** Finds every match. `jump` goes to the first one from the current page on; without it the view stays put. */
export async function runSearch(doc: Doc | null, query: string, jump = true): Promise<void> {
  const run = ++seq
  if (!canFind(doc)) return void (found.value = null)
  if (doc instanceof PreviewDoc) {
    searching.value = false
    const finder = doc.finder.peek()
    const count = finder?.find(query) ?? 0
    found.value = { docId: doc.id, count, index: count ? 0 : -1, hits: [] }
    if (count && jump) finder?.show(0)
    return
  }
  if (!query.trim()) {
    searching.value = false
    found.value = null
    pdfHit.value = null
    return
  }
  searching.value = true
  try {
    const hits = (await pageTexts(doc)).flatMap((text, page) => findAll(text, query).map((_, nth) => ({ page, nth })))
    if (run !== seq) return
    const from = doc.current.peek()
    const index = hits.length ? Math.max(0, hits.findIndex((h) => h.page >= from)) : -1
    found.value = { docId: doc.id, count: hits.length, index, hits }
    if (index < 0) pdfHit.value = null
    else if (jump) goTo(doc, hits[index])
    else pdfHit.value = { ...hits[index], docId: doc.id, seq: 0 }
  } catch (e) {
    // The document closed or changed while its text was being read.
    console.warn('search stopped', e)
  } finally {
    if (run === seq) searching.value = false
  }
}

export function stepHit(doc: Doc | null, dir: 1 | -1): void {
  const f = mine.peek()
  if (!f?.count || !doc) return
  const index = (f.index + dir + f.count) % f.count
  found.value = { ...f, index }
  if (doc instanceof PdfDoc) goTo(doc, f.hits[index])
  else if (doc instanceof PreviewDoc) doc.finder.peek()?.show(index)
}

function goTo(doc: PdfDoc, hit: Hit): void {
  if (doc.contactSheet.peek()) doc.contactSheet.value = false
  pdfHit.value = { ...hit, docId: doc.id, seq: (pdfHit.peek()?.seq ?? 0) + 1 }
  if (doc.current.peek() !== hit.page) doc.goTo(hit.page)
}

// The search box stays open across tabs: look again in whatever is in front, and after
// its content changes, without moving the reader.
effect(() => {
  const doc = activeDoc.value
  if (doc instanceof PdfDoc) void doc.revision.value
  else if (doc instanceof PreviewDoc) void doc.finder.value
  if (findQuery.peek()) void runSearch(doc, findQuery.peek(), false)
})
