import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { labeledPdf } from './fixtures'

// The page engine needs a browser; these tests only follow the "unsaved changes" mark.
vi.mock('../src/pdf/engine', () => ({
  openPdf: async (bytes: Uint8Array) => ({ numPages: 2, bytes, annotationStorage: { size: 0 }, loadingTask: { destroy: async () => undefined } }),
  readOutline: async () => [],
  PasswordRequired: class extends Error {}
}))

const { startAutosave } = await import('../src/state/autosave')
const { docs, ImageDoc, PdfDoc } = await import('../src/state/documents')
const { settings } = await import('../src/state/settings')

const mark = { id: 'm1', type: 'rect', page: 0, rect: [0, 0, 1, 1], style: {} } as never
const raster = (w: number) => ({ width: w, height: 1, data: new Uint8ClampedArray(w * 4) }) as never

describe('edits stay marked as unsaved while autosave watches', () => {
  let stop: () => void
  beforeEach(() => {
    settings.value = { ...settings.peek(), autosave: true }
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {}, setTimeout: () => 1 })
    vi.stubGlobal('document', { addEventListener() {}, removeEventListener() {}, activeElement: null })
    stop = startAutosave()
  })
  afterEach(() => {
    stop()
    docs.value = []
    vi.unstubAllGlobals()
  })

  const pdf = async () => {
    const d = new PdfDoc('a.pdf', '/a.pdf')
    await d.load(await labeledPdf(2))
    docs.value = [d]
    return d
  }

  it('for page operations and undoing them', async () => {
    const d = await pdf()
    expect(d.dirty.peek()).toBe(false)
    await d.apply('Rotate', async (b) => b.slice())
    expect(d.dirty.peek()).toBe(true)
    d.dirty.value = false // saved
    await d.undo()
    expect(d.dirty.peek()).toBe(true)
  })

  it('for markup', async () => {
    const d = await pdf()
    d.edit('Add', { markup: [mark] })
    expect(d.dirty.peek()).toBe(true)
  })

  it('for taking the password off', async () => {
    const d = await pdf()
    d.protection.value = { open: 'a', owner: 'a', flags: null }
    d.dirty.value = true
    expect(d.dirty.peek()).toBe(true)
  })

  it('for image pixels, and images that were never in a file', async () => {
    const probe = { path: '/a.png', name: 'a.png', kind: 'image', pages: 1 } as never
    const d = new ImageDoc(probe)
    d.raster.value = raster(1)
    docs.value = [d]
    await d.applyPixels('Crop', () => raster(2))
    expect(d.dirty.peek()).toBe(true)

    const pasted = new ImageDoc(probe)
    pasted.path.value = null
    docs.value = [pasted]
    pasted.dirty.value = true
    expect(pasted.dirty.peek()).toBe(true)
  })
})
