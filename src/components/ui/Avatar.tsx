import { useEffect, useRef } from 'preact/hooks'
import { api } from '../../lib/api'

const skinCache = new Map<string, Promise<string | null>>()
export const loadSkin = (uuid: string) => {
  let p = skinCache.get(uuid)
  if (!p) {
    p = api.invoke('accounts:skin', uuid).catch(() => null)
    skinCache.set(uuid, p)
  }
  return p
}
export const invalidateSkin = (uuid: string) => skinCache.delete(uuid)

/** Draws a Minecraft head (face + hat layer) from a skin image source onto a canvas. */
export function Head({ src, size = 32, radius = 8 }: { src: string | null; size?: number; radius?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, size, size)
    ctx.imageSmoothingEnabled = false
    if (!src) return
    const img = new Image()
    img.onload = () => {
      ctx.clearRect(0, 0, size, size)
      ctx.drawImage(img, 8, 8, 8, 8, 0, 0, size, size)
      ctx.drawImage(img, 40, 8, 8, 8, 0, 0, size, size)
    }
    img.src = src
  }, [src, size])
  return <canvas ref={ref} class="avatar" width={size} height={size} style={{ width: `${size}px`, height: `${size}px`, borderRadius: `${radius}px` }} />
}

export function Avatar({ uuid, size = 32 }: { uuid: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let cancelled = false
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, size, size)
    void loadSkin(uuid).then((src) => {
      if (cancelled || !src) return
      const img = new Image()
      img.onload = () => {
        if (cancelled) return
        ctx.clearRect(0, 0, size, size)
        ctx.drawImage(img, 8, 8, 8, 8, 0, 0, size, size)
        ctx.drawImage(img, 40, 8, 8, 8, 0, 0, size, size)
      }
      img.src = src
    })
    return () => {
      cancelled = true
    }
  }, [uuid, size])
  return <canvas ref={ref} class="avatar" width={size} height={size} style={{ width: `${size}px`, height: `${size}px` }} />
}
