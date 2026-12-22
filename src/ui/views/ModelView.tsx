import { useEffect, useRef, useState } from 'preact/hooks'
import type { ModelDoc } from '../../state/documents'
import type { Backdrop, CameraView, Lighting, Look, ModelStats, ModelViewer } from '../../model/viewer'
import { isDark } from '../../state/settings'
import { toast } from '../../state/ui'
import * as platform from '../../platform'
import { Icon } from '../Icon'
import { Popover } from '../markup/Popover'
import { FileLoader } from '../web/FileLoader'
import { InfoBar } from '../InfoBar'
import { webHosts } from '../../core/modelAssets'
import { intlLocale, msg, t } from '../../i18n'
import { isDoubleTap, isTap } from '../touchGestures'

/** A file next to the model, referenced by name (textures, .bin buffers, .mtl materials). */
function sibling(modelPath: string, relative: string): string {
  if (!platform.isTauri) return relative
  const dir = platform.dirName(modelPath)
  const sep = dir.includes('\\') ? '\\' : '/'
  return platform.schemeUrl('file', { path: `${dir}${sep}${relative.replace(/^\.\//, '').replace(/[\\/]/g, sep)}` })
}

const LIGHTING: [Lighting, string][] = [
  ['studio', msg('Studio')],
  ['soft', msg('Soft')],
  ['sunlight', msg('Sunlight')],
  ['dramatic', msg('Dramatic')],
  ['flat', msg('Flat')]
]
const BACKDROPS: [Backdrop, string][] = [
  ['theme', msg('Default')],
  ['white', msg('White')],
  ['black', msg('Black')],
  ['gradient', msg('Gradient')],
  ['room', msg('Studio room')]
]
const LOOKS: [Look, string][] = [
  ['original', msg('Original')],
  ['clay', msg('Clay')],
  ['normals', msg('Normals')],
  ['xray', msg('X-ray')]
]
const VIEWS: [CameraView, string][] = [
  ['front', msg('Front')],
  ['back', msg('Back')],
  ['left', msg('Left')],
  ['right', msg('Right')],
  ['top', msg('Top')],
  ['bottom', msg('Bottom')],
  ['home', msg('Three-quarter')]
]

