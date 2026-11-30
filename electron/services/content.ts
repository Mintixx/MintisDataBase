import fs from 'node:fs'
import path from 'node:path'
import type { ContentKind, ContentUpdate, InstallResult, InstalledContent, Instance, ProjectType, ProjectVersion } from '../../shared/types'
import { JsonStore } from '../core/json-store'
import { isInside } from '../core/paths'
import type { DownloadRegistry } from './downloads'
import { downloadVerified, sha1File } from './http-download'
import type { InstanceService } from './instances'
import { readModInfo } from './mod-info'
import { loaderFilter, pickBestVersion, primaryFile, type HttpFetch, type ModrinthClient } from './modrinth'

export const KIND_DIR: Record<ContentKind, string> = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks' }
const EXT: Record<ContentKind, string> = { mod: '.jar', resourcepack: '.zip', shader: '.zip' }
const DISABLED = '.disabled'

export interface Meta {
  projectId?: string
  versionId?: string
  name?: string
  versionNumber?: string
  description?: string
  iconUrl?: string | null
  sha1: string
  size: number
  mtime: number
  url?: string
  sha512?: string
  gameVersions?: string[]
  loaders?: string[]
  /** a hash lookup has already been attempted successfully */
  checked?: boolean
}
type MetaFile = { version: 1; items: Record<string, Meta> }

export class ContentError extends Error {}

export function kindOf(type: ProjectType): ContentKind | null {
  return type === 'mod' || type === 'resourcepack' || type === 'shader' ? type : null
}

/** Rejects names that could escape the target folder. */
export function safeFileName(name: string): string {
  const base = path.basename(name.replaceAll('\\', '/'))
  if (!base || base === '.' || base === '..' || base !== name.replaceAll('\\', '/') || base.includes('\0')) throw new ContentError(`Unsafe file name: ${name}`)
  return base
}

export function isCompatible(meta: Meta, inst: Instance, kind: ContentKind): boolean | null {
  if (!meta.gameVersions) return null
  if (!meta.gameVersions.includes(inst.mcVersion)) return false
  if (kind !== 'mod' || !meta.loaders || inst.loader === 'vanilla') return true
  return meta.loaders.includes(inst.loader) || (inst.loader === 'quilt' && meta.loaders.includes('fabric'))
}

export class ContentService {
  constructor(
    private readonly client: ModrinthClient,
    private readonly http: HttpFetch,
    private readonly instances: InstanceService,
    private readonly downloads: DownloadRegistry
  ) {}

  private dir(inst: Instance, kind: ContentKind): string {
    return path.join(this.instances.dir(inst.id), KIND_DIR[kind])
  }

  private metaStore(inst: Instance): JsonStore<MetaFile> {
    return new JsonStore<MetaFile>(path.join(this.instances.dir(inst.id), 'mintis-content.json'), () => ({ version: 1, items: {} }))
  }

  private key(kind: ContentKind, base: string): string {
    return `${kind}/${base}`
  }

  // ---------- listing ----------

  async list(instanceId: string, kind: ContentKind): Promise<InstalledContent[]> {
    const inst = this.instances.get(instanceId)
    const dir = this.dir(inst, kind)
    fs.mkdirSync(dir, { recursive: true })
    const store = this.metaStore(inst)
    const data = store.read()
    const files = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && (e.name.endsWith(EXT[kind]) || e.name.endsWith(EXT[kind] + DISABLED)))

    const present = new Set<string>()
    for (const f of files) {
      const base = f.name.endsWith(DISABLED) ? f.name.slice(0, -DISABLED.length) : f.name
      const k = this.key(kind, base)
      present.add(k)
      const st = fs.statSync(path.join(dir, f.name))
      const m = data.items[k]
      if (!m || m.size !== st.size || m.mtime !== st.mtimeMs) {
        // new or changed file: forget everything we knew about it
        data.items[k] = { sha1: await sha1File(path.join(dir, f.name)), size: st.size, mtime: st.mtimeMs }
      }
    }
    for (const k of Object.keys(data.items)) if (k.startsWith(`${kind}/`) && !present.has(k)) delete data.items[k]

