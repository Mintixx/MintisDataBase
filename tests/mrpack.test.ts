import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { ContentService } from '../electron/services/content'
import { DownloadRegistry } from '../electron/services/downloads'
import { InstanceService } from '../electron/services/instances'
import { ModpackService, loaderFromDependencies, parseMrpackIndex, safeRelPath } from '../electron/services/mrpack'
import type { ModrinthClient } from '../electron/services/modrinth'
import { tmpDir } from './helpers'

const h = (b: Uint8Array, a: 'sha1' | 'sha512') => createHash(a).update(b).digest('hex')
const MOD = strToU8('mod-bytes')
const MOD_URL = 'https://cdn.modrinth.com/data/x/mod.jar'

const index = (over: Record<string, unknown> = {}) => ({
  formatVersion: 1, game: 'minecraft', versionId: '1.0', name: 'Test Pack', summary: 'hi',
  files: [{ path: 'mods/mod.jar', hashes: { sha1: h(MOD, 'sha1'), sha512: h(MOD, 'sha512') }, downloads: [MOD_URL], fileSize: MOD.length, env: { client: 'required', server: 'required' } }],
  dependencies: { minecraft: '1.21.4', 'fabric-loader': '0.16.9' }, ...over
})
const pack = (idx: unknown, extra: Record<string, Uint8Array> = {}) => zipSync({ 'modrinth.index.json': strToU8(JSON.stringify(idx)), ...extra })

function setup(http?: (u: string) => Promise<Response>) {
  const root = tmpDir()
  const instances = new InstanceService(() => root)
  const downloads = new DownloadRegistry()
  const fetcher = http ?? (async (u: string) => (u === MOD_URL ? new Response(MOD) : new Response('', { status: 404 })))
  const client = { versionsByHashes: async () => new Map(), projects: async () => new Map() } as unknown as ModrinthClient
  const content = new ContentService(client, fetcher, instances, downloads)
  return { root, instances, downloads, content, svc: new ModpackService(fetcher, client, instances, downloads, content, path.join(root, 'tmp')) }
}

describe('safeRelPath', () => {
  it('accepts normal paths and rejects traversal', () => {
    expect(safeRelPath('mods/a.jar')).toBe('mods/a.jar')
    expect(safeRelPath('./config//x.toml')).toBe('config/x.toml')
    for (const bad of ['../x', 'a/../../x', '/etc/passwd', 'C:\\x', 'C:/x', '', '..', 'a\\..\\..\\b']) expect(safeRelPath(bad)).toBeNull()
  })
})

describe('mrpack index', () => {
  it('maps loaders, prefixing forge with the Minecraft version', () => {
    expect(loaderFromDependencies({ minecraft: '1.20.1', forge: '47.3.0' })).toEqual({ loader: 'forge', version: '1.20.1-47.3.0' })
    expect(loaderFromDependencies({ minecraft: '1.21.4', neoforge: '21.4.1' })).toEqual({ loader: 'neoforge', version: '21.4.1' })
    expect(loaderFromDependencies({ minecraft: '1.21.4', 'quilt-loader': '0.2' }).loader).toBe('quilt')
    expect(loaderFromDependencies({ minecraft: '1.21.4' })).toEqual({ loader: 'vanilla', version: null })
  })
  it('rejects malformed or hostile indexes', () => {
    expect(() => parseMrpackIndex(index({ formatVersion: 2 }))).toThrow(/Unsupported/)
    expect(() => parseMrpackIndex(index({ game: 'other' }))).toThrow(/Minecraft/)
    expect(() => parseMrpackIndex(index({ files: [{ path: '../evil.jar', downloads: ['x'] }] }))).toThrow(/unsafe/)
    expect(() => parseMrpackIndex(index({ files: [{ path: 'mods/a.jar', downloads: [] }] }))).toThrow(/No download/)
    expect(() => parseMrpackIndex(null)).toThrow()
  })
})

