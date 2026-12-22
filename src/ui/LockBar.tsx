import type { PdfDoc } from '../state/documents'
import { runCommand } from '../state/commands'
import { InfoBar } from './InfoBar'
import { t } from '../i18n'

/** Says up front that a PDF can't be changed, and how to unlock it. */
export function LockBar({ doc }: { doc: PdfDoc }) {
  const why = doc.locked.value
  if (!why) return null
  return (
    <InfoBar
      title={t('This PDF is locked against changes')}
      actions={
        why === 'restricted' && (
          <button class="btn" onClick={() => void runCommand('file.unlock')}>
            {t('Unlock Editing…')}
          </button>
        )
      }
    >
      {why === 'restricted' ? t('You can read, search and print it. Changing it needs the author’s password.') : t('You can read, search and print it. Glance can’t change PDFs with this kind of protection.')}
    </InfoBar>
  )
}