    // identify unknown files through Modrinth (best effort – works offline too)
    const unknown = Object.entries(data.items).filter(([k, m]) => k.startsWith(`${kind}/`) && !m.checked && !m.projectId)
    if (unknown.length) {
      try {
        const found = await this.client.versionsByHashes(unknown.map(([, m]) => m.sha1))
        for (const [, m] of unknown) {
          const v = found.get(m.sha1)
          if (v) Object.assign(m, this.metaFromVersion(v, m.sha1))
          m.checked = true
        }
      } catch {
        /* offline: leave unchecked, retry next time */
      }
    }
    const ids = [...new Set(Object.values(data.items).filter((m) => m.projectId && !m.name).map((m) => m.projectId!))]
    if (ids.length) {
      try {
        const projects = await this.client.projects(ids)
        for (const m of Object.values(data.items)) {
          const p = m.projectId ? projects.get(m.projectId) : undefined
          if (p && !m.name) Object.assign(m, { name: p.title, description: p.description, iconUrl: p.iconUrl })
        }
      } catch {
        /* titles will be filled in next time */
      }
    }
    store.write(data)

    return files
      .map((f): InstalledContent => {
        const enabled = !f.name.endsWith(DISABLED)
        const base = enabled ? f.name : f.name.slice(0, -DISABLED.length)
        const m = data.items[this.key(kind, base)]
        const local = !m.projectId && kind === 'mod' ? readModInfo(path.join(dir, f.name)) : null
        return {
          kind, filename: f.name, enabled, size: m.size,
          name: m.name || local?.name || base.replace(/\.(jar|zip)$/, ''),
          version: m.versionNumber || local?.version || '',
          description: m.description || local?.description || '',
          iconUrl: m.iconUrl ?? null,
          source: m.projectId ? 'modrinth' : 'local',
          projectId: m.projectId ?? null, versionId: m.versionId ?? null,
          compatible: isCompatible(m, inst, kind)
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  private metaFromVersion(v: ProjectVersion, sha1: string): Partial<Meta> {
    const file = v.files.find((f) => f.sha1 === sha1) ?? primaryFile(v)
    return { projectId: v.projectId, versionId: v.id, versionNumber: v.versionNumber, gameVersions: v.gameVersions, loaders: v.loaders, url: file?.url, sha512: file?.sha512 ?? undefined }
  }

  // ---------- toggle / remove ----------

  toggle(instanceId: string, kind: ContentKind, filenames: string[], enabled: boolean): void {
    const inst = this.instances.get(instanceId)
    const dir = this.dir(inst, kind)
    for (const raw of filenames) {
      const name = safeFileName(raw)
      const base = name.endsWith(DISABLED) ? name.slice(0, -DISABLED.length) : name
      const from = path.join(dir, name)
      const to = path.join(dir, enabled ? base : base + DISABLED)
      if (from !== to && fs.existsSync(from)) fs.renameSync(from, to)
    }
  }

  remove(instanceId: string, kind: ContentKind, filenames: string[]): void {
    const inst = this.instances.get(instanceId)
    const dir = this.dir(inst, kind)
    const store = this.metaStore(inst)
    const data = store.read()
    for (const raw of filenames) {
      const name = safeFileName(raw)
      fs.rmSync(path.join(dir, name), { force: true })
      delete data.items[this.key(kind, name.endsWith(DISABLED) ? name.slice(0, -DISABLED.length) : name)]
    }
    store.write(data)
  }

  // ---------- install ----------

  private async resolve(inst: Instance, type: ProjectType, projectId: string, versionId: string | null, plan: Map<string, ProjectVersion>, installed: Set<string>, depth = 0): Promise<void> {
    if (plan.has(projectId) || depth > 8) return
    let version: ProjectVersion | null
    if (versionId) version = await this.client.version(versionId)
    else {
      const loaders = loaderFilter(inst.loader, type)
      version = pickBestVersion(await this.client.versions(projectId, { mcVersion: inst.mcVersion, loaders }))
    }
    if (!version) throw new ContentError(`No version is compatible with Minecraft ${inst.mcVersion}${type === 'mod' && inst.loader !== 'vanilla' ? ` on ${inst.loader}` : ''}.`)
    plan.set(projectId, version)
    if (type !== 'mod') return
    for (const dep of version.dependencies) {
      if (!dep.projectId || dep.type !== 'required' || installed.has(dep.projectId)) continue
      await this.resolve(inst, 'mod', dep.projectId, dep.versionId, plan, installed, depth + 1)
    }
  }

  async install(instanceId: string, projectId: string, versionId: string | null): Promise<InstallResult> {
    const inst = this.instances.get(instanceId)
    const project = await this.client.project(projectId)
    const kind = kindOf(project.projectType)
    if (!kind) throw new ContentError('Modpacks are installed as new instances, not into an existing one.')
    if (kind === 'mod' && inst.loader === 'vanilla') throw new ContentError('Vanilla instances can’t load mods. Create a Fabric, Quilt, Forge or NeoForge instance first.')

    const installedMods = new Set((await this.list(instanceId, 'mod')).map((m) => m.projectId).filter((x): x is string => !!x))
    const already = kind === 'mod' ? installedMods : new Set((await this.list(instanceId, kind)).map((m) => m.projectId).filter((x): x is string => !!x))
    if (already.has(project.id)) return { installed: [], warnings: [`${project.title} is already installed.`] }

    const plan = new Map<string, ProjectVersion>()
    await this.resolve(inst, project.projectType, project.id, versionId, plan, installedMods)

    // incompatibilities declared by the new versions against what is installed (or being installed)
    const present = new Set([...installedMods, ...plan.keys()])
    for (const v of plan.values()) {
      const clash = v.dependencies.find((d) => d.type === 'incompatible' && d.projectId && present.has(d.projectId))
      if (clash) throw new ContentError(`${v.name || v.versionNumber} is incompatible with a mod that is already installed. Remove the conflicting mod first.`)
    }

    const titles = new Map<string, string>([[project.id, project.title]])
    const depIds = [...plan.keys()].filter((id) => id !== project.id)
    if (depIds.length) {
      try {
        for (const [id, p] of await this.client.projects(depIds)) titles.set(id, p.title)
      } catch {
        /* titles are cosmetic */
      }
    }

    const dir = this.dir(inst, kind)
    fs.mkdirSync(dir, { recursive: true })
    const written: string[] = []
    const store = this.metaStore(inst)
    const warnings: string[] = []
    try {
      for (const [id, v] of [...plan.entries()].reverse()) {
        const file = primaryFile(v)
        if (!file) throw new ContentError(`${titles.get(id) ?? v.name} has no downloadable file.`)
        const name = safeFileName(file.filename)
        const dest = path.join(dir, name)
        if (!isInside(dir, dest)) throw new ContentError('Unsafe file path')
        const task = this.downloads.create({ title: titles.get(id) ?? v.name, subtitle: `${inst.name} · ${v.versionNumber}`, kind: kind === 'mod' ? 'mod' : 'resource' })
        let done = 0
        this.downloads.progress(task, 0, file.size, 0)
        const started = Date.now()
        try {
          await downloadVerified(this.http, { url: file.url, dest, sha1: file.sha1, sha512: file.sha512, onBytes: (n) => { done += n; this.downloads.progress(task, done, file.size, done / Math.max(0.25, (Date.now() - started) / 1000)) } })
          this.downloads.complete(task)
        } catch (e) {
          this.downloads.fail(task, e instanceof Error ? e.message : 'Download failed')
          throw e
        }
        written.push(name)
        const st = fs.statSync(dest)
        const data = store.read()
        data.items[this.key(kind, name)] = { sha1: file.sha1 ?? (await sha1File(dest)), size: st.size, mtime: st.mtimeMs, projectId: id, versionId: v.id, name: titles.get(id) ?? v.name, versionNumber: v.versionNumber, gameVersions: v.gameVersions, loaders: v.loaders, url: file.url, sha512: file.sha512 ?? undefined, checked: true }
        store.write(data)
        if (id !== project.id) warnings.push(`Also installed required dependency ${titles.get(id) ?? v.name}.`)
      }
    } catch (err) {
      // roll back this transaction so a failed install never leaves half a set of mods behind
      this.remove(instanceId, kind, written)
      throw err
    }
    return { installed: written, warnings }
  }

  // ---------- updates ----------

  async updates(instanceId: string): Promise<ContentUpdate[]> {
    const inst = this.instances.get(instanceId)
    const out: ContentUpdate[] = []
    for (const kind of ['mod', 'resourcepack', 'shader'] as const) {
      const items = (await this.list(instanceId, kind)).filter((i) => i.projectId)
      if (!items.length) continue
      const data = this.metaStore(inst).read().items
      const withHash = items.map((i) => ({ i, m: data[this.key(kind, i.filename.replace(/\.disabled$/, ''))] })).filter((x) => x.m)
      const loaders = kind === 'mod' ? (loaderFilter(inst.loader, 'mod') ?? []) : [...new Set(withHash.flatMap((x) => x.m.loaders ?? []))]
      if (!loaders.length && kind === 'mod' && inst.loader !== 'vanilla') continue
      const latest = await this.client.latestForHashes(withHash.map((x) => x.m.sha1), loaders, [inst.mcVersion])
      for (const { i, m } of withHash) {
        const v = latest.get(m.sha1)
        if (v && v.id !== m.versionId) out.push({ filename: i.filename, name: i.name, projectId: v.projectId, currentVersion: i.version, newVersionId: v.id, newVersionNumber: v.versionNumber })
      }
    }
    return out
  }

  async update(instanceId: string, filenames: string[]): Promise<InstallResult> {
    const inst = this.instances.get(instanceId)
    const pending = (await this.updates(instanceId)).filter((u) => filenames.includes(u.filename))
    const installed: string[] = []
    for (const u of pending) {
      const kind: ContentKind = u.filename.endsWith('.jar') || u.filename.endsWith('.jar.disabled') ? 'mod' : (this.metaStore(inst).read().items[this.key('resourcepack', u.filename.replace(/\.disabled$/, ''))] ? 'resourcepack' : 'shader')
      const wasDisabled = u.filename.endsWith(DISABLED)
      const v = await this.client.version(u.newVersionId)
      const file = primaryFile(v)
      if (!file) continue
      const name = safeFileName(file.filename)
      const dir = this.dir(inst, kind)
      const dest = path.join(dir, name)
      const task = this.downloads.create({ title: u.name, subtitle: `${inst.name} · ${u.currentVersion || '?'} → ${v.versionNumber}`, kind: kind === 'mod' ? 'mod' : 'resource' })
      let done = 0
      try {
        await downloadVerified(this.http, { url: file.url, dest, sha1: file.sha1, sha512: file.sha512, onBytes: (n) => { done += n; this.downloads.progress(task, done, file.size, 0) } })
        this.downloads.complete(task)
      } catch (e) {
        this.downloads.fail(task, e instanceof Error ? e.message : 'Download failed')
        throw e
      }
      this.remove(instanceId, kind, [u.filename]) // only after the new file is safely in place
      if (wasDisabled) this.toggle(instanceId, kind, [name], false)
      const st = fs.statSync(wasDisabled ? dest + DISABLED : dest)
      const store = this.metaStore(inst)
      const data = store.read()
      data.items[this.key(kind, name)] = { sha1: file.sha1 ?? '', size: st.size, mtime: st.mtimeMs, projectId: v.projectId, versionId: v.id, name: u.name, versionNumber: v.versionNumber, gameVersions: v.gameVersions, loaders: v.loaders, url: file.url, sha512: file.sha512 ?? undefined, checked: true }
      store.write(data)
      installed.push(name)
    }
    return { installed, warnings: [] }
  }

  /** Raw metadata for export. */
  exportMeta(instanceId: string): Record<string, Meta> {
    return this.metaStore(this.instances.get(instanceId)).read().items
  }
}
