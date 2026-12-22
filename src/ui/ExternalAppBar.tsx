import type { Doc } from '../state/documents'
import { canOpenWith, externalHint, openWithOtherApp } from '../state/shellActions'
import { settings, updateSettings } from '../state/settings'
import { InfoBar } from './InfoBar'
import { t } from '../i18n'

/** For another app's working files (PSD, AI, RAW…): say what Glance shows and offer Open With. */
export function ExternalAppBar({ doc }: { doc: Doc }) {
  const hint = externalHint(doc)
  // Once is enough: after closing it, that kind of file opens without the bar.
  if (!hint || settings.value.hintsClosed.includes(hint.id) || doc.kind === 'notice') return null
  return (
    <InfoBar
      title={hint.kind}
      actions={
        canOpenWith(doc) && (
          <button class="btn" onClick={() => void openWithOtherApp(doc)}>
            {t('Open with…')}
          </button>
        )
      }
      onClose={() => updateSettings({ hintsClosed: [...settings.peek().hintsClosed, hint.id] })}
    >
      {hint.detail}
    </InfoBar>
  )
}
