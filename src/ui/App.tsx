import { useEffect } from 'preact/hooks'
import { activeDoc, activeId, docs, findByPath } from '../state/documents'
import { isDark, settings } from '../state/settings'
import { busy, feedbackOpen, cleanupOpen, collageOpen, reduceOpen, scanOpen, stampOpen, customizeOpen, inspectorOpen, aiOpen, narrowWindow, signaturesOpen, redactTextOpen, findOpen, settingsOpen, sidebarVisible, slideshow, toast } from '../state/ui'
import { confirmCloseWindow, openFiles } from '../state/actions'
import { startAutosave } from '../state/autosave'
import { restoreSession } from '../state/session'
import { startMcp } from '../state/mcp'
import { handleShellRequest } from '../state/shellActions'
import { checkForUpdates } from '../state/updates'
import { countInstall } from '../state/installCount'
import { UpdateBar } from './UpdateBar'
import { DefaultAppBar } from './DefaultAppBar'
import { offerDefaultApp } from '../state/defaultApp'
import * as platform from '../platform'
import { startWebApp } from '../platform/webApp'
import { t } from '../i18n'
import { DEFAULT_ACCENT, backdropFor, themeVars } from '../core/theme'
import { grainImage, windowGradient } from '../core/colourWheel'
import { WebNav } from './web/WebNav'
import { WebWelcome } from './web/WebWelcome'
import { documentMenu } from './documentMenu'
import { OpeningOverlay } from './web/FileLoader'
import { PageCounter, PhoneBar, PhoneDock, PhoneSearch, PhoneSheets } from './web/PhoneShell'
import { CommandBar } from './CommandBar'
import { TabStrip } from './TabStrip'
import { HiddenTopBar } from './HiddenTopBar'
import { Sidebar } from './sidebar/Sidebar'
import { PdfView } from './views/PdfView'
import { ImageView } from './views/ImageView'
import { NoticeView } from './views/NoticeView'
import { ModelView } from './views/ModelView'
import { PreviewView } from './views/PreviewView'
import { Welcome } from './views/Welcome'
import { Slideshow } from './views/Slideshow'
import { DialogHost } from './dialogs/Dialog'
import { SettingsDialog } from './dialogs/SettingsDialog'
import { CustomizeToolbar } from './dialogs/CustomizeToolbar'
import { Toasts } from './Toasts'
import { ContextMenu } from './ContextMenu'
import { BatchDialog } from './dialogs/BatchDialog'
import { CollageDialog } from './dialogs/CollageDialog'
import { VersionsDialog } from './dialogs/VersionsDialog'
import { versionsOpen } from '../state/versions'
import { batchOpen } from '../state/batch'
import { useShortcuts } from './useShortcuts'
import { useFileDrop } from './useFileDrop'
import { fileDragOver, pageDrag } from './dragState'
import { MarkupToolbar } from './markup/MarkupToolbar'
import { SignatureDialog } from './markup/SignatureDialog'
import { RedactionBar } from './RedactionBar'
import { ExternalAppBar } from './ExternalAppBar'
import { InspectorPane } from './InspectorPane'
import { ConflictBar } from './ConflictBar'
import { LockBar } from './LockBar'
import { SignatureBar } from './SignatureBar'
import { SignaturesPane } from './SignaturesPane'
import { AiSidebar } from './ai/AiSidebar'
import { AreaSelect } from './ai/AreaSelect'
import { selectingArea } from '../state/ai'
import { signatureDialog } from '../state/markupState'
import { adjustColorOpen, adjustSizeOpen, exportOpen, imageSelection } from '../state/imageState'
import { ImageDoc, PdfDoc } from '../state/documents'
import { RedactTextDialog } from './dialogs/RedactTextDialog'
import { CleanupDialog } from './dialogs/CleanupDialog'
import { ReduceDialog } from './dialogs/ReduceDialog'
import { StampDialog } from './dialogs/StampDialog'
import { FeedbackDialog } from './dialogs/FeedbackDialog'
import { ScanDialog } from './dialogs/ScanDialog'
import { PdfExportDialog } from './dialogs/PdfExportDialog'
import { AdjustColorPanel } from './image/AdjustColorPanel'
import { AdjustSizeDialog } from './image/AdjustSizeDialog'
import { ExportDialog } from './image/ExportDialog'

