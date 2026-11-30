import { useEffect, useState } from 'preact/hooks'
import steveUrl from '../../static/skins/steve.png'
import alexUrl from '../../static/skins/alex.png'
import { activeAccount, wardrobe } from '../../lib/store'
import { loadSkin } from '../ui/Avatar'

/** Pose + sizes. `scale` = CSS px per skin texel. The pose is fixed on purpose (no idle animation): the model "stands" in the box. */
export const VIEW = { yaw: -24, pitch: -4, heroScale: 12, wardrobeScale: 10 }

/** Emotes the hero can play. The keyframes live in styles/emotes.css (`[data-emote='<id>']`). */
export const EMOTES = [
  { id: 'wave', label: 'Wave', ms: 1900 },
  { id: 'hype', label: 'Hype', ms: 1800 },
  { id: 'clap', label: 'Clap', ms: 1700 },
  { id: 'dance', label: 'Dance', ms: 3600 },
  { id: 'spin', label: 'Spin', ms: 1300 }
] as const

// [w, h, d, u, v, x, y(centre), swing°] in skin texels; y is measured from the middle of the figure, swing pivots at the top of the part.
type Part = [number, number, number, number, number, number, number, number]

function parts(slim: boolean, legacy: boolean, bust: boolean): { base: Part[]; over: Part[] } {
  const aw = slim ? 3 : 4
  const ax = 4 + aw / 2
  const base: Part[] = [
    [8, 8, 8, 0, 0, 0, -12, 0],
    [8, 12, 4, 16, 16, 0, -2, 0],
    [aw, 12, 4, 40, 16, -ax, -2, -14],
    [aw, 12, 4, legacy ? 40 : 32, legacy ? 16 : 48, ax, -2, 12],
    [4, 12, 4, 0, 16, -2, 10, 10],
    [4, 12, 4, legacy ? 0 : 16, legacy ? 16 : 48, 2, 10, -8]
  ]
  const over: Part[] = legacy
    ? [[8, 8, 8, 32, 0, 0, -12, 0]]
    : [
        [8, 8, 8, 32, 0, 0, -12, 0],
        [8, 12, 4, 16, 32, 0, -2, 0],
        [aw, 12, 4, 40, 32, -ax, -2, -14],
        [aw, 12, 4, 48, 48, ax, -2, 12],
        [4, 12, 4, 0, 32, -2, 10, 10],
        [4, 12, 4, 0, 48, 2, 10, -8]
      ]
  const keep = bust ? 4 : 6 // bust = head, torso and both arms: cut at the waist
  return { base: base.slice(0, keep), over: over.filter((p) => (bust ? p[6] < 4 : true)).filter((_, i) => (bust ? i < 4 : true)) }
}

function box([w, h, d, u, v, x, y, swing]: Part, s: number, grow: number, texH: number, limb = ''): string {
  const W = w * s, H = h * s, D = d * s
  const face = (fw: number, fh: number, a: number, b: number, t: string) =>
    `<div class="fc" style="width:${fw}px;height:${fh}px;margin:${-fh / 2}px 0 0 ${-fw / 2}px;background-position:${-a * s}px ${-b * s}px;background-size:${64 * s}px ${texH * s}px;transform:${t}"></div>`
  const cube =
    `<div style="transform:translate3d(${x * s}px,${(y - h / 2) * s}px,0) rotateX(${swing}deg) translate3d(0,${(h / 2) * s}px,0) scale(${grow})">` +
    face(W, H, u + d, v + d, `translateZ(${D / 2}px)`) +
    face(W, H, u + 2 * d + w, v + d, `rotateY(180deg) translateZ(${D / 2}px)`) +
    face(D, H, u, v + d, `rotateY(-90deg) translateZ(${W / 2}px)`) +
    face(D, H, u + d + w, v + d, `rotateY(90deg) translateZ(${W / 2}px)`) +
    face(W, D, u + d, v, `rotateX(90deg) translateZ(${H / 2}px)`) +
    face(W, D, u + d + w, v, `rotateX(-90deg) translateZ(${H / 2}px)`) +
    '</div>'
  // limbs sit in a wrapper whose transform-origin is the shoulder, so a CSS emote can swing the whole arm (and its overlay layer)
  return limb ? `<div class="limb limb--${limb}" style="transform-origin:${x * s}px ${(y - h / 2) * s}px 0">${cube}</div>` : cube
}

