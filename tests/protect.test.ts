import { describe, expect, it } from 'vitest'
import { allowsEditing, decryptPdf, protectAgain, protectPdf } from '../src/core/protect'
import { checkOwnerPassword, md5 } from '../src/core/pdfPassword'
import { PDFDocument } from '@cantoo/pdf-lib'
import { rotatePages } from '../src/core/pageOps'
import { labeledPdf } from './fixtures'

async function open(bytes: Uint8Array, password?: string) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const task = pdfjs.getDocument({ data: bytes.slice(), password, isEvalSupported: false } as never)
  try {
    const doc = await task.promise
    const text = (await (await doc.getPage(1)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ')
    return { pages: doc.numPages, text }
  } finally {
    await task.destroy()
  }
}

describe('password protection', () => {
  it('encrypts so the file only opens with the password', async () => {
    const plain = await labeledPdf(2)
    const locked = await protectPdf(plain, { password: 'hunter2', allowPrinting: true, allowCopying: false, allowEditing: false })
    await expect(open(locked)).rejects.toThrow(/password/i)
    await expect(open(locked, 'wrong')).rejects.toThrow(/password/i)
    const opened = await open(locked, 'hunter2')
    expect(opened.pages).toBe(2)
    expect(opened.text).toContain('Page 1')
  })

  it('refuses an empty password', async () => {
    await expect(protectPdf(await labeledPdf(1), { password: '', allowPrinting: true, allowCopying: true, allowEditing: true })).rejects.toThrow()
  })
})

describe('editing files that already are protected', () => {
  const restrictions = new Set([0x04, 0x200]) // print and accessibility only

  it('never edits scrambled content', async () => {
    const locked = await protectAgain(await labeledPdf(2), { open: '', owner: 'boss', flags: restrictions })
    expect((await open(locked)).text).toContain('Page 1')
    await expect(rotatePages(locked, [0], 90)).rejects.toThrow(/protected with a password/)
  })

  it('keeps the text and the protection through decrypt, edit and protect', async () => {
    const locked = await protectAgain(await labeledPdf(2), { open: 'in', owner: 'boss', flags: restrictions })
    for (const password of ['in', 'boss']) {
      const edited = await rotatePages(await decryptPdf(locked, password), [0], 90)
      expect((await open(edited)).text).toContain('Page 1')
      const again = await protectAgain(edited, { open: 'in', owner: 'boss', flags: restrictions })
      await expect(open(again)).rejects.toThrow(/password/i)
      expect((await open(again, 'in')).text).toContain('Page 1')
      expect((await open(again, 'boss')).text).toContain('Page 1')
    }
    await expect(decryptPdf(locked, 'wrong')).rejects.toThrow()
  })

  it('tells the owner password from the one that only opens the file', async () => {
    const locked = await protectAgain(await labeledPdf(1), { open: 'in', owner: 'boss', flags: restrictions })
    expect(await checkOwnerPassword(locked, 'boss')).toEqual({ owner: true })
    expect(await checkOwnerPassword(locked, 'in')).toEqual({ owner: false })
    const exported = await protectPdf(await labeledPdf(1), { password: 'same', allowPrinting: true, allowCopying: true, allowEditing: false })
    expect(await checkOwnerPassword(exported, 'same')).toEqual({ owner: true })
  })

  it.each(['RC4-40', 'RC4-128', 'AES-128'] as const)('does so for %s files, and finds the opening password', async (algorithm) => {
    const doc = await PDFDocument.load(await labeledPdf(1))
    doc.encrypt({ userPassword: 'in', ownerPassword: 'boss', algorithm, allowWeakCryptography: true })
    const locked = await doc.save({ useObjectStreams: false })
    expect(await checkOwnerPassword(locked, 'boss')).toEqual({ owner: true, open: 'in' })
    expect(await checkOwnerPassword(locked, 'in')).toEqual({ owner: false })
    expect(await checkOwnerPassword(locked, 'nope')).toEqual({ owner: false })
  })

  it('hashes like RFC 1321', () => {
    const hex = (s: string) => [...md5(new TextEncoder().encode(s))].map((b) => b.toString(16).padStart(2, '0')).join('')
    expect(hex('')).toBe('d41d8cd98f00b204e9800998ecf8427e')
    expect(hex('message digest')).toBe('f96b697d7cb7938d525a2f31aaf161d0')
    expect(hex('a'.repeat(200))).toBe('887f30b43b2867f4a9accceee7d16e6c')
  })

  it('reads the author’s restrictions', () => {
    expect(allowsEditing(null)).toBe(true)
    expect(allowsEditing(restrictions)).toBe(false)
    expect(allowsEditing(new Set([0x04, 0x08, 0x10, 0x20]))).toBe(true)
  })
})
