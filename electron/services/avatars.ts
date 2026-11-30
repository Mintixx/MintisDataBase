import fs from 'node:fs'
import path from 'node:path'

export interface TexturesProfile {
  properties?: Array<{ name: string; value: string }>
}

/** Extracts the skin texture URL from Mojang's session-server profile response. */
export function skinUrlFromProfile(profile: TexturesProfile): string | null {
  const prop = profile.properties?.find((p) => p.name === 'textures')
  if (!prop) return null
  try {
    const json = JSON.parse(Buffer.from(prop.value, 'base64').toString('utf8'))
    const url: unknown = json?.textures?.SKIN?.url
    return typeof url === 'string' && /^https?:\/\/textures\.minecraft\.net\//.test(url) ? url.replace(/^http:/, 'https:') : null
  } catch {
    return null
  }
}

export type Fetcher = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown>; arrayBuffer(): Promise<ArrayBuffer> }>

const UUID_PATTERN = /^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i
const USERNAME_PATTERN = /^[a-z0-9_]{3,16}$/i

export async function resolveMinecraftUuid(player: string, fetcher: Fetcher): Promise<string | null> {
  const value = player.trim()
  if (UUID_PATTERN.test(value)) return value.replaceAll('-', '').toLowerCase()
  if (!USERNAME_PATTERN.test(value)) return null

  const response = await fetcher(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(value)}`)
  if (!response.ok) return null
  const profile: unknown = await response.json()
  if (typeof profile !== 'object' || profile === null || !('id' in profile)) return null
  const id = profile.id
  return typeof id === 'string' && /^[0-9a-f]{32}$/i.test(id) ? id.toLowerCase() : null
}

/** Resolves a Minecraft username or UUID to its skin PNG as a data URL. */
export class AvatarService {
  private memory = new Map<string, { at: number; value: string | null }>()

  constructor(
    private readonly fetcher: Fetcher,
    private readonly dir: string
  ) {}

  async skinDataUrl(player: string): Promise<string | null> {
    let uuid: string | null
    try {
      uuid = await resolveMinecraftUuid(player, this.fetcher)
    } catch {
      return null
    }
    if (!uuid) return null
    const hit = this.memory.get(uuid)
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.value
    const file = path.join(this.dir, `avatar-${uuid}.png`)
    try {
      const res = await this.fetcher(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid.replaceAll('-', '')}`)
      if (!res.ok) throw new Error('profile lookup failed')
      const url = skinUrlFromProfile((await res.json()) as TexturesProfile)
      if (!url) throw new Error('no skin')
      const img = await this.fetcher(url)
      if (!img.ok) throw new Error('texture download failed')
      const buf = Buffer.from(await img.arrayBuffer())
      fs.mkdirSync(this.dir, { recursive: true })
      fs.writeFileSync(file, buf)
      const value = `data:image/png;base64,${buf.toString('base64')}`
      this.memory.set(uuid, { at: Date.now(), value })
      return value
    } catch {
      // rate-limited / offline: fall back to last downloaded skin
      try {
        const value = `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`
        this.memory.set(uuid, { at: Date.now() - 8 * 60_000, value })
        return value
      } catch {
        this.memory.set(uuid, { at: Date.now() - 9 * 60_000, value: null })
        return null
      }
    }
  }
}
