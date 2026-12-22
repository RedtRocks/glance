/**
 * Hand-offs to Windows: open the file in another app, or use an image as the
 * desktop background / lock screen.
 */
import * as engine from '../image/engine'
import * as platform from '../platform'
import { activeDoc, ImageDoc, PdfDoc, type Doc } from './documents'
import { alertDialog, toast, withBusy } from './ui'
import { canRemoveLocation, type ShellRequest } from '../core/explorer'
import { msg, t } from '../i18n'
import { SHEETS, SLIDES, WORD } from '../core/previews'

/**
 * Formats that are really another app's working files; Glance shows a flattened preview.
 * `kind` and `detail` are marked with msg(); externalHint() translates them.
 */
const PHOTOSHOP = { kind: msg('Photoshop document'), detail: msg('Glance shows the flattened image. To edit layers, text or effects, open it in Photoshop or another image editor.') }
const EXTERNAL: Record<string, { kind: string; detail: string }> = {
  psd: PHOTOSHOP,
  psb: PHOTOSHOP,
  ai: { kind: msg('Illustrator artwork'), detail: msg('Glance shows the PDF-compatible version. To edit the artwork, open it in Illustrator or another vector editor.') },
  eps: { kind: msg('EPS artwork'), detail: msg('Glance shows a rendered preview. To edit it, open it in a vector editor.') },
  xcf: { kind: msg('GIMP image'), detail: msg('To edit layers, open it in GIMP.') },
  ...office(WORD, { kind: msg('Word document'), detail: msg('Glance shows a preview. To edit it, open it in Word or another word processor.') }),
  ...office(['doc', 'dot'], { kind: msg('Word 97-2003 document'), detail: msg('Glance shows the text, lists and tables. To see pictures and the exact layout, or to edit it, open it in Word or another word processor.') }),
  ...office(SLIDES, { kind: msg('PowerPoint presentation'), detail: msg('Glance shows a preview. To edit it or play animations, open it in PowerPoint or another presentation app.') }),
  ...office(['ppt', 'pps', 'pot'], { kind: msg('PowerPoint 97-2003 presentation'), detail: msg('Glance shows the text on each slide. To see pictures and the design, or to play it, open it in PowerPoint or another presentation app.') }),
  ...office(SHEETS, { kind: msg('Spreadsheet'), detail: msg('Glance shows the saved values. To edit it or see charts, open it in Excel or another spreadsheet app.') }),
  eml: { kind: msg('Email message'), detail: msg('Glance shows the message. To reply or forward it, open it in Outlook or another mail app.') },
  msg: { kind: msg('Outlook message'), detail: msg('Glance shows the message. To reply or forward it, open it in Outlook or another mail app.') },
  epub: { kind: msg('E-book'), detail: msg('Glance shows the text and pictures. For the book’s own layout and your reading place, open it in a reading app.') },
  ...Object.fromEntries(
    ['cr2', 'cr3', 'nef', 'nrw', 'arw', 'srf', 'sr2', 'raf', 'orf', 'rw2', 'dng', 'pef', 'srw', 'x3f', 'erf', '3fr', 'iiq', 'mrw', 'kdc', 'dcr'].map((e) => [
      e,
      { kind: msg('Camera RAW photo'), detail: msg('Glance shows the preview the camera embedded. To develop the RAW data, open it in a photo editor.') }
    ])
  )
}

function office(exts: string[], hint: { kind: string; detail: string }): Record<string, { kind: string; detail: string }> {
  return Object.fromEntries(exts.map((e) => [e, hint]))
}

function ext(doc: Doc): string {
  return /\.([^.\\/]+)$/.exec(doc.path.peek() ?? doc.name.peek())?.[1]?.toLowerCase() ?? ''
}

/** Why this file is better edited elsewhere (translated), or null for Glance's own formats. */
export function externalHint(doc: Doc | null): { id: string; kind: string; detail: string } | null {
  const hint = doc ? EXTERNAL[ext(doc)] : undefined
  return hint ? { id: hint.kind, kind: t(hint.kind), detail: t(hint.detail) } : null
}

export function canOpenWith(doc: Doc | null = activeDoc.value): boolean {
  return platform.windowsShell && !!doc?.path.peek()
}

export async function openWithOtherApp(doc: Doc | null = activeDoc.value): Promise<void> {
  const path = doc?.path.peek()
  if (!path) return
  try {
    await platform.openWith(path)
  } catch (e) {
    toast(String(e), 'error')
  }
}