describe('ModpackService.importBuffer', () => {
  it('creates an instance, downloads verified files and applies overrides (client wins)', async () => {
    const t = setup()
    const inst = await t.svc.importBuffer(pack(index(), { 'overrides/config/a.toml': strToU8('base'), 'overrides/config/b.toml': strToU8('base'), 'client-overrides/config/b.toml': strToU8('client') }))
    expect(inst).toMatchObject({ name: 'Test Pack', mcVersion: '1.21.4', loader: 'fabric', loaderVersion: '0.16.9' })
    const dir = path.join(t.root, inst.id)
    expect(fs.readFileSync(path.join(dir, 'mods/mod.jar'))).toEqual(Buffer.from(MOD))
    expect(fs.readFileSync(path.join(dir, 'config/a.toml'), 'utf8')).toBe('base')
    expect(fs.readFileSync(path.join(dir, 'config/b.toml'), 'utf8')).toBe('client')
    t.downloads.flush()
    expect(t.downloads.list()[0]).toMatchObject({ kind: 'modpack', status: 'done' })
  })

  it('skips files the client does not need', async () => {
    const t = setup()
    const idx = index({ files: [{ path: 'mods/server.jar', hashes: {}, downloads: ['https://cdn.modrinth.com/none'], fileSize: 1, env: { client: 'unsupported' } }] })
    const inst = await t.svc.importBuffer(pack(idx))
    expect(fs.existsSync(path.join(t.root, inst.id, 'mods/server.jar'))).toBe(false)
  })

  it('rejects zip-slip in overrides and leaves no instance behind', async () => {
    const t = setup()
    await expect(t.svc.importBuffer(pack(index(), { 'overrides/../../evil.txt': strToU8('x') }))).rejects.toThrow(/Unsafe/)
    expect(t.instances.list()).toEqual([])
    expect(fs.existsSync(path.join(t.root, '..', 'evil.txt'))).toBe(false)
    expect(fs.readdirSync(t.root).filter((f) => !f.endsWith('.json'))).toEqual([])
  })

  it('aborts cleanly on a corrupt download', async () => {
    const t = setup(async () => new Response('tampered'))
    await expect(t.svc.importBuffer(pack(index()))).rejects.toThrow(/Checksum/)
    expect(t.instances.list()).toEqual([])
    t.downloads.flush()
    expect(t.downloads.list()[0].status).toBe('failed')
  })

  it('refuses downloads from non-allowed hosts', async () => {
    const t = setup()
    const idx = index({ files: [{ path: 'mods/a.jar', hashes: {}, downloads: ['https://evil.example/a.jar'], fileSize: 1 }] })
    await expect(t.svc.importBuffer(pack(idx))).rejects.toThrow()
    expect(t.instances.list()).toEqual([])
  })

  it('rejects things that are not mrpacks', async () => {
    const t = setup()
    await expect(t.svc.importBuffer(strToU8('not a zip'))).rejects.toThrow(/valid .mrpack/)
    await expect(t.svc.importBuffer(zipSync({ 'readme.txt': strToU8('x') }))).rejects.toThrow(/missing/)
  })

  it('tries mirror URLs in order', async () => {
    const t = setup(async (u) => (u === MOD_URL ? new Response(MOD) : new Response('', { status: 500 })))
    const idx = index({ files: [{ ...index().files[0], downloads: ['https://github.com/dead.jar', MOD_URL] }] })
    const inst = await t.svc.importBuffer(pack(idx))
    expect(fs.existsSync(path.join(t.root, inst.id, 'mods/mod.jar'))).toBe(true)
  })
})

describe('export', () => {
  it('round-trips: known mods by URL, unknown mods and configs as overrides', async () => {
    const t = setup()
    const src = await t.svc.importBuffer(pack(index(), { 'overrides/config/a.toml': strToU8('cfg') }))
    // the mod was installed from a modpack, so it has no Modrinth metadata -> bundled; add a local one too
    fs.writeFileSync(path.join(t.root, src.id, 'mods/local.jar'), 'local-bytes')
    const bytes = await t.svc.export(src.id)
    const z = unzipSync(bytes)
    const idx = JSON.parse(strFromU8(z['modrinth.index.json']))
    expect(idx).toMatchObject({ formatVersion: 1, game: 'minecraft', dependencies: { minecraft: '1.21.4', 'fabric-loader': '0.16.9' } })
    expect(Object.keys(z)).toEqual(expect.arrayContaining(['overrides/config/a.toml', 'overrides/mods/mod.jar', 'overrides/mods/local.jar']))
    // and it can be imported again
    const copy = await t.svc.importBuffer(bytes, 'Copy')
    expect(fs.readFileSync(path.join(t.root, copy.id, 'mods/local.jar'), 'utf8')).toBe('local-bytes')
    expect(copy.id).not.toBe(src.id)
  })

  it('references Modrinth-hosted mods by URL instead of bundling them', async () => {
    const t = setup()
    const inst = t.instances.create({ name: 'X', mcVersion: '1.21.4', loader: 'forge', loaderVersion: '1.21.4-54.0.1' })
    const dir = path.join(t.root, inst.id, 'mods'); fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'known.jar'), MOD)
    const meta = { version: 1, items: { 'mod/known.jar': { sha1: h(MOD, 'sha1'), sha512: h(MOD, 'sha512'), size: MOD.length, mtime: fs.statSync(path.join(dir, 'known.jar')).mtimeMs, url: MOD_URL, projectId: 'p', versionId: 'v', checked: true } } }
    fs.writeFileSync(path.join(t.root, inst.id, 'mintis-content.json'), JSON.stringify(meta))
    const z = unzipSync(await t.svc.export(inst.id))
    const idx = JSON.parse(strFromU8(z['modrinth.index.json']))
    expect(idx.files).toHaveLength(1)
    expect(idx.files[0]).toMatchObject({ path: 'mods/known.jar', downloads: [MOD_URL] })
    expect(idx.dependencies.forge).toBe('54.0.1')
    expect(z['overrides/mods/known.jar']).toBeUndefined()
  })
})
