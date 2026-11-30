import fs from 'node:fs'
import path from 'node:path'
import type { QuickPlayServer, ServerStatus } from '../../shared/types'
import type { PartnerServer } from '../../shared/partners'
import { isJoinableHost, MAX_QUICK_PLAY_SERVERS, PARTNER_SERVERS, parsePartnerServers } from '../../shared/partners'

/** The partnered servers shown in the UI, in display order (defined in shared/partners.ts). */
export const PARTNERED_SERVERS: ReadonlyArray<PartnerServer> = PARTNER_SERVERS


type Json = (url: string) => Promise<unknown>

interface Parsed {
  online: boolean
  players: number | null
  icon: string | null
  motd: string | null
}

const isIcon = (v: unknown): v is string => typeof v === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 200_000
/** First non-empty line of a MOTD as plain text (colour codes stripped), or null. */
export function motdLine(v: unknown): string | null {
  const text = Array.isArray(v) ? v.filter((x) => typeof x === 'string').join('\n') : typeof v === 'string' ? v : ''
  const line = text.replace(/\u00a7./g, '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).find((l) => l.length > 0)
  return line ? line.slice(0, 120) : null
}
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null)

/** mcstatus.io v2 → { online, players: { online }, icon } */
export function parseMcStatus(json: unknown): Parsed | null {
  const j = json as { online?: unknown; players?: { online?: unknown }; icon?: unknown; motd?: { clean?: unknown } } | null
  if (!j || typeof j.online !== 'boolean') return null
  return { online: j.online, players: j.online ? num(j.players?.online) : 0, icon: isIcon(j.icon) ? j.icon : null, motd: motdLine(j.motd?.clean) }
}

/** mcsrvstat.us v3 → same shape (used as a fallback when the first API is down). */
export function parseMcSrvStat(json: unknown): Parsed | null {
  const j = json as { online?: unknown; players?: { online?: unknown }; icon?: unknown; motd?: { clean?: unknown } } | null
  if (!j || typeof j.online !== 'boolean') return null
  return { online: j.online, players: j.online ? num(j.players?.online) : 0, icon: isIcon(j.icon) ? j.icon : null, motd: motdLine(j.motd?.clean) }
}

const MAX_AGE = 45_000

/**
 * Live status of the partnered servers. Runs in the main process (the renderer's CSP blocks third-party requests),
 * caches the last good answer on disk (so the UI never shows 0 while loading / offline) and keeps favicons.
 */
export class ServerService {
  private state = new Map<string, ServerStatus>()
  private inflight: Promise<ServerStatus[]> | null = null
  private fetchedAt = 0
  private readonly file: string
  private servers: ReadonlyArray<PartnerServer>
  private partnerConfigInflight: Promise<{ servers: PartnerServer[]; warning: string | null }> | null = null
  private partnerConfigResult: { servers: PartnerServer[]; warning: string | null } | null = null

  constructor(
    private readonly getJson: Json,
    cacheDir: string,
    private readonly fallbackServers: ReadonlyArray<PartnerServer> = PARTNERED_SERVERS,
    private readonly getPartnerConfig?: () => Promise<unknown>
  ) {
    this.servers = fallbackServers
    this.file = path.join(cacheDir, 'servers.json')
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8')) as ServerStatus[]
      for (const s of saved) if (this.servers.some((x) => x.host === s.host)) this.state.set(s.host, { ...s, motd: s.motd ?? null })
    } catch {
      /* first run */
    }
  }

  async partners(force = false): Promise<{ servers: PartnerServer[]; warning: string | null }> {
    if (force) this.partnerConfigResult = null
    if (this.partnerConfigResult) return this.partnerConfigResult
    if (this.partnerConfigInflight) return this.partnerConfigInflight
    this.partnerConfigInflight = (async () => {
      let warning: string | null = null
      if (this.getPartnerConfig) {
        try {
          const remoteServers = parsePartnerServers(await this.getPartnerConfig())
          this.servers = remoteServers
        } catch (error) {
          this.servers = this.fallbackServers
          const reason = error instanceof Error ? error.message : 'Unknown configuration error.'
          warning = `${reason} Using the bundled server list instead.`
        }
      }
      this.partnerConfigResult = { servers: [...this.servers], warning }
      return this.partnerConfigResult
    })().finally(() => (this.partnerConfigInflight = null))
    return this.partnerConfigInflight
  }

  private snapshot(): ServerStatus[] {
    return this.servers.map(
      (s) => this.state.get(s.host) ?? { host: s.host, name: s.name, online: false, players: null, icon: null, motd: null, checkedAt: null }
    )
  }

  private async one(s: { name: string; host: string }): Promise<void> {
    const prev = this.state.get(s.host)
    let parsed: Parsed | null = null
    try {
      parsed = parseMcStatus(await this.getJson(`https://api.mcstatus.io/v2/status/java/${encodeURIComponent(s.host)}`))
    } catch {
      /* try the fallback */
    }
    if (!parsed) {
      try {
        parsed = parseMcSrvStat(await this.getJson(`https://api.mcsrvstat.us/3/${encodeURIComponent(s.host)}`))
      } catch {
        /* keep the previous value */
      }
    }
    if (!parsed) return
    this.state.set(s.host, {
      host: s.host,
      name: s.name,
      online: parsed.online,
      // an offline server keeps its last known icon; a failed lookup keeps everything (handled above)
      players: parsed.online ? parsed.players : 0,
      icon: parsed.icon ?? prev?.icon ?? null,
      motd: parsed.motd ?? prev?.motd ?? null,
      checkedAt: Date.now()
    })
  }

  /** Fetches status/favicon metadata for user-configured Quick Play servers. */
  async lookup(servers: QuickPlayServer[]): Promise<ServerStatus[]> {
    if (!Array.isArray(servers) || servers.length > MAX_QUICK_PLAY_SERVERS) throw new Error('Invalid Quick Play server list.')
    const normalized = servers.map((server) => {
      if (!server || typeof server.name !== 'string' || typeof server.host !== 'string') throw new Error('Invalid Quick Play server.')
      const name = server.name.trim().slice(0, 32)
      const host = server.host.trim()
      if (!name || !isJoinableHost(host)) throw new Error('Invalid Quick Play server address.')
      return { name, host }
    })
    const unique = [...new Map(normalized.map((server) => [server.host, server])).values()]
    await Promise.all(unique.map((server) => this.one(server)))
    return normalized.map((server) => {
      const cached = this.state.get(server.host)
      return cached ? { ...cached, name: server.name } : {
        host: server.host, name: server.name, online: false, players: null, icon: null, motd: null, checkedAt: null
      }
    })
  }

  /** Returns the cached list immediately when fresh, otherwise refreshes all servers in parallel. */
  async status(force = false): Promise<ServerStatus[]> {
    await this.partners()
    if (!force && Date.now() - this.fetchedAt < MAX_AGE) return this.snapshot()
    if (this.inflight) return this.inflight
    this.inflight = (async () => {
      await Promise.all(this.servers.map((s) => this.one(s)))
      this.fetchedAt = Date.now()
      try {
        fs.mkdirSync(path.dirname(this.file), { recursive: true })
        fs.writeFileSync(this.file, JSON.stringify(this.snapshot()))
      } catch {
        /* cache is best-effort */
      }
      return this.snapshot()
    })().finally(() => (this.inflight = null))
    return this.inflight
  }
}