/** A labeled row of choices in the Effects flyout. */
function Choices<T extends string>({ label, options, value, onPick }: { label: string; options: [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div class="effect-group" role="radiogroup" aria-label={t(label)}>
      <span class="flyout-label">{t(label)}</span>
      <div class="effect-chips">
        {options.map(([v, text]) => (
          <button key={v} class={`effect-chip ${value === v ? 'pressed' : ''}`} role="radio" aria-checked={value === v} onClick={() => onPick(v)}>
            {t(text)}
          </button>
        ))}
      </div>
    </div>
  )
}

function fmt(n: number): string {
  return new Intl.NumberFormat(intlLocale.value, { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

function resetEffects(doc: ModelDoc): void {
  doc.lighting.value = 'studio'
  doc.backdrop.value = 'theme'
  doc.look.value = 'original'
  doc.shadow.value = false
  doc.grid.value = false
}

/** Orbit (drag or two-finger touchpad drag), pan (right-drag, Shift+drag or Shift + two fingers), zoom (wheel or pinch); floating controls like Preview's 3D view. */
export function ModelView({ doc }: { doc: ModelDoc }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewer = useRef<ModelViewer | null>(null)
  const [stats, setStats] = useState<ModelStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Sites the model wants files from, held back until the user allows them.
  const [webSites, setWebSites] = useState<string[]>([])
  const [allowWeb, setAllowWeb] = useState(false)
  const dark = isDark()

  useEffect(() => {
    let alive = true
    let v: ModelViewer | null = null
    const held: string[] = []
    setWebSites([])
    const c = canvas.current!
    const ro = new ResizeObserver(() => v?.resize())
    ro.observe(c)
    void (async () => {
      try {
        const bytes = await platform.readFile(doc.probe.path)
        const { createViewer } = await import('../../model/viewer')
        const created = await createViewer(c, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, doc.name.peek(), {
          resolve: (rel) => sibling(doc.probe.path, rel),
          dark,
          bar: document.querySelector('.phone-dock') ? 156 : 72,
          web: {
            allow: allowWeb,
            blocked: (url) => {
              held.push(url)
              if (alive) setWebSites(webHosts(held))
            }
          }
        })
        if (!alive) return created.dispose()
        v = created
        viewer.current = created
        setStats(created.stats)
        created.setWireframe(doc.wireframe.peek())
        created.setAutoRotate(doc.autoRotate.peek())
        created.setLighting(doc.lighting.peek())
        created.setBackdrop(doc.backdrop.peek())
        created.setLook(doc.look.peek())
        created.setShadow(doc.shadow.peek())
        created.setGrid(doc.grid.peek())
      } catch (e) {
        if (alive) setError((e as Error).message || String(e))
      }
    })()
    return () => {
      alive = false
      ro.disconnect()
      v?.dispose()
      viewer.current = null
    }
  }, [doc, allowWeb])

  // Touch: one finger orbits and two pinch or pan (OrbitControls); a double-tap resets the view.
  useEffect(() => {
    const c = canvas.current!
    let down: { x: number; y: number; t: number } | null = null
    let last: { x: number; y: number; t: number } | null = null
    const onStart = (e: TouchEvent): void => {
      const p = e.touches[0]
      down = e.touches.length === 1 ? { x: p.clientX, y: p.clientY, t: e.timeStamp } : null
    }
    const onEnd = (e: TouchEvent): void => {
      const p = e.changedTouches[0]
      const start = down
      down = null
      if (!start || e.touches.length || !p) return
      const tap = { x: p.clientX, y: p.clientY, t: e.timeStamp }
      if (!isTap(tap.x - start.x, tap.y - start.y, tap.t - start.t)) return void (last = null)
      if (last && isDoubleTap(last, tap)) {
        last = null
        viewer.current?.resetView()
      } else last = tap
    }
    c.addEventListener('touchstart', onStart, { passive: true })
    c.addEventListener('touchend', onEnd)
    return () => {
      c.removeEventListener('touchstart', onStart)
      c.removeEventListener('touchend', onEnd)
    }
  }, [])

  useEffect(() => viewer.current?.setWireframe(doc.wireframe.value), [doc.wireframe.value])
  useEffect(() => viewer.current?.setAutoRotate(doc.autoRotate.value), [doc.autoRotate.value])
  useEffect(() => viewer.current?.setLighting(doc.lighting.value), [doc.lighting.value])
  useEffect(() => viewer.current?.setBackdrop(doc.backdrop.value), [doc.backdrop.value])
  useEffect(() => viewer.current?.setLook(doc.look.value), [doc.look.value])
  useEffect(() => viewer.current?.setShadow(doc.shadow.value), [doc.shadow.value])
  useEffect(() => viewer.current?.setGrid(doc.grid.value), [doc.grid.value])
  useEffect(() => viewer.current?.setDark(dark), [dark])

  // Commands (zoom, reset, export snapshot) arrive as requests.
  const effectsOn = doc.lighting.value !== 'studio' || doc.backdrop.value !== 'theme' || doc.look.value !== 'original' || doc.shadow.value || doc.grid.value

  const req = doc.viewRequest.value
  useEffect(() => {
    const v = viewer.current
    if (!req || !v) return
    doc.viewRequest.value = null
    if (req.kind === 'reset') v.resetView()
    else if (req.kind === 'view') v.setView(req.view)
    else if (req.kind === 'zoom') canvas.current?.dispatchEvent(new WheelEvent('wheel', { deltaY: req.dir > 0 ? -240 : 240, bubbles: true, cancelable: true }))
    else if (req.kind === 'snapshot') void snapshot()
  }, [req])

  const snapshot = async (): Promise<void> => {
    const v = viewer.current
    if (!v) return
    const base = doc.name.peek().replace(/\.[^.]+$/, '')
    const target = await platform.saveDialog(`${base}.png`, [{ name: t('PNG image'), extensions: ['png'] }])
    if (!target) return
    await platform.writeFile(target, new Uint8Array(await (await v.snapshot()).arrayBuffer()))
    toast(t('Snapshot saved'))
  }

  return (
    <div class="model-view">
      <canvas ref={canvas} class="model-canvas" aria-label={t('3D view of {name}', { name: doc.name.value })} />
      {webSites.length > 0 && (
        <div class="model-web-bar">
          <InfoBar
            severity="warning"
            title={t('This model wants files from the web')}
            actions={
              // The desktop app's content policy never lets a page reach the web.
              platform.isWeb && (
                <button class="btn" onClick={() => setAllowWeb(true)}>
                  {t('Load them')}
                </button>
              )
            }
            onClose={() => setWebSites([])}
          >
            {platform.isWeb
              ? t('Loading them tells {sites} that you opened this model.', { sites: webSites.join(', ') })
              : t('Glance doesn’t load files from {sites}, so some textures may be missing.', { sites: webSites.join(', ') })}
          </InfoBar>
        </div>
      )}
      {error ? (
        <div class="notice model-error">
          <h2>{t('Glance can’t show this model')}</h2>
          <p>{error}</p>
        </div>
      ) : (
        !stats && (
          <div class="model-loading muted">{platform.isWeb ? <FileLoader name={doc.name.value} /> : t('Loading model…')}</div>
        )
      )}
      {stats && (
        <div class="model-controls" role="toolbar" aria-label={t('3D view')}>
          <button class="tb-button" title={t('Reset view (Ctrl+9)')} aria-label={t('Reset view')} onClick={() => viewer.current?.resetView()}>
            <Icon name="zoomFit" />
          </button>
          <button class={`tb-button ${doc.wireframe.value ? 'pressed' : ''}`} title={t('Wireframe (W)')} aria-label={t('Wireframe')} aria-pressed={doc.wireframe.value} onClick={() => (doc.wireframe.value = !doc.wireframe.value)}>
            <Icon name="grid" />
          </button>
          <button class={`tb-button ${doc.autoRotate.value ? 'pressed' : ''}`} title={t('Turntable (T)')} aria-label={t('Turntable')} aria-pressed={doc.autoRotate.value} onClick={() => (doc.autoRotate.value = !doc.autoRotate.value)}>
            <Icon name="rotateRight" />
          </button>
          <Popover icon="cube" label={t('Camera views')}>
            {(close) => (
              <div class="flyout-col">
                {VIEWS.map(([view, label]) => (
                  <button
                    key={view}
                    class="menu-item"
                    onClick={() => {
                      viewer.current?.setView(view)
                      close()
                    }}
                  >
                    <span>{t(label)}</span>
                  </button>
                ))}
              </div>
            )}
          </Popover>
          <Popover icon="sparkle" label={t('Effects')} pressed={effectsOn}>
            {() => (
              <div class="effects">
                <Choices label={msg('Lighting')} options={LIGHTING} value={doc.lighting.value} onPick={(v) => (doc.lighting.value = v)} />
                <Choices label={msg('Background')} options={BACKDROPS} value={doc.backdrop.value} onPick={(v) => (doc.backdrop.value = v)} />
                <Choices label={msg('Material')} options={LOOKS} value={doc.look.value} onPick={(v) => (doc.look.value = v)} />
                <div class="effect-toggles">
                  <label>
                    <input type="checkbox" checked={doc.shadow.value} onChange={(e) => (doc.shadow.value = (e.target as HTMLInputElement).checked)} /> {t('Ground shadow')}
                  </label>
                  <label>
                    <input type="checkbox" checked={doc.grid.value} onChange={(e) => (doc.grid.value = (e.target as HTMLInputElement).checked)} /> {t('Floor grid')}
                  </label>
                </div>
                <button class="btn effect-reset" disabled={!effectsOn} onClick={() => resetEffects(doc)}>
                  {t('Reset effects')}
                </button>
              </div>
            )}
          </Popover>
          <button class="tb-button" title={t('Save snapshot (Ctrl+E)')} aria-label={t('Save snapshot')} onClick={() => void snapshot()}>
            <Icon name="exportIcon" />
          </button>
          <span class="model-stats muted">
            {stats.animations
              ? t('{count, plural, one {{triangles} triangle} other {{triangles} triangles}} · {meshes, plural, one {# mesh} other {# meshes}} · {animations, plural, one {# animation} other {# animations}}', {
                  count: stats.triangles,
                  triangles: fmt(stats.triangles),
                  meshes: stats.meshes,
                  animations: stats.animations
                })
              : t('{count, plural, one {{triangles} triangle} other {{triangles} triangles}} · {meshes, plural, one {# mesh} other {# meshes}}', { count: stats.triangles, triangles: fmt(stats.triangles), meshes: stats.meshes })}
          </span>
        </div>
      )}
    </div>
  )
}
