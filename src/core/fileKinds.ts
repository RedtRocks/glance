/** What sort of file a name stands for: its name in words, and which icon and colour it gets. */
import { msg } from '../i18n'
import { previewExt, previewFlavor, type PreviewFlavor } from './previews'

export type FileKind = 'pdf' | 'image' | 'model' | PreviewFlavor | 'other'

const PDF = ['pdf', 'ai', 'ps', 'eps', 'epsf', 'xps', 'oxps']
const MODEL = ['glb', 'gltf', 'obj', 'stl', 'ply', 'fbx', 'usdz', 'usda', 'usdc', 'dae', '3mf', '3ds']
const NOT_IMAGES = ['', 'zip', 'exe', 'dll', 'bin']

export function fileKind(name: string): FileKind {
  const ext = previewExt(name)
  if (PDF.includes(ext)) return 'pdf'
  if (MODEL.includes(ext)) return 'model'
  // Everything else Glance opens by name is some sort of picture.
  return previewFlavor(ext) ?? (NOT_IMAGES.includes(ext) || ext === name.toLowerCase() ? 'other' : 'image')
}

/** Marked with msg(); shown with t(). */
export const KIND_NAMES: Record<FileKind, string> = {
  pdf: msg('PDF document'),
  image: msg('Image'),
  model: msg('3D model'),
  word: msg('Word document'),
  slides: msg('Presentation'),
  sheets: msg('Spreadsheet'),
  markdown: msg('Markdown document'),
  text: msg('Text or code'),
  video: msg('Video'),
  audio: msg('Audio'),
  ebook: msg('E-book'),
  font: msg('Font'),
  email: msg('Email message'),
  other: msg('File')
}
