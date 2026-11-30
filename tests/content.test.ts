import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { ContentService, safeFileName } from '../electron/services/content'
import { DownloadRegistry } from '../electron/services/downloads'
import { downloadVerified, isAllowedUrl } from '../electron/services/http-download'
import { InstanceService } from '../electron/services/instances'
import { parseModMetadata } from '../electron/services/mod-info'
import { mapVersion, type ModrinthClient } from '../electron/services/modrinth'
import { tmpDir } from './helpers'

const sha1 = (b: Uint8Array) => createHash('sha1').update(b).digest('hex')
const sha512 = (b: Uint8Array) => createHash('sha512').update(b).digest('hex')

/** A tiny in-memory "Modrinth": projects, versions and file bytes. */
function world() {
  const blobs = new Map<string, Uint8Array>()
  const projects = new Map<string, any>()
  const versions = new Map<string, any>()
  const addProject = (id: string, title: string, type = 'mod') => projects.set(id, { id, slug: id, title, description: `${title} desc`, project_type: type, icon_url: null })
  const addVersion = (id: string, projectId: string, content: string, opts: { deps?: any[]; mc?: string[]; badHash?: boolean; filename?: string } = {}) => {
    const bytes = strToU8(content)
    const url = `https://cdn.modrinth.com/data/${projectId}/${id}.jar`
    blobs.set(url, bytes)
    const vid = `${projectId}_${id}`
    versions.set(vid, { id: vid, project_id: projectId, name: `${projectId} ${id}`, version_number: id, version_type: 'release', game_versions: opts.mc ?? ['1.21.4'], loaders: ['fabric'], dependencies: opts.deps ?? [], files: [{ url, filename: opts.filename ?? `${projectId}-${id}.jar`, size: bytes.length, primary: true, hashes: { sha1: opts.badHash ? 'f'.repeat(40) : sha1(bytes), sha512: opts.badHash ? 'e'.repeat(128) : sha512(bytes) } }] })
  }
  const client = {
    project: async (id: string) => { const p = projects.get(id); if (!p) throw new Error('Not found on Modrinth'); return { id: p.id, slug: p.slug, title: p.title, description: p.description, iconUrl: null, author: 'a', downloads: 0, follows: 0, categories: [], projectType: p.project_type, gameVersions: [], updatedAt: '', body: '', gallery: [], loaders: [], license: null, sourceUrl: null, issuesUrl: null, wikiUrl: null, clientSide: '', serverSide: '' } },
    projects: async (ids: string[]) => new Map(ids.filter((i) => projects.has(i)).map((i) => [i, { id: i, title: projects.get(i).title, description: '', iconUrl: null }])),
    versions: async (projectId: string, f: { mcVersion: string | null }) => [...versions.values()].filter((v) => v.project_id === projectId && (!f.mcVersion || v.game_versions.includes(f.mcVersion))).reverse().map((v) => mapVersion(v)!),
    version: async (id: string) => mapVersion(versions.get(id))!,
    versionsByHashes: async (hashes: string[]) => { const out = new Map(); for (const v of versions.values()) { const h = v.files[0].hashes.sha1; if (hashes.includes(h)) out.set(h, mapVersion(v)) } return out },
    latestForHashes: async (hashes: string[]) => { const out = new Map(); for (const h of hashes) { const cur = [...versions.values()].find((v) => v.files[0].hashes.sha1 === h); if (!cur) continue; const latest = [...versions.values()].filter((v) => v.project_id === cur.project_id).sort((a, b) => a.id.localeCompare(b.id)).pop(); out.set(h, mapVersion(latest)) } return out }
  } as unknown as ModrinthClient
  const http = async (url: string) => (blobs.has(url) ? new Response(blobs.get(url)!) : new Response('', { status: 404 }))
  return { client, http, addProject, addVersion, blobs }
}

function setup() {
  const root = tmpDir()
  const instances = new InstanceService(() => root)
  const inst = instances.create({ name: 'Test', mcVersion: '1.21.4', loader: 'fabric', loaderVersion: '0.16.9' })
  const w = world()
  const downloads = new DownloadRegistry()
  const content = new ContentService(w.client, w.http, instances, downloads)
  return { root, instances, inst, w, downloads, content, mods: path.join(root, inst.id, 'mods') }
}

