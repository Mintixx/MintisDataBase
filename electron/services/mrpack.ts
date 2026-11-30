import fs from 'node:fs'
import path from 'node:path'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import type { ContentKind, Instance, LoaderType } from '../../shared/types'
import { isInside } from '../core/paths'
import { ContentError, KIND_DIR, type ContentService } from './content'
import type { DownloadRegistry } from './downloads'
import { DownloadError, downloadVerified, isAllowedUrl } from './http-download'
import type { InstanceService } from './instances'
import { primaryFile, type HttpFetch, type ModrinthClient } from './modrinth'

export interface MrpackFile {
  path: string
  hashes: { sha1?: string; sha512?: string }
  downloads: string[]
  fileSize: number
  env?: { client?: string; server?: string }
}

export interface MrpackIndex {
  formatVersion: 1
  game: 'minecraft'
  versionId: string
  name: string
  summary?: string
  files: MrpackFile[]
  dependencies: Record<string, string>
}

const MAX_OVERRIDE_BYTES = 1.5 * 1024 ** 3
const MAX_INDEX_BYTES = 8 * 1024 ** 2

/** Returns a normalised relative path, or `null` if it could escape the instance folder (zip-slip). */
export function safeRelPath(p: unknown): string | null {
  if (typeof p !== 'string' || !p || p.includes('\0')) return null
  const norm = p.replaceAll('\\', '/')
  if (norm.startsWith('/') || /^[a-zA-Z]:/.test(norm)) return null
  const parts = norm.split('/').filter((s) => s !== '' && s !== '.')
  if (!parts.length || parts.includes('..')) return null
  return parts.join('/')
}

export function loaderFromDependencies(deps: Record<string, string>): { loader: LoaderType; version: string | null } {
  const mc = deps.minecraft
  if (deps['fabric-loader']) return { loader: 'fabric', version: deps['fabric-loader'] }
  if (deps['quilt-loader']) return { loader: 'quilt', version: deps['quilt-loader'] }
  if (deps.neoforge) return { loader: 'neoforge', version: deps.neoforge }
  if (deps.forge) return { loader: 'forge', version: deps.forge.startsWith(`${mc}-`) ? deps.forge : `${mc}-${deps.forge}` }
  return { loader: 'vanilla', version: null }
}

export function parseMrpackIndex(json: unknown): MrpackIndex {
  const j = json as Record<string, any> | null
  if (!j || typeof j !== 'object') throw new ContentError('This isn’t a valid .mrpack file (missing index).')
  if (j.formatVersion !== 1) throw new ContentError(`Unsupported .mrpack format version: ${String(j.formatVersion)}`)
  if (j.game !== 'minecraft') throw new ContentError('This modpack isn’t for Minecraft.')
  if (!j.dependencies || typeof j.dependencies.minecraft !== 'string') throw new ContentError('The modpack doesn’t specify a Minecraft version.')
  if (!Array.isArray(j.files)) throw new ContentError('The modpack has no file list.')
  const files: MrpackFile[] = j.files.map((f: any) => {
    const p = safeRelPath(f?.path)
    if (!p) throw new ContentError(`The modpack contains an unsafe file path: ${String(f?.path)}`)
    if (!Array.isArray(f.downloads) || !f.downloads.length) throw new ContentError(`No download URL for ${p}`)
    return { path: p, hashes: { sha1: f.hashes?.sha1, sha512: f.hashes?.sha512 }, downloads: f.downloads.filter((u: unknown) => typeof u === 'string'), fileSize: Number(f.fileSize) || 0, env: f.env }
  })
  return { formatVersion: 1, game: 'minecraft', versionId: String(j.versionId ?? ''), name: String(j.name ?? 'Imported modpack').slice(0, 48) || 'Imported modpack', summary: typeof j.summary === 'string' ? j.summary : '', files, dependencies: j.dependencies }
}

export class ModpackService {
  constructor(
    private readonly http: HttpFetch,
    private readonly client: ModrinthClient,
    private readonly instances: InstanceService,
    private readonly downloads: DownloadRegistry,
    private readonly content: ContentService,
    private readonly tmpDir: string
  ) {}

