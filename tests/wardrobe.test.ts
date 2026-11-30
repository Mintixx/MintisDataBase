import zlib from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { WardrobeService, validateSkinDataUrl } from '../electron/services/wardrobe'
import { tmpDir } from './helpers'

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (b: Buffer) => {
  let c = 0xffffffff
  for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const c = Buffer.alloc(4)
  c.writeUInt32BE(crc(td))
  return Buffer.concat([len, td, c])
}
/** Builds a flat-colour RGBA PNG data URL. A non-zero `noise` pads it with a 26 KB text chunk so it exceeds the 25 KB limit (a 64x64 image alone never can). */
export function png(w: number, h: number, noise = 0): string {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let i = 0; i < raw.length; i++) raw[i] = noise ? Math.floor(Math.random() * 256) : i % (w * 4 + 1) === 0 ? 0 : 200
  const buf = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), ...(noise ? [chunk('tEXt', Buffer.alloc(26 * 1024, 1))] : []), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
  return `data:image/png;base64,${buf.toString('base64')}`
}

describe('wardrobe', () => {
  it('accepts a 64x64 PNG and rejects other sizes, formats and oversized files', () => {
    expect(() => validateSkinDataUrl(png(64, 64))).not.toThrow()
    expect(() => validateSkinDataUrl(png(64, 32))).toThrow(/64 × 64/)
    expect(() => validateSkinDataUrl(png(128, 128))).toThrow(/64 × 64/)
    expect(() => validateSkinDataUrl('data:image/jpeg;base64,AAAA')).toThrow(/PNG/)
    expect(() => validateSkinDataUrl(png(64, 64, 1))).toThrow(/25 KB/)
  })

  it('stores up to three skins, activates one and persists per key', () => {
    const dir = tmpDir()
    const w = new WardrobeService(dir)
    expect(w.get('abc')).toEqual({ slots: [null, null, null], active: null })
    w.set('abc', 0, png(64, 64), 'classic')
    w.set('abc', 2, png(64, 64), 'slim')
    expect(w.activate('abc', 2).active).toBe(2)
    expect(() => w.activate('abc', 1)).toThrow(/empty/)
    const again = new WardrobeService(dir).get('abc')
    expect(again.slots[2]?.variant).toBe('slim')
    expect(again.active).toBe(2)
    expect(new WardrobeService(dir).get('other').active).toBeNull()
    expect(w.remove('abc', 2).active).toBeNull()
  })

  it('persists built-in skin selections without changing saved slots', () => {
    const dir = tmpDir()
    const w = new WardrobeService(dir)
    const selected = w.activate('abc', 'alex')
    expect(selected.active).toBe('alex')
    expect(selected.slots).toEqual([null, null, null])
    expect(new WardrobeService(dir).get('abc').active).toBe('alex')
    expect(w.activate('abc', null).active).toBeNull()
  })

  it('rejects bad slot numbers and keys', () => {
    const w = new WardrobeService(tmpDir())
    expect(() => w.set('abc', 3, png(64, 64), 'classic')).toThrow(/slot/)
    expect(() => w.get('../evil')).toThrow(/key/)
  })
})
