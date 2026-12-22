import { describe, expect, it } from 'vitest'
import { PDFDocument } from '@cantoo/pdf-lib'
import { jpegOrientation, pngOrJpeg, uprightMatrix } from '../src/core/jpeg'
import { pdfFromImages } from '../src/core/pageOps'

/** JPEG headers only: an optional EXIF block, then the size (40 wide, 20 high). */
function jpeg(orientation?: number, little = false): Uint8Array {
  const u16 = (n: number) => (little ? [n & 255, n >> 8] : [n >> 8, n & 255])
  const u32 = (n: number) => (little ? [...u16(n & 0xffff), ...u16(n >> 16)] : [...u16(n >> 16), ...u16(n & 0xffff)])
  const tiff = orientation === undefined ? [] : [
    ...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8), ...u16(2),
    ...u16(0x010f), ...u16(2), ...u32(1), ...u32(0),
    ...u16(0x0112), ...u16(3), ...u32(1), ...u16(orientation), 0, 0,
    ...u32(0)
  ]
  const app1 = tiff.length ? [0xff, 0xe1, 0, tiff.length + 8, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff] : []
  const sof = [0xff, 0xc0, 0, 17, 8, 0, 20, 0, 40, 3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1]
  return new Uint8Array([0xff, 0xd8, ...app1, ...sof, 0xff, 0xda, 0, 2])
}

describe('jpeg', () => {
  it('tells PNG and JPEG apart by their bytes', () => {
    expect(pngOrJpeg(jpeg())).toBe('jpg')
    expect(pngOrJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10]))).toBe('png')
    expect(pngOrJpeg(new Uint8Array([0x52, 0x49, 0x46, 0x46]))).toBeNull()
    expect(pngOrJpeg(new Uint8Array())).toBeNull()
  })

  it('reads the EXIF orientation in both byte orders', () => {
    expect(jpegOrientation(jpeg())).toBe(1)
    expect(jpegOrientation(jpeg(6))).toBe(6)
    expect(jpegOrientation(jpeg(8, true))).toBe(8)
    expect(jpegOrientation(jpeg(9))).toBe(1)
  })

  it('survives a file cut off anywhere', () => {
    const whole = jpeg(6)
    for (let n = 0; n < whole.length; n++) expect(() => jpegOrientation(whole.slice(0, n))).not.toThrow()
  })

  it('puts the corner EXIF names at the top left of the page', () => {
    // Where the image's own [x, y from the bottom] lands on a 1x1 page.
    const at = (o: number, x: number, y: number) => {
      const [a, b, c, d, e, f] = uprightMatrix(o, 1, 1)
      return [a * x + c * y + e, b * x + d * y + f]
    }
    // The stored top left corner, and where each orientation shows it.
    const corner: Record<number, number[]> = { 1: [0, 1], 2: [1, 1], 3: [1, 0], 4: [0, 0], 5: [0, 1], 6: [1, 1], 7: [1, 0], 8: [0, 0] }
    // The stored top right corner tells the turned ones from the mirrored ones.
    const right: Record<number, number[]> = { 1: [1, 1], 2: [0, 1], 3: [0, 0], 4: [1, 0], 5: [0, 0], 6: [1, 0], 7: [1, 1], 8: [0, 1] }
    for (let o = 1; o <= 8; o++) {
      expect(at(o, 0, 1), `top left, orientation ${o}`).toEqual(corner[o])
      expect(at(o, 1, 1), `top right, orientation ${o}`).toEqual(right[o])
    }
  })

  it('makes an upright page for a photo stored sideways', async () => {
    const size = async (b: Uint8Array) => (await PDFDocument.load(await pdfFromImages([{ bytes: b, type: 'jpg' }]))).getPage(0).getSize()
    expect(await size(jpeg())).toEqual({ width: 40, height: 20 })
    expect(await size(jpeg(6))).toEqual({ width: 20, height: 40 })
  })
})
