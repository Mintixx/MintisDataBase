// Generates all Mintis brand assets from one geometric definition.
// Usage: node scripts/build-brand.mjs
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import png2icons from 'png2icons'

const ROOT = path.resolve(import.meta.dirname, '..')
const ACCENT = '#F2B544'
const INK = '#0B0D10'

const pt = (x, y) => `${+x.toFixed(2)},${+y.toFixed(2)}`
const poly = (pts, fill, opacity = 1) => `<polygon points="${pts.map((p) => pt(...p)).join(' ')}" fill="${fill}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`

/** Isometric block (viewBox 64) – accent top face, three dimming mintis below. */
function cube() {
  const top = [[32, 6], [54.5, 19], [32, 32], [9.5, 19]]
  const bands = [[0, 7, 0.95, 0.62], [10, 17, 0.62, 0.4], [20, 26, 0.38, 0.22]]
  let out = poly(top, ACCENT)
  for (const [a, b, l, r] of bands) {
    out += poly([[9.5, 19 + a], [32, 32 + a], [32, 32 + b], [9.5, 19 + b]], '#E9ECF2', l)
    out += poly([[32, 32 + a], [54.5, 19 + a], [54.5, 19 + b], [32, 32 + b]], '#E9ECF2', r)
  }
  return out
}

const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">${cube()}</svg>\n`

const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<rect x="64" y="64" width="896" height="896" rx="208" fill="${INK}"/>
<rect x="66" y="66" width="892" height="892" rx="206" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="4"/>
<g transform="translate(192 200) scale(10)">${cube()}</g></svg>\n`

const wordmark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 64" fill="none">
<g>${cube()}</g>
<text x="76" y="43" font-family="'Space Grotesk', 'Segoe UI', sans-serif" font-weight="700" font-size="30" letter-spacing="5" fill="#E9ECF2">MINTIS</text></svg>\n`

fs.writeFileSync(path.join(ROOT, 'brand/mintis-mark.svg'), mark)
fs.writeFileSync(path.join(ROOT, 'brand/mintis-icon.svg'), icon)
fs.writeFileSync(path.join(ROOT, 'brand/mintis-wordmark.svg'), wordmark)
fs.mkdirSync(path.join(ROOT, 'src/static/brand'), { recursive: true })
fs.writeFileSync(path.join(ROOT, 'src/static/brand/mark.svg'), mark)

const png = await sharp(Buffer.from(icon)).resize(1024, 1024).png().toBuffer()
fs.writeFileSync(path.join(ROOT, 'build/icon.png'), await sharp(png).resize(512, 512).png().toBuffer())
fs.writeFileSync(path.join(ROOT, 'build/icon.ico'), png2icons.createICO(png, png2icons.BICUBIC, 0, false, true))
fs.writeFileSync(path.join(ROOT, 'build/icon.icns'), png2icons.createICNS(png, png2icons.BICUBIC, 0))
console.log('brand assets written')
