import { useEffect, useRef, useState } from 'preact/hooks'
import { SkinViewer } from 'skinview3d'

export type WardrobePreviewSkin = {
  src: string
  model: 'default' | 'slim' | 'auto-detect'
}

export function SkinCanvas({ skin, cape, class: cls = '', label, zoom = 0.9 }: {
  skin: WardrobePreviewSkin
  cape?: string | null
  class?: string
  label: string
  zoom?: number
}) {
  const container = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const element = canvas.current
    const parent = container.current
    if (!element || !parent) return

    let viewer: SkinViewer | null = null
    let disposed = false
    setFailed(false)

    try {
      const bounds = parent.getBoundingClientRect()
      viewer = new SkinViewer({
        canvas: element,
        width: Math.max(1, bounds.width),
        height: Math.max(1, bounds.height),
        pixelRatio: 'match-device',
        zoom
      })
      viewer.controls.enableRotate = true
      viewer.controls.enableZoom = false
      viewer.controls.enablePan = false
      viewer.autoRotate = false
    } catch {
      viewer?.dispose()
      setFailed(true)
      return
    }

    const activeViewer = viewer
    const resize = () => {
      const bounds = parent.getBoundingClientRect()
      if (bounds.width > 0 && bounds.height > 0) activeViewer.setSize(bounds.width, bounds.height)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(parent)
    resize()

    try {
      const loads = [Promise.resolve(activeViewer.loadSkin(skin.src, { model: skin.model }))]
      if (cape) loads.push(Promise.resolve(activeViewer.loadCape(cape)))
      void Promise.all(loads).catch(() => {
        if (!disposed) setFailed(true)
      })
    } catch {
      setFailed(true)
    }

    return () => {
      disposed = true
      observer.disconnect()
      activeViewer.dispose()
    }
  }, [skin.src, skin.model, cape, zoom])

  return (
    <div ref={container} class={`skin-canvas ${cls}`}>
      <canvas ref={canvas} aria-label={label} />
      {failed && <span class="skin-canvas__error" role="alert">Skin preview unavailable.</span>}
    </div>
  )
}