describe('downloadVerified', () => {
  const bytes = strToU8('hello world')
  const http = async () => new Response(bytes)
  it('writes the file only after the checksum matches', async () => {
    const dest = path.join(tmpDir(), 'a.jar')
    await downloadVerified(http, { url: 'https://cdn.modrinth.com/a.jar', dest, sha512: sha512(bytes) })
    expect(fs.readFileSync(dest, 'utf8')).toBe('hello world')
    expect(fs.existsSync(dest + '.part')).toBe(false)
  })
  it('leaves nothing behind on a checksum mismatch', async () => {
    const dest = path.join(tmpDir(), 'a.jar')
    await expect(downloadVerified(http, { url: 'https://cdn.modrinth.com/a.jar', dest, sha1: '0'.repeat(40) })).rejects.toThrow(/Checksum/)
    expect(fs.readdirSync(path.dirname(dest))).toEqual([])
  })
  it('refuses unknown hosts and non-https', async () => {
    expect(isAllowedUrl('https://evil.example/x.jar')).toBe(false)
    expect(isAllowedUrl('http://cdn.modrinth.com/x.jar')).toBe(false)
    expect(isAllowedUrl('https://cdn.modrinth.com/x.jar')).toBe(true)
    await expect(downloadVerified(http, { url: 'https://evil.example/x.jar', dest: path.join(tmpDir(), 'x') })).rejects.toThrow(/Refusing/)
  })
})

describe('safeFileName', () => {
  it('blocks traversal', () => {
    expect(safeFileName('a.jar')).toBe('a.jar')
    for (const bad of ['../a.jar', 'x/y.jar', '..', '', 'a\\..\\b.jar']) expect(() => safeFileName(bad)).toThrow()
  })
})

describe('ContentService.install', () => {
  it('installs a mod and its required dependency, with metadata', async () => {
    const t = setup()
    t.w.addProject('lib', 'Fabric API'); t.w.addVersion('1.0', 'lib', 'libbytes')
    t.w.addProject('mod', 'Cool Mod'); t.w.addVersion('2.0', 'mod', 'modbytes', { deps: [{ project_id: 'lib', dependency_type: 'required' }] })
    const r = await t.content.install(t.inst.id, 'mod', null)
    expect(r.installed.sort()).toEqual(['lib-1.0.jar', 'mod-2.0.jar'])
    expect(r.warnings.join()).toContain('Fabric API')
    expect(fs.existsSync(path.join(t.mods, 'mod-2.0.jar'))).toBe(true)
    const list = await t.content.list(t.inst.id, 'mod')
    expect(list.map((m) => m.name).sort()).toEqual(['Cool Mod', 'Fabric API'])
    expect(list.every((m) => m.source === 'modrinth' && m.compatible === true)).toBe(true)
    t.downloads.flush()
    expect(t.downloads.list().every((d) => d.status === 'done')).toBe(true)
  })

  it('does not re-install what is already present', async () => {
    const t = setup()
    t.w.addProject('mod', 'Cool'); t.w.addVersion('1', 'mod', 'x')
    await t.content.install(t.inst.id, 'mod', null)
    const again = await t.content.install(t.inst.id, 'mod', null)
    expect(again.installed).toEqual([])
    expect(again.warnings[0]).toMatch(/already installed/)
  })

  it('blocks incompatible combinations', async () => {
    const t = setup()
    t.w.addProject('a', 'A'); t.w.addVersion('1', 'a', 'a')
    t.w.addProject('b', 'B'); t.w.addVersion('1', 'b', 'b', { deps: [{ project_id: 'a', dependency_type: 'incompatible' }] })
    await t.content.install(t.inst.id, 'a', null)
    await expect(t.content.install(t.inst.id, 'b', null)).rejects.toThrow(/incompatible/)
    expect(fs.readdirSync(t.mods).filter((f) => f.startsWith('b'))).toEqual([])
  })

  it('rolls back everything if one download is corrupt', async () => {
    const t = setup()
    t.w.addProject('lib', 'Lib'); t.w.addVersion('1', 'lib', 'lib')
    t.w.addProject('mod', 'Mod'); t.w.addVersion('1', 'mod', 'mod', { badHash: true, deps: [{ project_id: 'lib', dependency_type: 'required' }] })
    await expect(t.content.install(t.inst.id, 'mod', null)).rejects.toThrow(/Checksum/)
    expect(fs.readdirSync(t.mods)).toEqual([])
    t.downloads.flush()
    expect(t.downloads.list().some((d) => d.status === 'failed')).toBe(true)
  })

  it('explains when no compatible version exists', async () => {
    const t = setup()
    t.w.addProject('old', 'Old'); t.w.addVersion('1', 'old', 'x', { mc: ['1.8.9'] })
    await expect(t.content.install(t.inst.id, 'old', null)).rejects.toThrow(/compatible with Minecraft 1\.21\.4/)
  })

  it('refuses mods on vanilla and modpacks into instances', async () => {
    const t = setup()
    const v = t.instances.create({ name: 'Van', mcVersion: '1.21.4', loader: 'vanilla', loaderVersion: null })
    t.w.addProject('m', 'M'); t.w.addVersion('1', 'm', 'x'); t.w.addProject('pack', 'Pack', 'modpack')
    await expect(t.content.install(v.id, 'm', null)).rejects.toThrow(/Vanilla/)
    await expect(t.content.install(t.inst.id, 'pack', null)).rejects.toThrow(/new instances/)
  })
})

