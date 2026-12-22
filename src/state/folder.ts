/** Next and previous image in the folder, in the same tab, as in the Photos app. */
import { neighbour, sortNames } from '../core/folder'
import { pathKey } from '../core/paths'
import * as platform from '../platform'
import { closeDoc, openFiles } from './actions'
import { activeDoc, docs, ImageDoc, moveDoc } from './documents'
import { toast } from './ui'
import { t } from '../i18n'

let stepping = false

export async function stepImage(dir: 1 | -1): Promise<void> {
  const doc = activeDoc.peek()
  const path = doc?.path.peek()
  // A held arrow key goes as fast as images open, and no faster.
  if (!(doc instanceof ImageDoc) || !path || stepping) return
  stepping = true
  try {
    const key = (p: string): string => pathKey(p, platform.pathPolicy)
    const files = sortNames(await platform.folderImages(path), platform.baseName)
    const next = neighbour(files, path, dir, (a, b) => key(a) === key(b))
    if (!next) return toast(t('This is the only image in its folder.'))
    const already = docs.peek().some((d) => d.path.peek() && key(d.path.peek()!) === key(next))
    await openFiles([next])
    const opened = activeDoc.peek()
    if (already || !opened || opened === doc) return
    // It takes over the tab, unless the first image has changes only the user can decide about.
    await doc.settled()
    if (doc.dirty.peek()) return
    moveDoc(opened.id, docs.peek().indexOf(doc))
    await closeDoc(doc)
  } finally {
    stepping = false
  }
}
