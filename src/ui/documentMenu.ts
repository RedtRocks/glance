import { displayCombo } from '../core/shortcuts'
import { PdfDoc, type Doc } from '../state/documents'
import { runSearch } from '../state/find'
import { commandById, isEnabled, isVisible, keysFor, runCommand } from '../state/commands'
import { contextMenu, findOpen, findQuery, type ContextMenuItem } from '../state/ui'
import { settings } from '../state/settings'
import * as platform from '../platform'
import { markSelection } from './markup/textSelection'
import { t } from '../i18n'

type Items = (ContextMenuItem | '-')[]

/** Menu items for commands, leaving out those that don't belong to the open file. */
export function commandItems(...ids: string[]): ContextMenuItem[] {
  return ids.filter(isVisible).map((id) => ({
    label: t(commandById.get(id)!.label),
    keys: keysFor(id)[0] ? displayCombo(keysFor(id)[0]) : '',
    disabled: !isEnabled(id),
    run: () => runCommand(id)
  }))
}

/** Groups with a line between them; empty ones leave no trace. */
function grouped(...groups: ContextMenuItem[][]): Items {
  return groups.filter((g) => g.length).flatMap((g, i) => (i ? ['-' as const, ...g] : g))
}

/** Right-click in the open file. Replaces the web view's own menu, which offers Reload and Save as. */
export function documentMenu(e: MouseEvent, doc: Doc): void {
  if ((e.target as HTMLElement).closest('input, textarea, [contenteditable="true"], .infobar, .markup-layer .text-box.editing')) return
  e.preventDefault()
  const text = getSelection()?.toString().trim() ?? ''
  const selection: ContextMenuItem[] = []
  if (text) {
    selection.push({ label: t('Copy'), keys: displayCombo('Ctrl+C'), run: () => platform.copyText(text) })
    const root = document.querySelector<HTMLElement>('.pdf-scroller')
    if (doc instanceof PdfDoc && root && !doc.locked.peek()) {
      selection.push({ label: t('Highlight'), run: () => markSelection(doc, root, 'highlight') }, { label: t('Underline'), run: () => markSelection(doc, root, 'underline') })
    }
    if (isVisible('edit.find') && text.length <= 100 && !text.includes('\n')) {
      selection.push({
        label: t('Find “{text}”', { text: text.length > 24 ? `${text.slice(0, 24)}…` : text }),
        run: () => {
          findQuery.value = text
          findOpen.value = true
          return runSearch(doc, text)
        }
      })
    }
  }
  const items = grouped(
    selection,
    commandItems('edit.copyImage', 'tools.copyImageText'),
    commandItems('edit.addBookmark', 'tools.note'),
    commandItems('tools.rotateLeft', 'tools.rotateRight'),
    commandItems('go.previousImage', 'go.nextImage'),
    commandItems('view.zoomToFit', 'view.actualSize'),
    commandItems('file.print', 'file.showInFolder', 'view.inspector')
  )
  // The way back when the bar with the menus is hidden.
  if (platform.isTauri && settings.peek().topBarHidden) {
    const keys = keysFor('view.hideTopBar')[0]
    items.push('-', { label: t('Show Top Bar'), keys: keys ? displayCombo(keys) : '', run: () => runCommand('view.hideTopBar') })
  }
  if (items.length) contextMenu.value = { x: e.clientX, y: e.clientY, items }
}
