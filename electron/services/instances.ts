import fs from 'node:fs'
import path from 'node:path'
import type { Instance, InstanceUpdate, NewInstance } from '../../shared/types'
import { LOADERS } from '../../shared/types'
import { JsonStore } from '../core/json-store'
import { RESERVED_NAMES, isInside } from '../core/paths'

interface Registry {
  version: 1
  instances: Instance[]
}

/** Same slug rule eml-lib enforces for profile slugs – the id doubles as the folder name. */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  return slug || 'instance'
}

export class InstanceError extends Error {}

export class InstanceService {
  constructor(
    private readonly getRoot: () => string,
    /** Moves a folder to the OS trash; defaults to permanent removal. */
    private readonly trash: (dir: string) => Promise<void> = async (d) => fs.rmSync(d, { recursive: true, force: true })
  ) {}

  private store(): JsonStore<Registry> {
    return new JsonStore<Registry>(path.join(this.getRoot(), 'mintis-instances.json'), () => ({ version: 1, instances: [] }))
  }

  private load(): Instance[] {
    return this.store().read().instances ?? []
  }

  private save(instances: Instance[]): void {
    this.store().write({ version: 1, instances })
  }

  dir(id: string): string {
    const dir = path.join(this.getRoot(), id)
    if (!isInside(this.getRoot(), dir) || !this.load().some((i) => i.id === id)) throw new InstanceError(`Unknown instance "${id}"`)
    return dir
  }

  list(): Instance[] {
    return this.load().sort((a, b) => (b.lastPlayedAt ?? b.createdAt) - (a.lastPlayedAt ?? a.createdAt))
  }

  get(id: string): Instance {
    const found = this.load().find((i) => i.id === id)
    if (!found) throw new InstanceError(`Unknown instance "${id}"`)
    return found
  }

  /** Picks an id that exists neither in the registry nor on disk, so existing data is never reused or overwritten. */
  private uniqueId(base: string, taken: Set<string>): string {
    let id = RESERVED_NAMES.has(base) ? `${base}-1` : base
    for (let n = 2; taken.has(id) || fs.existsSync(path.join(this.getRoot(), id)); n++) id = `${base}-${n}`
    return id
  }

  create(data: NewInstance): Instance {
    const name = data.name.trim()
    if (!name) throw new InstanceError('Instance name is required')
    if (name.length > 48) throw new InstanceError('Instance name is too long')
    if (!data.mcVersion) throw new InstanceError('Choose a Minecraft version')
    if (!LOADERS.includes(data.loader)) throw new InstanceError('Unknown mod loader')
    if (data.loader !== 'vanilla' && !data.loaderVersion) throw new InstanceError('Choose a loader version')

    const all = this.load()
    const id = this.uniqueId(slugify(name), new Set(all.map((i) => i.id)))
    const instance: Instance = {
      id,
      name,
      mcVersion: data.mcVersion,
      loader: data.loader,
      loaderVersion: data.loader === 'vanilla' ? null : data.loaderVersion,
      createdAt: Date.now(),
      lastPlayedAt: null,
      playTimeMs: 0,
      java: { mode: 'auto', path: null },
      memory: null,
      jvmArgs: '',
      gameArgs: '',
      resolution: null,
      notes: data.notes ?? '',
      ...(data.origin ? { origin: data.origin } : {})
    }
    fs.mkdirSync(path.join(this.getRoot(), id, 'mods'), { recursive: true })
    this.save([...all, instance])
    return instance
  }

  update(id: string, patch: InstanceUpdate): Instance {
    const all = this.load()
    const idx = all.findIndex((i) => i.id === id)
    if (idx < 0) throw new InstanceError(`Unknown instance "${id}"`)
    const next: Instance = { ...all[idx], ...patch, id, createdAt: all[idx].createdAt }
    if (!next.name.trim()) throw new InstanceError('Instance name is required')
    if (next.memory && (next.memory.min < 256 || next.memory.max < next.memory.min)) throw new InstanceError('Invalid memory range')
    if (next.loader !== 'vanilla' && !next.loaderVersion) throw new InstanceError('Choose a loader version')
    next.name = next.name.trim()
    all[idx] = next
    this.save(all)
    return next
  }

  duplicate(id: string): Instance {
    const source = this.get(id)
    const all = this.load()
    const name = `${source.name} copy`
    const newId = this.uniqueId(slugify(name), new Set(all.map((i) => i.id)))
    const from = this.dir(id)
    const to = path.join(this.getRoot(), newId)
    fs.cpSync(from, to, { recursive: true, filter: (src) => !['logs', 'crash-reports'].includes(path.basename(src)) })
    const copy: Instance = { ...source, id: newId, name, createdAt: Date.now(), lastPlayedAt: null, playTimeMs: 0 }
    this.save([...all, copy])
    return copy
  }

  async delete(id: string): Promise<void> {
    const dir = this.dir(id) // validates registry membership + path containment
    await this.trash(dir)
    this.save(this.load().filter((i) => i.id !== id))
  }

  /** Permanently removes an instance created moments ago by a failed import. Never used for user-initiated deletes. */
  abort(id: string): void {
    const dir = path.join(this.getRoot(), id)
    if (isInside(this.getRoot(), dir)) fs.rmSync(dir, { recursive: true, force: true })
    this.save(this.load().filter((i) => i.id !== id))
  }

  recordPlay(id: string, sessionMs: number): void {
    const all = this.load()
    const inst = all.find((i) => i.id === id)
    if (!inst) return
    inst.lastPlayedAt = Date.now()
    inst.playTimeMs += Math.max(0, sessionMs)
    this.save(all)
  }

  markLaunched(id: string): void {
    const all = this.load()
    const inst = all.find((i) => i.id === id)
    if (!inst) return
    inst.lastPlayedAt = Date.now()
    this.save(all)
  }

}
