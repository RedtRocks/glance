import { openFiles, openWithDialog } from '../../state/actions'
import { clearRecent, forgetRecent, recent } from '../../state/recent'
import { contextMenu } from '../../state/ui'
import { relativeTime } from '../../core/relativeTime'
import { fileKind } from '../../core/fileKinds'
import * as platform from '../../platform'
import { KindIcon } from '../KindIcon'
import { fileDragOver } from '../dragState'
import { Icon } from '../Icon'
import { intlLocale, t } from '../../i18n'

/** Resolved against the page, so the app also works from a subfolder on a website. */
const iconUrl = new URL('icon.svg', document.baseURI).href

/** Phones and tablets: no drag and drop, and the tips about it only confuse. */
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

/** The kinds of file Glance opens, as the start screen's colour pills. */
function kinds(): [string, string][] {
  return [
    [t('PDF'), 'yellow'],
    [t('Photos and RAW'), 'pink'],
    [t('HEIC'), 'lilac'],
    [t('Photoshop'), 'orange'],
    [t('Word and Excel'), 'yellow'],
    [t('PowerPoint'), 'pink'],
    [t('3D models'), 'lilac'],
    [t('eBooks'), 'orange']
  ]
}

function RecentFiles() {
  const now = Date.now()
  return (
    <section class="recent" aria-label={t('Recent files')}>
      <header>
        <h2>{t('Recent files')}</h2>
        <button class="link-button" onClick={clearRecent}>{t('Clear')}</button>
      </header>
      <div class="recent-list">
        {recent.value.slice(0, 6).map(({ path, opened }) => {
          const name = platform.baseName(path)
          return (
            <button
              key={path}
              class="recent-file"
              title={path}
              onClick={() => void openFiles([path])}
              onContextMenu={(e) => {
                e.preventDefault()
                contextMenu.value = {
                  x: e.clientX,
                  y: e.clientY,
                  items: [
                    { label: t('Open'), run: () => openFiles([path]) },
                    { label: platform.isWindows ? t('Show in File Explorer') : t('Show in Folder'), run: () => platform.revealInExplorer(path) },
                    '-',
                    { label: t('Remove from List'), run: () => forgetRecent(path) }
                  ]
                }
              }}
            >
              <span class={`recent-tile kind-${fileKind(name)}`}>
                <KindIcon name={name} size={24} />
              </span>
              <span class="recent-text">
                <span class="recent-name">{name}</span>
                <span class="recent-where">{t('{folder} · {when}', { folder: platform.baseName(platform.dirName(path)) || platform.dirName(path), when: relativeTime(opened, now, intlLocale.value) })}</span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function Welcome() {
  const some = recent.value.length > 0
  return (
    <div class={`welcome ${fileDragOver.value ? 'drag-over' : ''} ${some ? 'with-recent' : ''}`}>
      <img src={iconUrl} alt="" width={96} height={96} />
      {/* i18n-ignore: product name */}
      <h1>Glance</h1>
      <p>{touch ? t('Open any file from this device.') : t('Open any file, or drop files anywhere in this window.')}</p>
      {/* Shown in the Wollo look only (styles/web.css). */}
      <ul class="welcome-kinds" aria-hidden="true">
        {kinds().map(([label, colour]) => (
          <li key={label} class={colour}>
            {label}
          </li>
        ))}
      </ul>
      <button class="btn primary" onClick={() => void openWithDialog()}>
        <Icon name="open" size={16} /> {t('Open…')}
      </button>
      {some && <RecentFiles />}
      {!touch && !some && <p class="hint">{t('Tip: drag pages between documents to merge them, or out of the window to create a new PDF.')}</p>}
      {touch && <p class="hint">{t('Files you open stay on this device. Nothing is uploaded.')}</p>}
    </div>
  )
}