function Viewer() {
  const doc = activeDoc.value
  if (!doc) return platform.isWeb ? <WebWelcome /> : <Welcome />
  const phone = platform.isWeb && narrowWindow.value
  return (
    <div class="workspace">
      {sidebarVisible.value && !phone && <Sidebar key={`side-${doc.id}`} doc={doc} />}
      {/* Over the document on a phone: tapping the document puts it away again. */}
      {sidebarVisible.value && narrowWindow.value && !phone && <div class="scrim" onClick={() => (sidebarVisible.value = false)} />}
      <main class="viewer" aria-label={doc.name.value}>
        {(doc.kind === 'pdf' || doc.kind === 'image') && <RedactionBar doc={doc} />}
        <ExternalAppBar key={`app-${doc.id}`} doc={doc} />
        <ConflictBar doc={doc} />
        {doc.kind === 'pdf' && <LockBar doc={doc} />}
        {doc.kind === 'pdf' && <SignatureBar key={`sig-${doc.id}`} doc={doc} />}
        <div class="viewer-stage" onContextMenu={(e) => documentMenu(e, doc)}>
          {doc.kind === 'pdf' && <PdfView key={doc.id} doc={doc} />}
          {doc.kind === 'image' && <ImageView key={doc.id} doc={doc} />}
          {doc.kind === 'notice' && <NoticeView doc={doc} />}
          {doc.kind === 'model' && <ModelView key={doc.id} doc={doc} />}
          {doc.kind === 'preview' && <PreviewView key={doc.id} doc={doc} />}
        </div>
        {aiOpen.value && selectingArea.value && <AreaSelect doc={doc} />}
        {phone && <PageCounter doc={doc} />}
        {phone && <PhoneDock doc={doc} />}
      </main>
      {doc instanceof ImageDoc && doc.editable && adjustColorOpen.value && <AdjustColorPanel key={`color-${doc.id}`} doc={doc} />}
      {inspectorOpen.value && doc.kind !== 'notice' && <InspectorPane key={`info-${doc.id}`} doc={doc} />}
      {signaturesOpen.value && doc.kind === 'pdf' && <SignaturesPane key={`signatures-${doc.id}`} doc={doc} />}
      {aiOpen.value && platform.isTauri && <AiSidebar doc={doc} />}
    </div>
  )
}