describe('ContentService management', () => {
  it('toggles, lists disabled mods, and removes with bulk operations', async () => {
    const t = setup()
    t.w.addProject('a', 'A'); t.w.addVersion('1', 'a', 'aa'); t.w.addProject('b', 'B'); t.w.addVersion('1', 'b', 'bb')
    await t.content.install(t.inst.id, 'a', null); await t.content.install(t.inst.id, 'b', null)
    t.content.toggle(t.inst.id, 'mod', ['a-1.jar', 'b-1.jar'], false)
    let list = await t.content.list(t.inst.id, 'mod')
    expect(list.map((m) => [m.name, m.enabled])).toEqual([['A', false], ['B', false]])
    expect(list[0].filename).toBe('a-1.jar.disabled')
    t.content.toggle(t.inst.id, 'mod', ['a-1.jar.disabled'], true)
    expect(fs.existsSync(path.join(t.mods, 'a-1.jar'))).toBe(true)
    t.content.remove(t.inst.id, 'mod', ['a-1.jar', 'b-1.jar.disabled'])
    list = await t.content.list(t.inst.id, 'mod')
    expect(list).toEqual([])
  })

  it('reads names for local jars from fabric.mod.json and flags nothing as compatible', async () => {
    const t = setup()
    fs.writeFileSync(path.join(t.mods, 'local.jar'), zipSync({ 'fabric.mod.json': strToU8(JSON.stringify({ id: 'local', name: 'Local Mod', version: '3.1', description: 'hand-made' })) }))
    const [m] = await t.content.list(t.inst.id, 'mod')
    expect(m).toMatchObject({ name: 'Local Mod', version: '3.1', description: 'hand-made', source: 'local', compatible: null })
  })

  it('identifies manually-added files by hash', async () => {
    const t = setup()
    t.w.addProject('known', 'Known Mod'); t.w.addVersion('9', 'known', 'knownbytes')
    fs.writeFileSync(path.join(t.mods, 'whatever.jar'), 'knownbytes')
    const [m] = await t.content.list(t.inst.id, 'mod')
    expect(m).toMatchObject({ name: 'Known Mod', source: 'modrinth', version: '9' })
  })

  it('finds updates and applies them, preserving the disabled state', async () => {
    const t = setup()
    t.w.addProject('m', 'M'); t.w.addVersion('1', 'm', 'old')
    await t.content.install(t.inst.id, 'm', null)
    t.content.toggle(t.inst.id, 'mod', ['m-1.jar'], false)
    t.w.addVersion('2', 'm', 'new')
    const ups = await t.content.updates(t.inst.id)
    expect(ups).toHaveLength(1)
    expect(ups[0]).toMatchObject({ newVersionNumber: '2', currentVersion: '1' })
    await t.content.update(t.inst.id, [ups[0].filename])
    expect(fs.readdirSync(t.mods).sort()).toEqual(['m-2.jar.disabled'])
    expect(await t.content.updates(t.inst.id)).toEqual([])
  })

  it('keeps the old file if the update download fails', async () => {
    const t = setup()
    t.w.addProject('m', 'M'); t.w.addVersion('1', 'm', 'old')
    await t.content.install(t.inst.id, 'm', null)
    t.w.addVersion('2', 'm', 'new', { badHash: true })
    const [u] = await t.content.updates(t.inst.id)
    await expect(t.content.update(t.inst.id, [u.filename])).rejects.toThrow()
    expect(fs.readdirSync(t.mods)).toEqual(['m-1.jar'])
  })
})

describe('mod metadata parser', () => {
  it('handles fabric, quilt and forge-style toml', () => {
    const f = (o: object) => strToU8(JSON.stringify(o))
    expect(parseModMetadata({ 'fabric.mod.json': f({ id: 'x', name: 'X', version: '1' }) })).toMatchObject({ name: 'X' })
    expect(parseModMetadata({ 'quilt.mod.json': f({ quilt_loader: { id: 'q', version: '2', metadata: { name: 'Q', description: 'd' } } }) })).toMatchObject({ name: 'Q', version: '2' })
    expect(parseModMetadata({ 'META-INF/mods.toml': strToU8('[[mods]]\nmodId="a"\nversion="1.2"\ndisplayName="Forge Mod"\ndescription=\'\'\'long text\'\'\'') })).toMatchObject({ name: 'Forge Mod', version: '1.2', description: 'long text' })
    expect(parseModMetadata({})).toBeNull()
    expect(parseModMetadata({ 'fabric.mod.json': strToU8('{broken') })).toBeNull()
  })
})
