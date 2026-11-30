import type {
  CategoryInfo, LoaderType, ProjectDetail, ProjectHit, ProjectMember, ProjectType, ProjectVersion, SearchQuery, SearchResult, VersionDependency, VersionFile
} from '../../shared/types'

const API = 'https://api.modrinth.com/v2'

export type HttpFetch = (url: string, init?: RequestInit) => Promise<Response>

const isObj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null
const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : d)
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const PROJECT_TYPES: ProjectType[] = ['mod', 'modpack', 'resourcepack', 'shader']

// ---------- pure mappers (unit tested) ----------

/** Builds the Modrinth `facets` parameter: outer array = AND, inner arrays = OR. */
export function buildFacets(q: Pick<SearchQuery, 'projectType' | 'mcVersion' | 'loader' | 'categories'>): string {
  const facets: string[][] = [[`project_type:${q.projectType}`]]
  if (q.mcVersion) facets.push([`versions:${q.mcVersion}`])
  // loaders only apply to mods and modpacks; resource packs/shaders use other category names
  if (q.loader && q.loader !== 'vanilla' && (q.projectType === 'mod' || q.projectType === 'modpack')) facets.push([`categories:${q.loader}`])
  for (const c of q.categories) facets.push([`categories:${c}`])
  return JSON.stringify(facets)
}

export function searchUrl(q: SearchQuery): string {
  const p = new URLSearchParams({
    query: q.query.trim(),
    facets: buildFacets(q),
    index: q.sort,
    offset: String(Math.max(0, q.offset)),
    limit: String(Math.min(50, Math.max(1, q.limit)))
  })
  return `${API}/search?${p}`
}

export function mapHit(h: unknown): ProjectHit | null {
  if (!isObj(h)) return null
  const id = str(h.project_id ?? h.id)
  const type = str(h.project_type) as ProjectType
  if (!id || !PROJECT_TYPES.includes(type)) return null
  return {
    id,
    slug: str(h.slug, id),
    title: str(h.title, 'Untitled'),
    description: str(h.description),
    iconUrl: str(h.icon_url) || null,
    author: str(h.author),
    downloads: num(h.downloads),
    follows: num(h.follows),
    categories: strs(h.display_categories ?? h.categories),
    projectType: type,
    gameVersions: strs(h.versions),
    updatedAt: str(h.date_modified ?? h.updated)
  }
}

export function mapSearch(json: unknown): SearchResult {
  if (!isObj(json) || !Array.isArray(json.hits)) return { hits: [], total: 0 }
  return { hits: json.hits.map(mapHit).filter((h): h is ProjectHit => h !== null), total: num(json.total_hits) }
}

export function mapProject(json: unknown): ProjectDetail {
  const base = mapHit(json)
  if (!base || !isObj(json)) throw new Error('Unexpected response from Modrinth')
  const gallery = Array.isArray(json.gallery) ? json.gallery.filter(isObj).filter((g) => str(g.url)).map((g) => ({ url: str(g.url), title: str(g.title) })) : []
  return {
    ...base,
    categories: strs(json.categories),
    gameVersions: strs(json.game_versions),
    author: base.author,
    body: str(json.body),
    gallery,
    loaders: strs(json.loaders),
    license: isObj(json.license) ? str(json.license.name) || str(json.license.id) || null : null,
    sourceUrl: str(json.source_url) || null,
    issuesUrl: str(json.issues_url) || null,
    wikiUrl: str(json.wiki_url) || null,
    discordUrl: str(json.discord_url) || null,
    clientSide: str(json.client_side, 'unknown'),
    serverSide: str(json.server_side, 'unknown'),
    published: str(json.published),
    updated: str(json.updated),
    followers: num(json.followers),
    updatedAt: str(json.updated) || base.updatedAt
  }
}

/** `/project/{id}/members` -> people on the team, Owner first. */
export function mapMembers(json: unknown): ProjectMember[] {
  if (!Array.isArray(json)) return []
  return json
    .filter(isObj)
    .filter((m) => isObj(m.user) && str(m.user.username))
    .map((m) => ({ name: str(m.user.username), role: str(m.role, 'Member'), avatarUrl: str(m.user.avatar_url) || null, order: num(m.ordering) }))
    .sort((a, b) => Number(b.role === 'Owner') - Number(a.role === 'Owner') || a.order - b.order)
    .map(({ name, role, avatarUrl }) => ({ name, role, avatarUrl }))
}

export function mapVersion(v: unknown): ProjectVersion | null {
  if (!isObj(v) || !str(v.id) || !str(v.project_id)) return null
  const files: VersionFile[] = (Array.isArray(v.files) ? v.files : []).filter(isObj).filter((f) => str(f.url) && str(f.filename)).map((f) => ({
    url: str(f.url), filename: str(f.filename), size: num(f.size), primary: f.primary === true,
    sha1: str(f.hashes?.sha1) || null, sha512: str(f.hashes?.sha512) || null
  }))
  const dependencies: VersionDependency[] = (Array.isArray(v.dependencies) ? v.dependencies : []).filter(isObj).map((d) => ({
    projectId: str(d.project_id) || null, versionId: str(d.version_id) || null,
    type: (['required', 'optional', 'incompatible', 'embedded'].includes(str(d.dependency_type)) ? str(d.dependency_type) : 'optional') as VersionDependency['type']
  }))
  const channel = str(v.version_type)
  return {
    id: str(v.id), projectId: str(v.project_id), name: str(v.name), versionNumber: str(v.version_number),
    channel: channel === 'beta' || channel === 'alpha' ? channel : 'release',
    gameVersions: strs(v.game_versions), loaders: strs(v.loaders), datePublished: str(v.date_published), downloads: num(v.downloads), files, dependencies
  }
}