export function App() {
  useShortcuts()
  useFileDrop()

  // Phones show the sidebar and the side panels over the document (see app.css).
  useEffect(() => {
    const narrow = matchMedia('(max-width: 700px)')
    const update = (): void => {
      if (narrow.matches === narrowWindow.peek()) return
      narrowWindow.value = narrow.matches
      sidebarVisible.value = !narrow.matches
    }
    narrow.addEventListener('change', update)
    return () => narrow.removeEventListener('change', update)
  }, [])

  // Theme + window material.
  const dark = isDark()
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark, settings.value.theme])
  const look = platform.isWeb ? 'wollo' : settings.value.look
  useEffect(() => {
    document.documentElement.dataset.look = look
  }, [look])
  useEffect(() => {
    if (!platform.isTauri) return
    void platform.setWindowLook(look === 'wollo', dark).then((m) => (document.documentElement.dataset.material = m))
  }, [look, dark])
  // Window colours from Settings → Customise, written over the look's own colours. The
  // gradient and grain paint the window behind the chrome (data-gradient in app.css).
  const { colours, strength, grain } = settings.value
  const key = colours.join()
  useEffect(() => {
    const root = document.documentElement
    const vars = themeVars({ accent: colours[0] ?? DEFAULT_ACCENT, strength, look, dark })
    const backdrop = [grainImage(grain), windowGradient(colours, strength, backdropFor(look, dark))].filter(Boolean).join(', ')
    if (backdrop) vars['--window-gradient'] = backdrop
    for (const name of [...root.style].filter((n) => n.startsWith('--'))) if (!(name in vars)) root.style.removeProperty(name)
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value)
    if (backdrop) root.dataset.gradient = ''
    else delete root.dataset.gradient
  }, [key, strength, grain, look, dark])

  // Files from the command line (Open with, Send to), later launches, and new windows.
  useEffect(() => {
    const fromHash = /open=([^&]+)/.exec(location.hash)
    const hashFiles: string[] = fromHash ? JSON.parse(decodeURIComponent(fromHash[1])) : []
    // Last session's tabs first, so a file Glance was launched with ends up in front.
    let stopSession: (() => void) | undefined
    void restoreSession()
      .catch((e) => (console.error(e), () => {}))
      .then((stop) => {
        stopSession = stop
        return platform.initialFiles()
      })
      .then((files) => openFiles([...hashFiles, ...files]))
    let dispose: (() => void) | undefined
    void platform.onOpenFiles((paths) => void openFiles(paths)).then((d) => (dispose = d))
    let unshell: (() => void) | undefined
    void platform.onShellRequest((r) => void handleShellRequest(r)).then((d) => (unshell = d))
    // Started by an AI app (glance-mcp): stay hidden until a tool opens something.
    void platform.launchedForAi().then((hidden) => (hidden ? undefined : platform.showWindow()))
    let stopMcp: (() => void) | undefined
    void startMcp().then((s) => (stopMcp = s))
    // Files the operating system hands to the installed web app (Open with, Share).
    startWebApp(
      (paths) => void openFiles(paths),
      () => toast(t('Glance is ready to use offline.'))
    )
    const stopAutosave = startAutosave()
    // A few seconds after start, so it never competes with opening files.
    const updateTimer = window.setTimeout(() => {
      void checkForUpdates()
      void countInstall()
    }, 5000)
    const defaultAppTimer = window.setTimeout(() => void offerDefaultApp(), 3000)
    // Another window asked us to show a file this window already has open.
    let unactivate: (() => void) | undefined
    void platform
      .onActivateFile((path) => {
        const d = findByPath(path)
        if (d) activeId.value = d.id
      })
      .then((u) => (unactivate = u))
    let unguard: (() => void) | undefined
    void platform
      .onCloseRequested(confirmCloseWindow, () => !!busy.peek() || docs.peek().some((d) => d.dirty.peek()))
      .then((u) => (unguard = u))
    return () => {
      dispose?.()
      unshell?.()
      stopMcp?.()
      unguard?.()
      stopAutosave()
      stopSession?.()
      unactivate?.()
      clearTimeout(updateTimer)
      clearTimeout(defaultAppTimer)
    }
  }, [])

  // Window title follows the active document (Windows shows it in the taskbar).
  const doc = activeDoc.value
  const phone = platform.isWeb && narrowWindow.value
  useEffect(() => {
    imageSelection.value = null
    adjustColorOpen.value = false
  }, [doc?.id])
  useEffect(() => {
    const name = doc?.name.value
    // i18n-ignore: Windows' "file - App" title format and the product name aren't translated
    void platform.setWindowTitle(name ? `${doc?.dirty.value ? '• ' : ''}${name} - Glance` : 'Glance')
  }, [doc, doc?.name.value, doc?.dirty.value])

  const sideTabs = !phone && !platform.isWeb && settings.value.tabs === 'side' && docs.value.length > 0
  // Collapsed top tabs leave the window (CommandBar lists the files instead), except while pages
  // are dragged, when the tabs are where they can be dropped.
  const topTabs = !sideTabs && docs.value.length > 0
  const folded = topTabs && settings.value.tabsCollapsed
  const bars = (
    <>
      {platform.isWeb ? <WebNav /> : topTabs && (!folded || pageDrag.value) && <TabStrip floating={folded} />}
      {(platform.isTauri || doc) && (
        <CommandBar tabs={!platform.isWeb && folded} />
      )}
    </>
  )
  // Markup tools and notices stay in place while the bar is hidden: they are there on request.
  const barHidden = platform.isTauri && settings.value.topBarHidden && docs.value.length > 0
  const desktopChrome = (
    <>
      {barHidden && <HiddenTopBar>{bars}</HiddenTopBar>}
      <header class="chrome">
        {!barHidden && bars}
        <MarkupToolbar />
        <UpdateBar />
        <DefaultAppBar />
      </header>
    </>
  )

  return (
    <div class={`app ${fileDragOver.value ? 'file-drag' : ''}`}>
      {phone ? (
        doc && (
          <header class="chrome">
            <PhoneBar doc={doc} />
            {findOpen.value && <PhoneSearch doc={doc} />}
          </header>
        )
      ) : sideTabs ? (
        // Tabs down the left side: the bar spans the window's height, beside the chrome and document.
        <div class="side-layout">
          <TabStrip vertical />
          <div class="side-main">
            {desktopChrome}
            <Viewer />
          </div>
        </div>
      ) : (
        desktopChrome
      )}
      {!sideTabs && <Viewer />}
      {/* On a phone the markup tools sit at the bottom, under the thumb. */}
      {phone && <MarkupToolbar />}
      {phone && <PhoneSheets />}
      {slideshow.value && <Slideshow />}
      {settingsOpen.value && <SettingsDialog />}
      {customizeOpen.value && <CustomizeToolbar />}
      {signatureDialog.value && <SignatureDialog />}
      {activeDoc.value instanceof ImageDoc && adjustSizeOpen.value && <AdjustSizeDialog doc={activeDoc.value} />}
      {activeDoc.value instanceof PdfDoc && redactTextOpen.value && <RedactTextDialog doc={activeDoc.value} />}
      {activeDoc.value instanceof PdfDoc && cleanupOpen.value && <CleanupDialog doc={activeDoc.value} />}
      {activeDoc.value instanceof PdfDoc && reduceOpen.value && <ReduceDialog doc={activeDoc.value} />}
      {activeDoc.value instanceof PdfDoc && stampOpen.value && <StampDialog doc={activeDoc.value} />}
      {activeDoc.value instanceof ImageDoc && exportOpen.value && <ExportDialog doc={activeDoc.value} />}
      {activeDoc.value instanceof PdfDoc && exportOpen.value && <PdfExportDialog doc={activeDoc.value} />}
      <OpeningOverlay />
      <DialogHost />
      <Toasts />
      <ContextMenu />
      {batchOpen.value && <BatchDialog />}
      {collageOpen.value && <CollageDialog />}
      {scanOpen.value && <ScanDialog />}
      {feedbackOpen.value && <FeedbackDialog />}
      {versionsOpen.value && activeDoc.value && <VersionsDialog key={activeDoc.value.id} doc={activeDoc.value} />}
    </div>
  )
}