/** Index of each part in `parts()`: 2 = right arm (screen left), 3 = left arm (screen right). */
const LIMB: Record<number, string> = { 2: 'r', 3: 'l' }

export function skinHtml(s: number, slim: boolean, legacy: boolean, bust: boolean): string {
  const { base, over } = parts(slim, legacy, bust)
  const texH = legacy ? 32 : 64
  return `<div class="p3" style="transform:rotateX(${VIEW.pitch}deg) rotateY(${VIEW.yaw}deg)">${base.map((p, i) => box(p, s, 1, texH, LIMB[i])).join('')}${over.map((p, i) => box(p, s, 1.09, texH, bust || !legacy ? LIMB[i] : '')).join('')}</div>`
}

/** Slim arms leave the 4th arm column empty; 64x32 skins are the legacy single-layer format. */
async function analyse(src: string): Promise<{ slim: boolean; legacy: boolean }> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const legacy = img.naturalHeight === 32
        const c = document.createElement('canvas')
        c.width = img.naturalWidth
        c.height = img.naturalHeight
        const ctx = c.getContext('2d')!
        ctx.drawImage(img, 0, 0)
        const alpha = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[3]
        resolve({ legacy, slim: !legacy && alpha(55, 20) === 0 && alpha(55, 31) === 0 })
      } catch {
        resolve({ slim: false, legacy: false })
      }
    }
    img.onerror = () => resolve({ slim: false, legacy: false })
    img.src = src
  })
}

/**
 * The player as a CSS-3D model (no WebGL): active Wardrobe slot → signed-in account's skin → bundled Steve. Place it inside a
 * `perspective` parent (see `.stage`); the origin (0,0) is the middle of the figure. `bust` cuts it at the waist.
 */
export type SkinPreview = { src: string; variant: 'classic' | 'slim' }

export function PlayerModel({ scale, bust = false, class: cls = '', emote, guest = false, skinOverride }: { scale: number; bust?: boolean; class?: string; /** name of the emote to play (see EMOTES); null/undefined = standing pose */ emote?: string | null; /** signed out: always show the default Steve skin */ guest?: boolean; skinOverride?: SkinPreview }) {
  const acc = activeAccount()
  const wd = wardrobe.value
  const slot = !guest && typeof wd.active === 'number' ? wd.slots[wd.active] : null
  const [skin, setSkin] = useState<{ src: string; slim: boolean; legacy: boolean }>({ src: steveUrl, slim: false, legacy: false })

  useEffect(() => {
    let dead = false
    void (async () => {
      let src: string | null = null
      let slim: boolean | null = null
      if (skinOverride) {
        src = skinOverride.src
        slim = skinOverride.variant === 'slim'
      } else if (slot) {
        src = slot.dataUrl
        slim = slot.variant === 'slim'
      } else if (!guest && wd.active === 'steve') {
        src = steveUrl
        slim = false
      } else if (!guest && wd.active === 'alex') {
        src = alexUrl
        slim = true
      } else if (acc && !guest) src = await loadSkin(acc.id)
      const url = src ?? steveUrl
      const info = await analyse(url)
      if (!dead) setSkin({ src: url, slim: slim ?? info.slim, legacy: info.legacy })
    })()
    return () => { dead = true }
  }, [acc?.id, guest, slot?.dataUrl, slot?.variant, skinOverride?.src, skinOverride?.variant, wd.active])

  const ms = emote ? EMOTES.find((e) => e.id === emote)?.ms : undefined
  return <div class={`skin3d ${cls}`} data-emote={emote ?? undefined} style={{ '--skin': `url("${skin.src}")`, ...(ms ? { '--emo-ms': `${ms}ms` } : {}) }} role="img" aria-label="Your Minecraft skin" dangerouslySetInnerHTML={{ __html: skinHtml(scale, skin.slim, skin.legacy, bust) }} />
}
