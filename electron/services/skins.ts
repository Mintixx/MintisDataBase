import path from 'node:path'
import { Skin, type Account, type ICape, type ISkin } from 'eml-lib'
import type { CapeEntry, SkinEntry, SkinLibrary } from '../../shared/types'
import { JsonStore } from '../core/json-store'

const DEFAULTS: SkinEntry[] = [
  { id: 'steve', url: 'https://textures.minecraft.net/texture/31f477eb1a7beee631c2ca64d06f8f68fa93a3386d04452ab27f43acdf1b60cb', variant: 'classic', state: 'inactive' },
  { id: 'alex', url: 'https://textures.minecraft.net/texture/46acd06e8483b176e8ea39fc12fe105eb3a2a4970f5100057e9d84d4b60bdfa7', variant: 'slim', state: 'inactive' }
]

const same = (a: SkinEntry, b: SkinEntry) => a.url === b.url && a.variant === b.variant

/** Merges skin lists, de-duplicating by texture + model. Earlier lists win. */
export function mergeSkins(...lists: SkinEntry[][]): SkinEntry[] {
  const out: SkinEntry[] = []
  for (const list of lists) for (const s of list) if (!out.some((o) => same(o, s))) out.push(s)
  return out
}

/**
 * Skin & cape management for the active account. State is keyed per account (uuid) – the template used one
 * global singleton and cache file, which leaked skins between accounts.
 */
export class SkinService {
  private cache = new Map<string, { token: string; skin: Skin }>()

  constructor(
    private readonly getAccount: () => Promise<Account>,
    private readonly dir: string
  ) {}

  private saved(uuid: string): JsonStore<SkinEntry[]> {
    return new JsonStore<SkinEntry[]>(path.join(this.dir, `skins-${uuid}.json`), () => [])
  }

  private async skinFor(): Promise<{ skin: Skin; uuid: string }> {
    const account = await this.getAccount()
    const hit = this.cache.get(account.uuid)
    if (hit && hit.token === account.accessToken) return { skin: hit.skin, uuid: account.uuid }
    const skin = new Skin(account)
    this.cache.set(account.uuid, { token: account.accessToken, skin })
    return { skin, uuid: account.uuid }
  }

  private async library(skin: Skin, uuid: string, reload = false): Promise<SkinLibrary> {
    if (reload) await skin.reload()
    let remote: SkinEntry[] = []
    let capes: CapeEntry[] = []
    try {
      remote = (await skin.getSkin()) as ISkin[]
      capes = (await skin.getCape()) as ICape[]
    } catch {
      /* offline: still show saved skins */
    }
    const store = this.saved(uuid)
    // remember every skin the account has worn so it can be re-applied later
    const merged = mergeSkins(remote, store.read())
    store.write(merged.map((s) => ({ ...s, state: 'inactive' as const })))
    return { skins: mergeSkins(merged, DEFAULTS), capes }
  }

  async list(): Promise<SkinLibrary> {
    const { skin, uuid } = await this.skinFor()
    return this.library(skin, uuid)
  }

  async apply(source: string, variant: 'classic' | 'slim'): Promise<SkinLibrary> {
    const { skin, uuid } = await this.skinFor()
    let payload: string | Blob = source
    if (source.startsWith('data:')) payload = await (await fetch(source)).blob()
    else if (!/^https:\/\/textures\.minecraft\.net\//.test(source)) throw new Error('Only Minecraft texture URLs or uploaded images can be applied.')
    await skin.updateSkin(payload, variant)
    return this.library(skin, uuid, true)
  }

  async remove(id: string): Promise<SkinLibrary> {
    const { skin, uuid } = await this.skinFor()
    const store = this.saved(uuid)
    store.write(store.read().filter((s) => s.id !== id))
    return this.library(skin, uuid)
  }

  async setCape(id: string | null): Promise<SkinLibrary> {
    const { skin, uuid } = await this.skinFor()
    if (id) await skin.switchCape(id)
    else await skin.hideCape()
    return this.library(skin, uuid, true)
  }
}
