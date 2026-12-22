/**
 * Tells which of a protected PDF's two passwords someone typed: the one that only opens
 * it, or the owner's, which also allows changes. Neither PDF.js nor pdf-lib says.
 * Algorithm numbers are ISO 32000-2, 7.6.4. RC4 and MD5 are long broken; they're here
 * only because older files store their passwords with them.
 */
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFString } from '@cantoo/pdf-lib'

export interface OwnerCheck {
  owner: boolean
  /** The password that opens the file, where the owner's password reveals it. */
  open?: string
}

/** Null when the file's kind of protection doesn't let us tell. */
export async function checkOwnerPassword(bytes: Uint8Array, password: string): Promise<OwnerCheck | null> {
  const { context } = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })
  const dict = context.lookupMaybe(context.trailerInfo.Encrypt, PDFDict)
  const text = (v: unknown): Uint8Array | null => (v instanceof PDFString || v instanceof PDFHexString ? v.asBytes() : null)
  const num = (key: string): number | undefined => dict?.lookupMaybe(PDFName.of(key), PDFNumber)?.asNumber()
  const O = text(dict?.lookup(PDFName.of('O')))
  const U = text(dict?.lookup(PDFName.of('U')))
  const revision = num('R')
  if (!O || !U || !revision) return null
  if (revision === 6) {
    const hash = await revision6Hash(new TextEncoder().encode(password.normalize('NFKC')).subarray(0, 127), O.subarray(32, 40), U.subarray(0, 48))
    return { owner: same(hash, O.subarray(0, 32)) }
  }
  if (revision > 4) return null

  // Algorithm 7: the owner's password decrypts O into the password that opens the file.
  const keyLength = revision === 2 ? 5 : revision === 4 ? 16 : (num('Length') ?? 40) / 8
  const rounds = revision === 2 ? 0 : 50
  let ownerKey = md5(pad(password))
  for (let i = 0; i < rounds; i++) ownerKey = md5(ownerKey)
  const open = strip(rc4Rounds(ownerKey.subarray(0, keyLength), O.subarray(0, 32), revision, true))

  // Algorithms 2, 4 and 5: check it against U.
  const ids = context.lookupMaybe(context.trailerInfo.ID, PDFArray)
  const id = (ids?.size() ? text(ids.lookup(0)) : null) ?? new Uint8Array()
  const p = num('P') ?? 0
  const plainMetadata = revision === 4 && dict!.lookup(PDFName.of('EncryptMetadata'))?.toString() === 'false'
  let key = md5(join(pad(open), O.subarray(0, 32), Uint8Array.of(p, p >> 8, p >> 16, p >> 24), id, new Uint8Array(plainMetadata ? 4 : 0).fill(255)))
  for (let i = 0; i < rounds; i++) key = md5(key.subarray(0, keyLength))
  const expected = rc4Rounds(key.subarray(0, keyLength), revision === 2 ? PADDING : md5(join(PADDING, id)), revision, false)
  return same(expected, U.subarray(0, expected.length)) ? { owner: true, open } : { owner: false }
}

const PADDING = Uint8Array.of(
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a
)

function pad(password: string): Uint8Array {
  const typed = Uint8Array.from(password.slice(0, 32), (c) => c.charCodeAt(0))
  return join(typed, PADDING).subarray(0, 32)
}

function strip(padded: Uint8Array): string {
  let n = 0
  while (n < 32 && !same(padded.subarray(n), PADDING.subarray(0, 32 - n))) n++
  return String.fromCharCode(...padded.subarray(0, n))
}

/** One RC4 pass for revision 2; later revisions add nineteen more with the key XORed. */
function rc4Rounds(key: Uint8Array, data: Uint8Array, revision: number, backwards: boolean): Uint8Array {
  const passes = revision === 2 ? [0] : [...Array(20).keys()]
  if (backwards) passes.reverse()
  return passes.reduce((out, i) => rc4(key.map((b) => b ^ i), out), data)
}

function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const s = Uint8Array.from({ length: 256 }, (_, i) => i)
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255
    ;[s[i], s[j]] = [s[j], s[i]]
  }
  let i = 0
  let j = 0
  return data.map((b) => {
    i = (i + 1) & 255
    j = (j + s[i]) & 255
    ;[s[i], s[j]] = [s[j], s[i]]
    return b ^ s[(s[i] + s[j]) & 255]
  })
}

const SHIFTS = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
const SINES = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32))

/** RFC 1321. */
export function md5(data: Uint8Array): Uint8Array {
  const input = new Uint8Array(((data.length + 72) >> 6) << 6)
  input.set(data)
  input[data.length] = 0x80
  const view = new DataView(input.buffer)
  view.setUint32(input.length - 8, data.length * 8, true)
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]
  for (let at = 0; at < input.length; at += 64) {
    let [a, b, c, d] = h
    for (let i = 0; i < 64; i++) {
      const round = i >> 4
      const f = round === 0 ? (b & c) | (~b & d) : round === 1 ? (d & b) | (~d & c) : round === 2 ? b ^ c ^ d : c ^ (b | ~d)
      const word = [i, 5 * i + 1, 3 * i + 5, 7 * i][round] & 15
      const sum = (a + f + SINES[i] + view.getUint32(at + word * 4, true)) | 0
      const shift = SHIFTS[round * 4 + (i & 3)]
      ;[a, d, c, b] = [d, c, b, (b + ((sum << shift) | (sum >>> (32 - shift)))) | 0]
    }
    ;[a, b, c, d].forEach((v, k) => (h[k] = (h[k] + v) | 0))
  }
  const out = new DataView(new ArrayBuffer(16))
  h.forEach((v, k) => out.setUint32(k * 4, v, true))
  return new Uint8Array(out.buffer)
}

const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i])

/** ISO 32000-2, algorithm 2.B. */
async function revision6Hash(password: Uint8Array, salt: Uint8Array, user: Uint8Array): Promise<Uint8Array> {
  const digest = async (name: string, data: Uint8Array): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest(name, data as Uint8Array<ArrayBuffer>))
  let k = await digest('SHA-256', join(password, salt, user))
  for (let i = 0; ; i++) {
    const block = join(password, k, user)
    const input = new Uint8Array(block.length * 64)
    for (let n = 0; n < 64; n++) input.set(block, n * block.length)
    const key = await crypto.subtle.importKey('raw', k.slice(0, 16), 'AES-CBC', false, ['encrypt'])
    // WebCrypto always pads; the block it adds isn't part of the algorithm.
    const e = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: k.slice(16, 32) }, key, input)).subarray(0, input.length)
    const mod = e.subarray(0, 16).reduce((sum, b) => sum + b, 0) % 3
    k = await digest(['SHA-256', 'SHA-384', 'SHA-512'][mod], e)
    if (i >= 63 && e[e.length - 1] <= i - 31) return k.subarray(0, 32)
  }
}

function join(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
