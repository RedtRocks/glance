/**
 * Password protection (Preview's Export → Encrypt): AES-256, a password to open,
 * and optional restrictions on printing, copying and editing for anyone
 * without the owner password.
 */
import { PDFDocument } from '@cantoo/pdf-lib'
import { t } from '../i18n'
import { loadForEditing } from './pdfLoad'

export interface ProtectOptions {
  /** Needed to open the file. */
  password: string
  /** Needed to change restrictions; defaults to the open password. */
  ownerPassword?: string
  allowPrinting: boolean
  allowCopying: boolean
  allowEditing: boolean
}

export async function protectPdf(bytes: Uint8Array, o: ProtectOptions): Promise<Uint8Array> {
  if (!o.password) throw new Error(t('A password is required.'))
  const doc = await loadForEditing(bytes)
  doc.encrypt({
    userPassword: o.password,
    ownerPassword: o.ownerPassword || o.password,
    permissions: {
      printing: o.allowPrinting ? 'highResolution' : false,
      copying: o.allowCopying,
      contentAccessibility: true, // screen readers always
      modifying: o.allowEditing,
      annotating: o.allowEditing,
      fillingForms: true,
      documentAssembly: o.allowEditing
    }
  })
  return doc.save({ useObjectStreams: false })
}

// ---------------------------------------------------------------------------
// Files that already are protected

/** How a file was protected, so Save can put the same protection back. */
export interface Protection {
  /** The password that opens the file; empty when anyone can open it. */
  open: string
  /** The password that allows changes. */
  owner: string
  /** The file had another password to open it, which can't be read back out of the file. */
  openLost?: boolean
  /** PDF.js permission flags; null when nothing is restricted. */
  flags: ReadonlySet<number> | null
}

/** Permission bits (ISO 32000, table 22), as PDF.js reports them. */
const PRINT = 0x04
const MODIFY = 0x08
const COPY = 0x10
const ANNOTATE = 0x20
const FILL_FORMS = 0x100
const ACCESSIBILITY = 0x200
const ASSEMBLE = 0x400
const PRINT_HIGH = 0x800

/** Whether the author's restrictions leave the file open to changes. */
export function allowsEditing(flags: ReadonlySet<number> | null): boolean {
  return !flags || (flags.has(MODIFY) && flags.has(ANNOTATE))
}

/** The same file without encryption, for working on in memory. */
export async function decryptPdf(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { password, updateMetadata: false })
  return doc.save({ useObjectStreams: true, updateFieldAppearances: false })
}

/** Puts a file's protection back before it is written. The cipher becomes AES-256 whatever it was. */
export async function protectAgain(bytes: Uint8Array, p: Protection): Promise<Uint8Array> {
  const doc = await loadForEditing(bytes)
  const has = (flag: number): boolean => !p.flags || p.flags.has(flag)
  doc.encrypt({
    userPassword: p.open || undefined,
    ownerPassword: p.owner,
    permissions: {
      printing: has(PRINT_HIGH) ? 'highResolution' : has(PRINT) ? 'lowResolution' : false,
      copying: has(COPY),
      contentAccessibility: has(ACCESSIBILITY),
      modifying: has(MODIFY),
      annotating: has(ANNOTATE),
      fillingForms: has(FILL_FORMS),
      documentAssembly: has(ASSEMBLE)
    }
  })
  return doc.save({ useObjectStreams: false, updateFieldAppearances: false })
}
