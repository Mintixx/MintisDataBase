import { describe, expect, it } from 'vitest'
import { buildFacets, loaderFilter, mapHit, mapMembers, mapProject, mapSearch, mapVersion, pickBestVersion, searchUrl, ModrinthClient } from '../electron/services/modrinth'
import type { SearchQuery } from '../shared/types'

const q: SearchQuery = { query: 'sodium', projectType: 'mod', mcVersion: '1.21.4', loader: 'fabric', categories: ['optimization'], sort: 'downloads', offset: 20, limit: 20 }

describe('modrinth search', () => {
  it('builds AND-of-OR facets', () => {
    expect(JSON.parse(buildFacets(q))).toEqual([['project_type:mod'], ['versions:1.21.4'], ['categories:fabric'], ['categories:optimization']])
  })
  it('ignores the loader facet for resource packs and vanilla', () => {
    expect(JSON.parse(buildFacets({ ...q, projectType: 'resourcepack' }))).not.toContainEqual(['categories:fabric'])
    expect(JSON.parse(buildFacets({ ...q, loader: 'vanilla' }))).not.toContainEqual(['categories:vanilla'])
  })
  it('encodes the URL and clamps paging', () => {
    const u = new URL(searchUrl({ ...q, limit: 999, offset: -5 }))
    expect(u.pathname).toBe('/v2/search')
    expect(u.searchParams.get('index')).toBe('downloads')
    expect(u.searchParams.get('limit')).toBe('50')
    expect(u.searchParams.get('offset')).toBe('0')
    expect(u.searchParams.get('query')).toBe('sodium')
  })
  it('maps hits defensively', () => {
    const r = mapSearch({ total_hits: 2, hits: [{ project_id: 'AANobbMI', slug: 'sodium', title: 'Sodium', description: 'fast', icon_url: 'https://cdn.modrinth.com/i.png', author: 'jellysquid3', downloads: 5, follows: 2, project_type: 'mod', display_categories: ['optimization'], versions: ['1.21.4'], date_modified: 'x' }, { nope: 1 }] })
    expect(r.total).toBe(2)
    expect(r.hits).toHaveLength(1)
    expect(r.hits[0]).toMatchObject({ id: 'AANobbMI', title: 'Sodium', author: 'jellysquid3', categories: ['optimization'] })
    expect(mapSearch(null)).toEqual({ hits: [], total: 0 })
    expect(mapHit({ project_id: 'x', project_type: 'plugin' })).toBeNull()
  })
  it('maps a project with gallery and links', () => {
    const p = mapProject({ id: 'a', slug: 's', title: 'T', description: 'd', project_type: 'mod', body: '# hi', gallery: [{ url: 'https://cdn.modrinth.com/g.png', title: 'g' }, { title: 'bad' }], loaders: ['fabric'], game_versions: ['1.21.4'], license: { id: 'MIT', name: 'MIT License' }, source_url: 'https://github.com/x/y', client_side: 'required', server_side: 'optional' })
    expect(p.gallery).toHaveLength(1)
    expect(p.license).toBe('MIT License')
    expect(p.sourceUrl).toBe('https://github.com/x/y')
    expect(() => mapProject({})).toThrow()
  })
  it('maps dates/links and the team (Owner first)', () => {
    const p = mapProject({ id: 'a', slug: 's', title: 'T', project_type: 'mod', published: '2021-01-22T00:00:00Z', updated: '2026-11-24T00:00:00Z', followers: 9, discord_url: 'https://discord.gg/x' })
    expect(p.published).toBe('2021-01-22T00:00:00Z')
    expect(p.updatedAt).toBe('2026-11-24T00:00:00Z')
    expect(p.followers).toBe(9)
    expect(p.discordUrl).toBe('https://discord.gg/x')
    const team = mapMembers([{ role: 'Member', ordering: 0, user: { username: 'b' } }, { role: 'Owner', ordering: 1, user: { username: 'a', avatar_url: 'https://cdn.modrinth.com/a.png' } }, { role: 'Member', user: {} }])
    expect(team).toEqual([{ name: 'a', role: 'Owner', avatarUrl: 'https://cdn.modrinth.com/a.png' }, { name: 'b', role: 'Member', avatarUrl: null }])
    expect(mapMembers(null)).toEqual([])
  })
})

const ver = (id: string, channel: string) => mapVersion({ id, project_id: 'p', name: id, version_number: id, version_type: channel, game_versions: ['1.21.4'], loaders: ['fabric'], files: [{ url: 'https://cdn.modrinth.com/x.jar', filename: 'x.jar', size: 1, primary: true, hashes: { sha1: 'a', sha512: 'b' } }], dependencies: [{ project_id: 'dep', dependency_type: 'required' }, { project_id: 'bad', dependency_type: 'incompatible' }, { dependency_type: 'weird' }] })!

describe('versions', () => {
  it('maps files and dependencies', () => {
    const v = ver('1', 'release')
    expect(v.files[0]).toMatchObject({ sha1: 'a', sha512: 'b', primary: true })
    expect(v.dependencies.map((d) => d.type)).toEqual(['required', 'incompatible', 'optional'])
    expect(mapVersion({ id: '', project_id: '' })).toBeNull()
  })
  it('prefers releases, then beta, then alpha', () => {
    expect(pickBestVersion([ver('a', 'alpha'), ver('b', 'beta'), ver('r', 'release')])?.id).toBe('r')
    expect(pickBestVersion([ver('a', 'alpha'), ver('b', 'beta')])?.id).toBe('b')
    expect(pickBestVersion([])).toBeNull()
  })
  it('lets quilt load fabric mods and skips loader filters for non-mods', () => {
    expect(loaderFilter('quilt', 'mod')).toEqual(['quilt', 'fabric'])
    expect(loaderFilter('fabric', 'resourcepack')).toBeNull()
    expect(loaderFilter('vanilla', 'mod')).toBeNull()
  })
})

describe('ModrinthClient', () => {
  it('sends hash lookups as POST and maps results', async () => {
    let seen: { url: string; body: any } | null = null
    const c = new ModrinthClient(async (url, init) => { seen = { url, body: JSON.parse(String(init?.body)) }; return new Response(JSON.stringify({ abc: { id: 'v', project_id: 'p', files: [], dependencies: [] } })) })
    const m = await c.versionsByHashes(['abc'])
    expect(seen!.url).toContain('/version_files')
    expect(seen!.body).toEqual({ hashes: ['abc'], algorithm: 'sha1' })
    expect(m.get('abc')?.projectId).toBe('p')
  })
  it('reports friendly errors for 404 and 429', async () => {
    const c404 = new ModrinthClient(async () => new Response('', { status: 404 }))
    await expect(c404.project('x')).rejects.toThrow(/Not found/)
    const c429 = new ModrinthClient(async () => new Response('', { status: 429 }))
    await expect(c429.search(q)).rejects.toThrow(/rate-limiting/)
  })
})
