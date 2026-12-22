import { fileKind, type FileKind } from '../core/fileKinds'
import { Icon } from './Icon'
import type { IconName } from './icons'

const ICON: Record<FileKind, IconName> = {
  pdf: 'kindPdf',
  image: 'image',
  model: 'cube',
  word: 'kindWord',
  slides: 'kindSlides',
  sheets: 'kindSheets',
  markdown: 'kindWord',
  text: 'kindCode', // i18n-ignore: icon name
  video: 'kindVideo',
  audio: 'kindAudio',
  ebook: 'kindBook',
  font: 'kindFont',
  email: 'kindMail',
  other: 'document'
}

/** The file's kind at a glance: an icon in the kind's colour (.kind-* in app.css). */
export function KindIcon({ name, size = 16 }: { name: string; size?: 16 | 20 | 24 }) {
  const kind = fileKind(name)
  return (
    <span class={`kind-icon kind-${kind}`}>
      <Icon name={ICON[kind]} size={size} />
    </span>
  )
}
