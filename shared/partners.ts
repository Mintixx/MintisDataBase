import partnerConfig from '../Patneredserver.json'

/** Partner servers from Patneredserver.json, shared by the main process and UI. Order controls display order. */
export interface PartnerServer {
  name: string
  host: string
  /** category chip on the Servers page */
  tag: 'Minigames' | 'PvP' | 'MMORPG' | 'Anarchy' | 'Survival'
  /** fallback tile colour until the server's own favicon has been fetched */
  color: string
}

export const MAX_QUICK_PLAY_SERVERS = 32
export const MAX_PARTNER_SERVERS = 4

const SERVER_TAGS = ['Minigames', 'PvP', 'MMORPG', 'Anarchy', 'Survival'] as const

function isServerTag(value: unknown): value is PartnerServer['tag'] {
  return SERVER_TAGS.some((tag) => tag === value)
}

export function parsePartnerServers(value: unknown): ReadonlyArray<PartnerServer> {
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value) as unknown
    } catch {
      throw new Error('Patneredserver.json is not valid JSON.')
    }
  }
  if (!Array.isArray(value)) throw new Error('Patneredserver.json must contain a server array.')
  if (value.length > MAX_PARTNER_SERVERS) throw new Error(`Patneredserver.json can contain at most ${MAX_PARTNER_SERVERS} servers.`)
  const hosts = new Set<string>()
  return value.map((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) throw new Error(`Patneredserver.json entry ${index + 1} must be an object.`)
    const server = entry as Record<string, unknown>
    if (
      typeof server.name !== 'string' || !server.name.trim() || server.name.length > 32 ||
      typeof server.host !== 'string' || !isJoinableHost(server.host) ||
      !isServerTag(server.tag) ||
      typeof server.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(server.color)
    ) {
      throw new Error(`Patneredserver.json entry ${index + 1} has invalid name, host, tag, or color.`)
    }
    if (hosts.has(server.host.toLowerCase())) throw new Error(`Patneredserver.json contains duplicate host "${server.host}".`)
    hosts.add(server.host.toLowerCase())
    return {
      name: server.name.trim(),
      host: server.host,
      tag: server.tag,
      color: server.color
    }
  })
}

export const PARTNER_SERVERS = parsePartnerServers(partnerConfig)
export const PARTNER_SERVERS_URL = 'https://raw.githubusercontent.com/Mintixx/MintisClientMessageMailHeader/refs/heads/main/Patneredserver.json'

/** Only plain host names (optionally with a valid :port) may be passed to the game as a join target. */
export function isJoinableHost(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 255) return false
  const match = /^([A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?)(?::(\d{1,5}))?$/.exec(v)
  if (!match) return false
  if (match[3] === undefined) return true
  const port = Number(match[3])
  return port >= 1 && port <= 65535
}

/** Readable text colour (dark/light) on a flat hex tile. */
export function tileInk(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.6 ? '#111111' : '#ffffff'
}