  async importBuffer(buf: Uint8Array, nameOverride?: string): Promise<Instance> {
    let indexRaw: Record<string, Uint8Array>
    try {
      indexRaw = unzipSync(buf, { filter: (f) => f.name === 'modrinth.index.json' && f.originalSize <= MAX_INDEX_BYTES })
    } catch {
      throw new ContentError('That file isn’t a valid .mrpack archive.')
    }
    if (!indexRaw['modrinth.index.json']) throw new ContentError('This isn’t a valid .mrpack file (missing modrinth.index.json).')
    const index = parseMrpackIndex(JSON.parse(strFromU8(indexRaw['modrinth.index.json'])))

    let budget = MAX_OVERRIDE_BYTES
    const overrides = unzipSync(buf, {
      filter: (f) => {
        if (!(f.name.startsWith('overrides/') || f.name.startsWith('client-overrides/')) || f.name.endsWith('/')) return false
        budget -= f.originalSize
        if (budget < 0) throw new ContentError('The modpack’s bundled files are unreasonably large.')
        return true
      }
    })

    const { loader, version } = loaderFromDependencies(index.dependencies)
    if (loader !== 'vanilla' && !version) throw new ContentError('The modpack doesn’t specify a loader version.')
    const inst = this.instances.create({ name: nameOverride ?? index.name, mcVersion: index.dependencies.minecraft, loader, loaderVersion: version, notes: index.summary ?? '', origin: 'modpack' })
    const root = this.instances.dir(inst.id)
    const total = index.files.reduce((n, f) => n + f.fileSize, 0)
    const task = this.downloads.create({ title: index.name, subtitle: `Modpack · ${index.files.length} files`, kind: 'modpack' })
    let done = 0
    this.downloads.progress(task, 0, total, 0)
    const t0 = Date.now()
    try {
      const queue = index.files.filter((f) => f.env?.client !== 'unsupported')
      const worker = async () => {
        for (let f = queue.shift(); f; f = queue.shift()) {
          const dest = path.join(root, f.path)
          if (!isInside(root, dest)) throw new ContentError(`Unsafe path in modpack: ${f.path}`)
          let lastErr: unknown = new DownloadError(`No allowed download source for ${f.path}`)
          let ok = false
          for (const url of f.downloads.filter((u) => isAllowedUrl(u))) {
            let got = 0
            try {
              await downloadVerified(this.http, { url, dest, sha1: f.hashes.sha1, sha512: f.hashes.sha512, onBytes: (n) => { got += n; done += n; this.downloads.progress(task, done, total, done / Math.max(0.25, (Date.now() - t0) / 1000)) } })
              ok = true
              break
            } catch (e) {
              done -= got
              lastErr = e
            }
          }
          if (!ok) throw lastErr
        }
      }
      await Promise.all(Array.from({ length: 4 }, worker))

      for (const prefix of ['overrides/', 'client-overrides/']) {
        for (const [name, data] of Object.entries(overrides)) {
          if (!name.startsWith(prefix)) continue
          const rel = safeRelPath(name.slice(prefix.length))
          const dest = rel ? path.join(root, rel) : null
          if (!rel || !dest || !isInside(root, dest)) throw new ContentError(`Unsafe path in modpack: ${name}`)
          fs.mkdirSync(path.dirname(dest), { recursive: true })
          fs.writeFileSync(dest, data)
        }
      }
      this.downloads.complete(task)
      return inst
    } catch (err) {
      this.downloads.fail(task, err instanceof Error ? err.message : 'Install failed')
      this.instances.abort(inst.id) // never leave a half-installed modpack behind
      throw err
    }
  }

  async importFile(file: string): Promise<Instance> {
    const st = fs.statSync(file)
    if (st.size > 2 * 1024 ** 3) throw new ContentError('That file is too large to import.')
    return this.importBuffer(new Uint8Array(fs.readFileSync(file)))
  }