export const primaryFile = (v: ProjectVersion): VersionFile | null => v.files.find((f) => f.primary) ?? v.files[0] ?? null

/** Prefers stable releases; falls back to beta, then alpha. Input must be newest-first (the API order). */
export function pickBestVersion(versions: ProjectVersion[]): ProjectVersion | null {
  return versions.find((v) => v.channel === 'release') ?? versions.find((v) => v.channel === 'beta') ?? versions[0] ?? null
}

/** Loader names Modrinth uses for version filtering. Quilt can also run Fabric mods. */
export function loaderFilter(loader: LoaderType, projectType: ProjectType): string[] | null {
  if (projectType !== 'mod') return null
  if (loader === 'vanilla') return null
  return loader === 'quilt' ? ['quilt', 'fabric'] : [loader]
}

// ---------- client ----------

export class ModrinthError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}

export class ModrinthClient {
  constructor(private readonly http: HttpFetch) {}

  private async get(path: string): Promise<unknown> {
    const res = await this.http(`${API}${path}`)
    if (res.status === 404) throw new ModrinthError('Not found on Modrinth', 404)
    if (res.status === 429) throw new ModrinthError('Modrinth is rate-limiting requests. Please wait a moment.', 429)
    if (!res.ok) throw new ModrinthError(`Modrinth returned HTTP ${res.status}`, res.status)
    return res.json()
  }

  private async post(path: string, body: unknown): Promise<unknown> {
    const res = await this.http(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (!res.ok) throw new ModrinthError(`Modrinth returned HTTP ${res.status}`, res.status)
    return res.json()
  }

  async search(q: SearchQuery): Promise<SearchResult> {
    const res = await this.http(searchUrl(q))
    if (!res.ok) throw new ModrinthError(res.status === 429 ? 'Modrinth is rate-limiting requests. Please wait a moment.' : `Modrinth returned HTTP ${res.status}`, res.status)
    return mapSearch(await res.json())
  }

  async project(idOrSlug: string): Promise<ProjectDetail> {
    return mapProject(await this.get(`/project/${encodeURIComponent(idOrSlug)}`))
  }

  async members(idOrSlug: string): Promise<ProjectMember[]> {
    return mapMembers(await this.get(`/project/${encodeURIComponent(idOrSlug)}/members`))
  }

  async versions(projectId: string, filter: { mcVersion: string | null; loaders: string[] | null }): Promise<ProjectVersion[]> {
    const p = new URLSearchParams()
    if (filter.loaders?.length) p.set('loaders', JSON.stringify(filter.loaders))
    if (filter.mcVersion) p.set('game_versions', JSON.stringify([filter.mcVersion]))
    const json = await this.get(`/project/${encodeURIComponent(projectId)}/version?${p}`)
    return (Array.isArray(json) ? json : []).map(mapVersion).filter((v): v is ProjectVersion => v !== null)
  }

  async version(id: string): Promise<ProjectVersion> {
    const v = mapVersion(await this.get(`/version/${encodeURIComponent(id)}`))
    if (!v) throw new ModrinthError('Unexpected response from Modrinth')
    return v
  }

  private categoryCache: CategoryInfo[] | null = null

  /** Category names/groups used for filters. Cached for the session. */
  async categories(): Promise<CategoryInfo[]> {
    if (this.categoryCache) return this.categoryCache
    const json = await this.get('/tag/category')
    const list = (Array.isArray(json) ? json : []).filter(isObj).filter((c) => str(c.name) && PROJECT_TYPES.includes(str(c.project_type) as ProjectType)).map((c) => ({ name: str(c.name), projectType: str(c.project_type) as ProjectType, header: str(c.header, 'categories') }))
    if (list.length) this.categoryCache = list
    return list
  }

  /** Basic info for many projects at once (titles/icons for installed content). */
  async projects(ids: string[]): Promise<Map<string, ProjectHit>> {
    const out = new Map<string, ProjectHit>()
    if (!ids.length) return out
    const json = await this.get(`/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`)
    for (const p of Array.isArray(json) ? json : []) { const h = mapHit(p); if (h) out.set(h.id, h) }
    return out
  }

  /** Identifies files by SHA-1. Returns a map hash → version. */
  async versionsByHashes(hashes: string[]): Promise<Map<string, ProjectVersion>> {
    const out = new Map<string, ProjectVersion>()
    if (!hashes.length) return out
    const json = await this.post('/version_files', { hashes, algorithm: 'sha1' })
    if (isObj(json)) for (const [h, v] of Object.entries(json)) { const m = mapVersion(v); if (m) out.set(h, m) }
    return out
  }

  /** Latest compatible version for each hash. */
  async latestForHashes(hashes: string[], loaders: string[], gameVersions: string[]): Promise<Map<string, ProjectVersion>> {
    const out = new Map<string, ProjectVersion>()
    if (!hashes.length) return out
    const json = await this.post('/version_files/update', { hashes, algorithm: 'sha1', loaders, game_versions: gameVersions })
    if (isObj(json)) for (const [h, v] of Object.entries(json)) { const m = mapVersion(v); if (m) out.set(h, m) }
    return out
  }
}

export type { LoaderType }
