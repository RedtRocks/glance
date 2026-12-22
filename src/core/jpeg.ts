/** What an image file really is: the name can say .jpg for a PNG a website or chat app renamed. */
export function pngOrJpeg(b: Uint8Array): 'png' | 'jpg' | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png'
  return null
}

/** EXIF orientation of a JPEG, 1 to 8. Phones store photos sideways and say here how to turn them. */
export function jpegOrientation(b: Uint8Array): number {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (b.length < 4 || v.getUint16(0) !== 0xffd8) return 1
  let at = 2
  while (at + 4 <= b.length) {
    const marker = v.getUint16(at)
    if (marker >> 8 !== 0xff || marker === 0xffda) return 1
    const size = v.getUint16(at + 2)
    if (marker === 0xffe1 && at + 18 <= b.length && v.getUint32(at + 4) === 0x45786966 /* Exif */) {
      return tiffOrientation(v, at + 10, Math.min(b.length, at + 2 + size))
    }
    at += 2 + Math.max(size, 2)
  }
  return 1
}

function tiffOrientation(v: DataView, tiff: number, end: number): number {
  const little = v.getUint16(tiff) === 0x4949
  const ifd = tiff + v.getUint32(tiff + 4, little)
  if (ifd + 2 > end) return 1
  const count = v.getUint16(ifd, little)
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12
    if (entry + 12 > end) return 1
    if (v.getUint16(entry, little) !== 0x0112) continue
    const value = v.getUint16(entry + 8, little)
    return value >= 1 && value <= 8 ? value : 1
  }
  return 1
}

/** PDF matrix that draws an image (a unit square) upright on a page of `w` by `h`. */
export function uprightMatrix(orientation: number, w: number, h: number): [number, number, number, number, number, number] {
  switch (orientation) {
    case 2: return [-w, 0, 0, h, w, 0]
    case 3: return [-w, 0, 0, -h, w, h]
    case 4: return [w, 0, 0, -h, 0, h]
    case 5: return [0, -h, -w, 0, w, h]
    case 6: return [0, -h, w, 0, 0, h]
    case 7: return [0, h, w, 0, 0, 0]
    case 8: return [0, h, -w, 0, w, 0]
    default: return [w, 0, 0, h, 0, 0]
  }
}