  /** Downloads a modpack version from Modrinth (verified) and installs it as a new instance. */
  async installFromModrinth(projectId: string, versionId: string | null): Promise<Instance> {
    const project = await this.client.project(projectId)
    if (project.projectType !== 'modpack') throw new ContentError('That project isn’t a modpack.')
    const version = versionId ? await this.client.version(versionId) : (await this.client.versions(project.id, { mcVersion: null, loaders: null })).find((v) => v.channel === 'release') ?? (await this.client.versions(project.id, { mcVersion: null, loaders: null }))[0]
    const file = version ? (version.files.find((f) => f.filename.endsWith('.mrpack')) ?? primaryFile(version)) : null
    if (!version || !file) throw new ContentError('This modpack has no downloadable version.')
    fs.mkdirSync(this.tmpDir, { recursive: true })
    const tmp = path.join(this.tmpDir, `${version.id}.mrpack`)
    const task = this.downloads.create({ title: project.title, subtitle: `Modpack ${version.versionNumber}`, kind: 'modpack' })
    let got = 0
    try {
      this.downloads.progress(task, 0, file.size, 0)
      await downloadVerified(this.http, { url: file.url, dest: tmp, sha1: file.sha1, sha512: file.sha512, onBytes: (n) => { got += n; this.downloads.progress(task, got, file.size, 0) } })
      this.downloads.complete(task)
      return await this.importBuffer(new Uint8Array(fs.readFileSync(tmp)), project.title.slice(0, 48))
    } catch (e) {
      this.downloads.fail(task, e instanceof Error ? e.message : 'Download failed')
      throw e
    } finally {
      fs.rmSync(tmp, { force: true })
    }
  }

  /** Builds a standard .mrpack. Files known to Modrinth are referenced by URL+hash; everything else is bundled. */
  async export(instanceId: string): Promise<Uint8Array> {
    const inst = this.instances.get(instanceId)
    const root = this.instances.dir(instanceId)
    for (const k of ['mod', 'resourcepack', 'shader'] as ContentKind[]) await this.content.list(instanceId, k) // refresh hashes + metadata
    const meta = this.content.exportMeta(instanceId)

    const files: MrpackFile[] = []
    const archive: Record<string, Uint8Array> = {}
    const bundle = (rel: string) => { archive[`overrides/${rel}`] = new Uint8Array(fs.readFileSync(path.join(root, rel))) }

    for (const kind of Object.keys(KIND_DIR) as ContentKind[]) {
      const dir = path.join(root, KIND_DIR[kind])
      if (!fs.existsSync(dir)) continue
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!e.isFile()) continue
        const rel = `${KIND_DIR[kind]}/${e.name}`
        const m = meta[`${kind}/${e.name.replace(/\.disabled$/, '')}`]
        if (m?.url && m.sha1 && m.sha512 && isAllowedUrl(m.url)) files.push({ path: rel, hashes: { sha1: m.sha1, sha512: m.sha512 }, downloads: [m.url], fileSize: m.size, env: { client: 'required', server: 'unsupported' } })
        else bundle(rel)
      }
    }
    for (const folder of ['config', 'defaultconfigs', 'kubejs', 'scripts']) {
      const walk = (rel: string) => {
        for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
          const r = `${rel}/${e.name}`
          if (e.isDirectory()) walk(r)
          else if (e.isFile()) bundle(r)
        }
      }
      if (fs.existsSync(path.join(root, folder))) walk(folder)
    }

    const deps: Record<string, string> = { minecraft: inst.mcVersion }
    if (inst.loader === 'fabric') deps['fabric-loader'] = inst.loaderVersion!
    else if (inst.loader === 'quilt') deps['quilt-loader'] = inst.loaderVersion!
    else if (inst.loader === 'neoforge') deps.neoforge = inst.loaderVersion!
    else if (inst.loader === 'forge') deps.forge = inst.loaderVersion!.replace(`${inst.mcVersion}-`, '')

    const index: MrpackIndex = { formatVersion: 1, game: 'minecraft', versionId: '1.0.0', name: inst.name, summary: inst.notes || undefined, files, dependencies: deps }
    archive['modrinth.index.json'] = strToU8(JSON.stringify(index, null, 2))
    return zipSync(archive, { level: 6 })
  }
}
