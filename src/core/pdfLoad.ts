/** The one way editing code opens a PDF with pdf-lib. */
import { EncryptedPDFError, PDFDocument } from '@cantoo/pdf-lib'
import { t } from '../i18n'

/**
 * Parses a PDF for editing. A protected file is refused: pdf-lib would copy its
 * scrambled streams into an unprotected file, which destroys every page.
 */
export async function loadForEditing(bytes: Uint8Array): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false })
  } catch (e) {
    if (e instanceof EncryptedPDFError) throw new Error(t('This PDF is protected with a password. Open it in Glance and choose File → Remove Password first.'))
    throw e
  }
}