const AS_IS = ['jpg', 'jpeg', 'png', 'bmp']

/** The image as shown (edits, markup and rotation included), in a format Windows accepts. */
async function imageBytes(doc: ImageDoc): Promise<{ bytes: Uint8Array; ext: string }> {
  const e = ext(doc)
  if (!doc.dirty.peek() && doc.rotation.peek() === 0 && doc.pageCount.peek() <= 1 && AS_IS.includes(e) && doc.path.peek()) {
    return { bytes: await platform.readFile(doc.path.peek()!), ext: e }
  }
  if (doc.editable && doc.raster.peek()) return { bytes: await engine.encodePng(await engine.flatten(doc)), ext: 'png' }
  // View-only images (multi-page TIFF, RAW previews…): the page currently shown.
  const bitmap = await createImageBitmap(await (await fetch(await platform.imageUrlAsync(doc.probe, doc.current.peek()))).blob())
  const turn = doc.rotation.peek()
  const side = turn % 180 !== 0
  const canvas = new OffscreenCanvas(side ? bitmap.height : bitmap.width, side ? bitmap.width : bitmap.height)
  const g = canvas.getContext('2d')!
  g.translate(canvas.width / 2, canvas.height / 2)
  g.rotate((turn * Math.PI) / 180)
  g.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2)
  return { bytes: new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()), ext: 'png' }
}

export async function setAsWallpaper(target: 'desktop' | 'lock', doc: Doc | null = activeDoc.value): Promise<void> {
  if (!(doc instanceof ImageDoc)) return
  try {
    await withBusy(target === 'desktop' ? t('Setting background…') : t('Setting lock screen…'), async () => {
      const { bytes, ext } = await imageBytes(doc)
      await platform.setWallpaper(bytes, ext, target)
    })
    toast(target === 'desktop' ? t('Set as desktop background') : t('Set as lock screen'))
  } catch (e) {
    await alertDialog(target === 'desktop' ? t('Couldn’t set the background') : t('Couldn’t set the lock screen'), String(e))
  }
}

/**
 * File → Share: the saved file, or, with unsaved edits, a temporary copy that
 * includes them (markup, form entries, pixel edits).
 */
export async function shareDoc(doc: Doc | null = activeDoc.value): Promise<void> {
  if (!doc || doc.kind === 'notice') return
  try {
    let path = doc.path.peek()
    if (!path || doc.dirty.peek()) {
      const name = doc.name.peek()
      if (doc instanceof PdfDoc) {
        const { fileBytes } = await import('./actions')
        path = await platform.writeTemp(name.replace(/\.[^.]+$/, '') + '.pdf', await fileBytes(doc))
      } else if (doc instanceof ImageDoc) {
        const { bytes, ext } = await imageBytes(doc)
        path = await platform.writeTemp(`${name.replace(/\.[^.]+$/, '')}.${ext}`, bytes)
      }
    }
    if (path) await platform.shareFiles([path], doc.name.peek())
  } catch (e) {
    toast(String((e as Error).message ?? e), 'error')
  }
}

/** Explorer's right-click verbs, gathered into one request per selection. */
export async function handleShellRequest(r: ShellRequest): Promise<void> {
  try {
    if (r.action === 'combine') {
      const { combineIntoPdf } = await import('./actions')
      await combineIntoPdf(r.files)
    } else if (r.action === 'remove-location') {
      await removeLocationFrom(r.files)
    }
  } catch (e) {
    await alertDialog(r.action === 'combine' ? t('Couldn’t combine into PDF') : t('Couldn’t remove location info'), String((e as Error).message ?? e))
  }
}

async function removeLocationFrom(paths: string[]): Promise<void> {
  const supported = paths.filter(canRemoveLocation)
  const unsupported = paths.filter((p) => !canRemoveLocation(p)).map(platform.baseName)
  const failed = supported.length ? await withBusy(t('Removing location info…'), () => platform.removeLocation(supported)) : []
  const done = supported.length - failed.length
  const problems = [...failed, ...unsupported.map((n) => t('{file}: this format has no location info Glance can remove', { file: n }))]
  if (problems.length) {
    await alertDialog(
      done ? t('Removed location info from {done} of {total, plural, one {# file} other {# files}}', { done, total: paths.length }) : t('Couldn’t remove location info'),
      problems.join('\n')
    )
  } else {
    toast(done === 1 ? t('Removed location info from {file}', { file: platform.baseName(supported[0]) }) : t('{count, plural, one {Removed location info from # file} other {Removed location info from # files}}', { count: done }))
  }
}
