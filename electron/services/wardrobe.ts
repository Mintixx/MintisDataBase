import path from 'node:path'
import type { WardrobeSlot, WardrobeState } from '../../shared/types'
import { JsonStore } from '../core/json-store'

export const MAX_SKIN_BYTES = 25 * 1024
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

export const emptyWardrobe = (): WardrobeState => ({ slots: [null, null, null], active: null })

/** Throws a user-readable error unless `dataUrl` is a PNG of exactly 64x64 px and at most 25 KB. */
export function validateSkinDataUrl(dataUrl: string): void {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  if (!m) throw new Error('Skins must be PNG images.')
  const buf = Buffer.from(m[1], 'base64')
  if (buf.length > MAX_SKIN_BYTES) throw new Error('That skin is larger than 25 KB.')
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIGNATURE) || buf.toString('ascii', 12, 16) !== 'IHDR') throw new Error('That file is not a valid PNG.')
  const w = buf.readUInt32BE(16)
  const h = buf.readUInt32BE(20)
  if (w !== 64 || h !== 64) throw new Error(`Skins must be 64 × 64 px (this one is ${w} × ${h}).`)
}

function sanitize(raw: unknown): WardrobeState {
  const out = emptyWardrobe()
  const r = raw as Partial<WardrobeState> | null
  if (!r || !Array.isArray(r.slots)) return out
  for (let i = 0; i < 3; i++) {
    const s = r.slots[i] as Partial<WardrobeSlot> | null | undefined
    if (s && typeof s.dataUrl === 'string' && (s.variant === 'classic' || s.variant === 'slim')) {
      try {
        validateSkinDataUrl(s.dataUrl)
        out.slots[i] = { dataUrl: s.dataUrl, variant: s.variant }
      } catch {
        /* drop corrupt slot */
      }
    }
  }
  out.active = r.active === 'steve' || r.active === 'alex'
    ? r.active
    : typeof r.active === 'number' && r.active >= 0 && r.active < 3 && out.slots[r.active]
      ? r.active
      : null
  return out
}

/** Three local skin slots per account (key = account uuid, or `guest` when nobody is signed in). */
export class WardrobeService {
  constructor(private readonly dir: string) {}

  private store(key: string): JsonStore<WardrobeState> {
    if (!/^[0-9a-zA-Z-]{1,40}$/.test(key)) throw new Error('Invalid wardrobe key.')
    return new JsonStore<WardrobeState>(path.join(this.dir, `wardrobe-${key}.json`), emptyWardrobe)
  }

  get(key: string): WardrobeState {
    return sanitize(this.store(key).read())
  }

  private slotIndex(slot: number): number {
    if (!Number.isInteger(slot) || slot < 0 || slot > 2) throw new Error('Invalid skin slot.')
    return slot
  }

  set(key: string, slot: number, dataUrl: string, variant: 'classic' | 'slim'): WardrobeState {
    const i = this.slotIndex(slot)
    validateSkinDataUrl(dataUrl)
    const st = this.get(key)
    st.slots[i] = { dataUrl, variant: variant === 'slim' ? 'slim' : 'classic' }
    this.store(key).write(st)
    return st
  }

  remove(key: string, slot: number): WardrobeState {
    const i = this.slotIndex(slot)
    const st = this.get(key)
    st.slots[i] = null
    if (st.active === i) st.active = null
    this.store(key).write(st)
    return st
  }

  activate(key: string, slot: number | 'steve' | 'alex' | null): WardrobeState {
    const st = this.get(key)
    if (slot === null || slot === 'steve' || slot === 'alex') st.active = slot
    else {
      const i = this.slotIndex(slot)
      if (!st.slots[i]) throw new Error('That slot is empty.')
      st.active = i
    }
    this.store(key).write(st)
    return st
  }
}
