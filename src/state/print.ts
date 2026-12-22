/**
 * Printing: pages are rasterized at print resolution into a print-only container and
 * handed to WebView2's print dialog (which offers every installed printer and
 * "Microsoft Print to PDF").
 */
import { ImageDoc, PreviewDoc, type Doc } from './documents'
import * as engine from '../image/engine'
import { imageUrlAsync } from '../platform'
import { toast, withBusy } from './ui'
import { openSerialized } from './actions'
import { t } from '../i18n'

const PRINT_SCALE = 150 / 72 // 150 DPI keeps memory reasonable for long documents

async function pdfPages(doc: Extract<Doc, { kind: 'pdf' }>, root: HTMLElement): Promise<void> {
  // Print what would be saved: markup and filled-in form fields included.
  const needsSerialize = doc.markup.peek().length > 0 || doc.formsEdited
  const proxy = needsSerialize ? await openSerialized(doc) : doc.proxy.value
  if (!proxy) return
  for (let i = 1; i <= proxy.numPages; i++) {
    const page = await proxy.getPage(i)
    const viewport = page.getViewport({ scale: PRINT_SCALE })
    const canvas = document.createElement('canvas')
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)
    await page.render({ canvas, viewport, annotationMode: 1 /* ENABLE: draw annotations and form values */ }).promise
    const img = document.createElement('img')
    img.src = canvas.toDataURL('image/jpeg', 0.92)
    img.className = 'print-page'
    root.appendChild(img)
    page.cleanup()
  }
}

export async function printDoc(doc: Doc | null): Promise<void> {
  if (!doc || doc.kind === 'notice') return
  // Videos, 3D models and fonts have nothing to put on paper.
  if (doc.kind === 'model' || (doc instanceof PreviewDoc && !doc.print)) return toast(t('This kind of file can’t be printed.'))
  const root = document.getElementById('print-root') ?? Object.assign(document.createElement('div'), { id: 'print-root' })
  document.body.appendChild(root)
  root.replaceChildren()
  await withBusy(t('Preparing to print…'), async () => {
    if (doc.kind === 'pdf') {
      await pdfPages(doc, root)
    } else if (doc instanceof PreviewDoc) {
      root.className = `print-preview print-${doc.flavor}`
      const pages = await doc.print!()
      const slide = pages.querySelector<HTMLElement>('.print-slide')
      const style = document.createElement('style')
      // Slides fill sheets of their own shape; Word pages bring their own side margins.
      style.textContent = `@page { ${slide ? `size: ${slide.style.width} ${slide.style.height}; margin: 0` : doc.flavor === 'word' ? 'margin: 20mm 0' : 'margin: 15mm'} }`
      root.append(style, pages)
      await Promise.all([...root.querySelectorAll('img')].map((img) => img.decode().catch(() => undefined)))
    } else if (doc instanceof ImageDoc && doc.editable && (doc.raster.peek() || doc.markup.peek().length || doc.redactions.peek().length)) {
      // Print what would be saved: edits, markup and redactions burned in.
      const png = await engine.encodePng(await engine.flatten(doc))
      const img = document.createElement('img')
      img.className = 'print-page'
      img.src = URL.createObjectURL(new Blob([png as Uint8Array<ArrayBuffer>], { type: 'image/png' }))
      await img.decode().catch(() => undefined)
      root.appendChild(img)
    } else {
      for (let p = 0; p < doc.pageCount.value; p++) {
        const img = document.createElement('img')
        img.className = 'print-page'
        img.src = await imageUrlAsync(doc.probe, p)
        await img.decode().catch(() => undefined)
        root.appendChild(img)
      }
    }
  })
  // Paper is white: print the light colours even from a dark window.
  const theme = document.documentElement.dataset.theme
  document.documentElement.dataset.theme = 'light'
  window.print()
  if (theme) document.documentElement.dataset.theme = theme
  root.className = ''
  for (const img of root.querySelectorAll('img')) if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src)
  root.replaceChildren()
}
