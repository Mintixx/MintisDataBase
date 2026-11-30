/**
 * Instance artwork.
 *
 * Every instance gets a deterministic, original voxel landscape (seeded by the instance id + Minecraft version, coloured by
 * mod loader), generated as a tiny SVG data-URL – no network, no bundled third-party art.
 *
 * To use your own pictures instead, drop images into `src/static/art/` and name them after what they should apply to,
 * most specific first:  `<instance-id>.jpg`  →  `<minecraft-version>.jpg` (e.g. `1.21.1.jpg`)  →  `<loader>.jpg` (e.g. `fabric.jpg`)
 * →  `default.jpg`.  png / webp / avif / jpeg work too.
 */

interface ArtTarget {
  id: string
  mcVersion: string
  loader: string
}

const custom = import.meta.glob('../static/art/*.{jpg,jpeg,png,webp,avif}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const customByName = new Map<string, string>(Object.entries(custom).map(([p, url]) => [p.split('/').pop()!.replace(/\.[^.]+$/, '').toLowerCase(), url]))

interface Palette {
  sky: [string, string, string]
  sun: string
  far: string
  grass: string
  grassDark: string
  dirt: string
  dirtDark: string
  leaf: string
  leafDark: string
  trunk: string
  cloud: string
  stars: boolean
}

const PALETTES: Record<string, Palette> = {
  vanilla: { sky: ['#3f8fe3', '#7fc1f3', '#d9f0ff'], sun: '#fffbe3', far: '#7ea6cc', grass: '#69b645', grassDark: '#47922f', dirt: '#85593a', dirtDark: '#6a4529', leaf: '#46a23a', leafDark: '#2f7d2c', trunk: '#6f4c2b', cloud: '#ffffff', stars: false },
  fabric: { sky: ['#5668c4', '#c98cc0', '#ffd3b4'], sun: '#fff1da', far: '#8c78b9', grass: '#7cc562', grassDark: '#559c48', dirt: '#8d6144', dirtDark: '#714a33', leaf: '#f6a9cd', leafDark: '#e48bb7', trunk: '#5e3d3c', cloud: '#fff3f1', stars: false },
  quilt: { sky: ['#241b58', '#6a4aa8', '#e3a4da'], sun: '#f3ecff', far: '#5d4c98', grass: '#55b98a', grassDark: '#2f8d6c', dirt: '#5d4764', dirtDark: '#46344f', leaf: '#a283ff', leafDark: '#7b5cd8', trunk: '#3c2b50', cloud: '#e9defa', stars: true },
  forge: { sky: ['#2a1013', '#8c2c1f', '#ff9c4c'], sun: '#ffd47c', far: '#5c2622', grass: '#cb7a40', grassDark: '#94502c', dirt: '#4e2b24', dirtDark: '#3a201b', leaf: '#eaa23e', leafDark: '#c87a2b', trunk: '#2e1b15', cloud: '#ffc79a', stars: true },
  neoforge: { sky: ['#1f3a6f', '#f0a45a', '#ffe28e'], sun: '#fff4c8', far: '#8c6b8c', grass: '#90c44b', grassDark: '#5f9b36', dirt: '#7f5b36', dirtDark: '#654625', leaf: '#ffc54a', leafDark: '#ea9d2c', trunk: '#5c3e23', cloud: '#fff0d0', stars: false }
}

const W = 240
const H = 135

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function rng(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const toRgb = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = toRgb(a)
  const [r2, g2, b2] = toRgb(b)
  const f = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0')
  return `#${f(r1, r2)}${f(g1, g2)}${f(b1, b2)}`
}

/** Integer ridge line made from three sine waves – every column's top edge. */
function ridge(r: () => number, base: number, amp: number): number[] {
  const waves = [0, 1, 2].map((i) => ({ f: (0.018 + r() * 0.03) * (1 + i * 1.7), p: r() * 6.28, a: amp / (1 + i * 1.1) }))
  return Array.from({ length: W }, (_, x) => Math.round(base + waves.reduce((s, w) => s + Math.sin(x * w.f + w.p) * w.a, 0)))
}

export function generateArtwork(seedKey: string, loader: string): string {
  const pal = PALETTES[loader] ?? PALETTES.vanilla
  const r = rng(hash(seedKey))
  const out: string[] = []
  const rect = (x: number, y: number, w: number, h: number, fill: string, op = 1) => {
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${op < 1 ? ` opacity="${op.toFixed(2)}"` : ''}/>`)
  }

  // sky – banded like pixel art
  const bands = 30
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1)
    const c = t < 0.55 ? mix(pal.sky[0], pal.sky[1], t / 0.55) : mix(pal.sky[1], pal.sky[2], (t - 0.55) / 0.45)
    rect(0, Math.floor((i * 96) / bands), W, Math.ceil(96 / bands) + 1, c)
  }
  rect(0, 95, W, H - 95, pal.sky[2])

  if (pal.stars) {
    for (let i = 0; i < 70; i++) rect(Math.floor(r() * W), Math.floor(r() * 54), 1, 1, '#ffffff', 0.25 + r() * 0.75)
  }

  // sun / moon with square halos
  const sx = 24 + Math.floor(r() * (W - 80))
  const sy = 12 + Math.floor(r() * 26)
  rect(sx - 16, sy - 16, 44, 44, pal.sun, 0.035)
  rect(sx - 10, sy - 10, 32, 32, pal.sun, 0.07)
  rect(sx - 4, sy - 4, 20, 20, pal.sun, 0.16)
  rect(sx, sy, 12, 12, pal.sun)

  // blocky clouds
  const clouds = 4 + Math.floor(r() * 3)
  for (let i = 0; i < clouds; i++) {
    const cx = 70 + Math.floor(r() * (W - 70))
    const cy = 8 + Math.floor(r() * 42)
    const w = 18 + Math.floor(r() * 22)
    rect(cx, cy, w, 3, pal.cloud, 0.78)
    rect(cx + 4, cy - 3, Math.floor(w * 0.55), 3, pal.cloud, 0.78)
    rect(cx + 2, cy + 3, w - 6, 2, mix(pal.cloud, pal.sky[1], 0.35), 0.7)
  }

  // floating blocks
  const palette = [
    [pal.grass, pal.dirt],
    ['#c8392f', '#f4ede0'],
    [pal.leaf, pal.leafDark]
  ]
  for (let i = 0; i < 4; i++) {
    const s = 6 + Math.floor(r() * 5)
    const bx = Math.floor(r() * (W - s))
    const by = 14 + Math.floor(r() * 50)
    const [top, side] = palette[Math.floor(r() * palette.length)]
    rect(bx, by, s, s, side)
    rect(bx, by, s, 2, top)
    rect(bx, by + 2, 1, s - 2, mix(side, '#ffffff', 0.25))
    rect(bx + s - 1, by + 2, 1, s - 2, mix(side, '#000000', 0.3))
    rect(bx, by + s - 1, s, 1, mix(side, '#000000', 0.3))
    if (side === '#f4ede0') rect(bx, by + Math.floor(s / 2) - 1, s, 2, '#2a2a2a')
  }

  // terrain layers: far → near
  const layers = [
    { base: 74, amp: 11, kind: 'far' as const },
    { base: 88, amp: 8, kind: 'mid' as const },
    { base: 104, amp: 8, kind: 'near' as const },
    { base: 122, amp: 4, kind: 'front' as const }
  ]
  layers.forEach((layer, li) => {
    const tops = ridge(r, layer.base, layer.amp)
    const shade = li === 3 ? 0.55 : li === 2 ? 0.1 : li === 1 ? 0.22 : 0.0
    const grass = mix(pal.grass, '#000000', shade)
    const grassDark = mix(pal.grassDark, '#000000', shade)
    const dirt = mix(pal.dirt, '#000000', shade)
    const far = mix(pal.far, pal.sky[2], 0.18)
    for (let x = 0; x < W; ) {
      let run = 1
      while (x + run < W && tops[x + run] === tops[x]) run++
      const top = tops[x]
      if (layer.kind === 'far') {
        rect(x, top, run, H - top, far)
        rect(x, top, run, 1, mix(far, '#ffffff', 0.18))
      } else {
        rect(x, top, run, H - top, dirt)
        rect(x, top, run, 2, grass)
        rect(x, top + 2, run, 1, grassDark)
      }
      x += run
    }
    if (layer.kind !== 'far') {
      // speckles in the dirt
      const n = layer.kind === 'front' ? 50 : 110
      for (let i = 0; i < n; i++) {
        const x = Math.floor(r() * W)
        const y = tops[x] + 4 + Math.floor(r() * Math.max(1, H - tops[x] - 5))
        const stone = r() < 0.35
        rect(x, y, stone ? 2 : 1, 1, stone ? mix('#8b8b8b', '#000000', shade) : mix(pal.dirtDark, '#000000', shade), 0.9)
      }
    }
    // trees
    if (layer.kind === 'mid' || layer.kind === 'near') {
      const n = layer.kind === 'mid' ? 9 : 5
      for (let i = 0; i < n; i++) {
        const x = 6 + Math.floor(r() * (W - 14))
        const top = tops[x]
        const th = 7 + Math.floor(r() * 5)
        const lf = mix(pal.leaf, '#000000', shade)
        const lfd = mix(pal.leafDark, '#000000', shade)
        const trunk = mix(pal.trunk, '#000000', shade)
        rect(x, top - th, 2, th, trunk)
        rect(x - 3, top - th - 3, 8, 3, lf)
        rect(x - 5, top - th, 12, 3, lfd)
        rect(x - 2, top - th - 6, 6, 3, lf)
        rect(x - 5, top - th + 2, 12, 1, mix(lfd, '#000000', 0.25))
      }
    }
  })

  // drifting particles (petals / embers / fireflies)
  for (let i = 0; i < 18; i++) rect(Math.floor(r() * W), 60 + Math.floor(r() * 60), 1, 1, pal.leaf, 0.35 + r() * 0.6)

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">${out.join('')}</svg>`
}

const cache = new Map<string, string>()

/** CSS-ready `url(...)` value for an instance's artwork. */
export function artUrl(target: ArtTarget): string {
  const key = `${target.id}|${target.mcVersion}|${target.loader}`
  const hit = cache.get(key)
  if (hit) return hit
  const own = customByName.get(target.id.toLowerCase()) ?? customByName.get(target.mcVersion.toLowerCase()) ?? customByName.get(target.loader.toLowerCase()) ?? customByName.get('default')
  const url = own ?? `data:image/svg+xml;utf8,${encodeURIComponent(generateArtwork(`${target.mcVersion}:${target.id}`, target.loader))}`
  cache.set(key, url)
  return url
}

export const artCss = (target: ArtTarget): string => `url("${artUrl(target)}")`

