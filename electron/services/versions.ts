import fs from 'node:fs'
import path from 'node:path'
import type { LoaderType, LoaderVersionEntry, McVersionEntry, PatchNote } from '../../shared/types'

export type FetchJson = (url: string) => Promise<unknown>

const MOJANG_MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
const PATCH_NOTES = 'https://launchercontent.mojang.com/v2/javaPatchNotes.json'
const PATCH_NOTES_HOST = 'https://launchercontent.mojang.com'
const FABRIC_META = 'https://meta.fabricmc.net/v2/versions/loader'
const QUILT_META = 'https://meta.quiltmc.org/v3/versions/loader'
const FORGE_PROMOS = 'https://files.minecraftforge.net/maven/net/minecraftforge/forge/promotions_slim.json'
const NEOFORGE_VERSIONS = 'https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge'

const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

// ---------- pure parsers (unit tested) ----------

export function parseMinecraftVersions(json: unknown): McVersionEntry[] {
  if (!isObj(json)) return []
  return asArray(json.versions)
    .filter(isObj)
    .filter((v) => typeof v.id === 'string' && typeof v.type === 'string')
    .map((v) => ({ id: v.id as string, type: v.type as McVersionEntry['type'], releaseTime: String(v.releaseTime ?? '') }))
}

export function parseFabricLike(json: unknown): LoaderVersionEntry[] {
  return asArray(json)
    .filter(isObj)
    .map((e) => e.loader)
    .filter(isObj)
    .filter((l) => typeof l.version === 'string')
    .map((l) => ({ version: l.version as string, stable: l.stable === true }))
}

/** Forge versions are addressed as `<mc>-<forge>` (the maven coordinate eml-lib expects). */
export function parseForge(json: unknown, mc: string): LoaderVersionEntry[] {
  if (!isObj(json) || !isObj(json.promos)) return []
  const promos = json.promos as Record<string, unknown>
  const out: LoaderVersionEntry[] = []
  const rec = promos[`${mc}-recommended`]
  const latest = promos[`${mc}-latest`]
  if (typeof rec === 'string') out.push({ version: `${mc}-${rec}`, stable: true })
  if (typeof latest === 'string' && latest !== rec) out.push({ version: `${mc}-${latest}`, stable: false })
  return out
}

/** NeoForge numbering: MC 1.21.4 -> 21.4.x, MC 1.21 -> 21.0.x. Newer MC numbering schemes return nothing. */
export function neoForgePrefix(mc: string): string | null {
  const m = /^1\.(\d+)(?:\.(\d+))?$/.exec(mc)
  return m ? `${m[1]}.${m[2] ?? '0'}.` : null
}

export function parseNeoForge(json: unknown, mc: string): LoaderVersionEntry[] {
  const prefix = neoForgePrefix(mc)
  if (!prefix || !isObj(json)) return []
  const versions = asArray(json.versions).filter((v): v is string => typeof v === 'string' && v.startsWith(prefix))
  const num = (v: string) => Number.parseInt(v.slice(prefix.length), 10) || 0
  return versions
    .sort((a, b) => num(b) - num(a))
    .map((v) => ({ version: v, stable: !/-(beta|alpha|snapshot)/i.test(v) }))
}

/** Defensive parser: the patch-note feed is an undocumented launcher endpoint, so every field is optional. */
export function parsePatchNotes(json: unknown): PatchNote[] {
  if (!isObj(json)) return []
  return asArray(json.entries)
    .filter(isObj)
    .filter((e) => typeof e.title === 'string')
    .map((e) => {
      const image = isObj(e.image) && typeof e.image.url === 'string' ? e.image.url : null
      return {
        id: String(e.id ?? e.version ?? e.title),
        title: e.title as string,
        type: e.type === 'snapshot' ? ('snapshot' as const) : ('release' as const),
        version: String(e.version ?? ''),
        date: String(e.date ?? ''),
        imageUrl: image ? (image.startsWith('http') ? image : `${PATCH_NOTES_HOST}${image}`) : null,
        summary: stripHtml(String(e.shortText ?? e.body ?? '')).slice(0, 220)
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}

export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
}

// ---------- service ----------

const TTL = 10 * 60 * 1000

/** Fetches version metadata with an in-memory TTL cache and an on-disk fallback so the UI keeps working offline. */
export class VersionService {
  private memory = new Map<string, { at: number; data: unknown }>()

  constructor(
    private readonly fetchJson: FetchJson,
    private readonly cacheDir: string
  ) {}

  private async cached<T>(key: string, url: string, parse: (json: unknown) => T): Promise<T> {
    const hit = this.memory.get(key)
    if (hit && Date.now() - hit.at < TTL) return hit.data as T
    const file = path.join(this.cacheDir, `${key.replace(/[^a-z0-9._-]/gi, '_')}.json`)
    try {
      const json = await this.fetchJson(url)
      const data = parse(json)
      fs.mkdirSync(this.cacheDir, { recursive: true })
      fs.writeFileSync(file, JSON.stringify(json))
      this.memory.set(key, { at: Date.now(), data })
      return data
    } catch (err) {
      try {
        const data = parse(JSON.parse(fs.readFileSync(file, 'utf8')))
        this.memory.set(key, { at: Date.now() - TTL + 30_000, data }) // retry the network soon
        return data
      } catch {
        throw err
      }
    }
  }

  minecraft(): Promise<McVersionEntry[]> {
    return this.cached('mc-manifest', MOJANG_MANIFEST, parseMinecraftVersions)
  }

  patchNotes(): Promise<PatchNote[]> {
    return this.cached('patch-notes', PATCH_NOTES, parsePatchNotes)
  }

  async loader(loader: LoaderType, mc: string): Promise<LoaderVersionEntry[]> {
    const enc = encodeURIComponent(mc)
    switch (loader) {
      case 'vanilla':
        return []
      case 'fabric':
        return this.cached(`fabric-${mc}`, `${FABRIC_META}/${enc}`, parseFabricLike)
      case 'quilt':
        return this.cached(`quilt-${mc}`, `${QUILT_META}/${enc}`, parseFabricLike)
      case 'forge':
        return this.cached('forge-promos', FORGE_PROMOS, (j) => j).then((j) => parseForge(j, mc))
      case 'neoforge':
        return this.cached('neoforge-versions', NEOFORGE_VERSIONS, (j) => j).then((j) => parseNeoForge(j, mc))
    }
  }
}
