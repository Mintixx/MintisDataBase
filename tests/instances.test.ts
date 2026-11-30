import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { InstanceError, InstanceService, slugify } from '../electron/services/instances'
import { tmpDir } from './helpers'

const base = { name: 'My Pack', mcVersion: '1.21.4', loader: 'fabric' as const, loaderVersion: '0.16.9' }

describe('slugify', () => {
  it('produces eml-compatible slugs', () => {
    expect(slugify('My Cool Pack!')).toBe('my-cool-pack')
    expect(slugify('   ')).toBe('instance')
    expect(slugify('../../etc')).toBe('etc')
  })
})

describe('InstanceService', () => {
  it('creates an isolated folder with a mods directory', () => {
    const root = tmpDir()
    const svc = new InstanceService(() => root)
    const i = svc.create(base)
    expect(i.id).toBe('my-pack')
    expect(fs.existsSync(path.join(root, 'my-pack', 'mods'))).toBe(true)
  })

  it('never reuses an id or an existing folder', () => {
    const root = tmpDir()
    fs.mkdirSync(path.join(root, 'my-pack'))
    fs.writeFileSync(path.join(root, 'my-pack', 'precious.txt'), 'keep')
    const svc = new InstanceService(() => root)
    const a = svc.create(base)
    const b = svc.create(base)
    expect(a.id).toBe('my-pack-2')
    expect(b.id).toBe('my-pack-3')
    expect(fs.readFileSync(path.join(root, 'my-pack', 'precious.txt'), 'utf8')).toBe('keep')
  })

  it('does not allow reserved shared folders as ids', () => {
    const root = tmpDir()
    const svc = new InstanceService(() => root)
    expect(svc.create({ ...base, name: 'Libraries' }).id).not.toBe('libraries')
    expect(svc.create({ ...base, name: 'assets' }).id).not.toBe('assets')
  })

  it('validates input', () => {
    const root = tmpDir()
    const svc = new InstanceService(() => root)
    expect(() => svc.create({ ...base, name: ' ' })).toThrow(InstanceError)
    expect(() => svc.create({ ...base, loaderVersion: null })).toThrow(/loader version/)
    expect(svc.create({ ...base, loader: 'vanilla', loaderVersion: 'x' }).loaderVersion).toBeNull()
  })

  it('duplicates data without sharing ids and skips logs', () => {
    const root = tmpDir()
    const svc = new InstanceService(() => root)
    const a = svc.create(base)
    fs.writeFileSync(path.join(root, a.id, 'mods', 'a.jar'), 'x')
    fs.mkdirSync(path.join(root, a.id, 'logs'))
    fs.writeFileSync(path.join(root, a.id, 'logs', 'latest.log'), 'x')
    const b = svc.duplicate(a.id)
    expect(b.id).not.toBe(a.id)
    expect(fs.existsSync(path.join(root, b.id, 'mods', 'a.jar'))).toBe(true)
    expect(fs.existsSync(path.join(root, b.id, 'logs'))).toBe(false)
  })

  it('deletes only the targeted instance and leaves shared data alone', async () => {
    const root = tmpDir()
    fs.mkdirSync(path.join(root, 'libraries'))
    const svc = new InstanceService(() => root)
    const a = svc.create(base)
    const b = svc.create({ ...base, name: 'Other' })
    await svc.delete(a.id)
    expect(fs.existsSync(path.join(root, a.id))).toBe(false)
    expect(fs.existsSync(path.join(root, b.id))).toBe(true)
    expect(fs.existsSync(path.join(root, 'libraries'))).toBe(true)
    expect(svc.list().map((i) => i.id)).toEqual([b.id])
  })

  it('refuses to delete ids that are not registered (path traversal / shared folders)', async () => {
    const root = tmpDir()
    fs.mkdirSync(path.join(root, 'libraries'))
    const svc = new InstanceService(() => root)
    svc.create(base)
    await expect(svc.delete('libraries')).rejects.toThrow(InstanceError)
    await expect(svc.delete('../')).rejects.toThrow(InstanceError)
    expect(fs.existsSync(path.join(root, 'libraries'))).toBe(true)
  })

  it('validates updates and keeps id/createdAt immutable', () => {
    const root = tmpDir()
    const svc = new InstanceService(() => root)
    const a = svc.create(base)
    const u = svc.update(a.id, { name: 'Renamed', memory: { min: 512, max: 2048 }, id: 'hack' } as never)
    expect(u.id).toBe(a.id)
    expect(u.name).toBe('Renamed')
    expect(() => svc.update(a.id, { memory: { min: 4096, max: 1024 } })).toThrow(/memory/)
  })

  it('records play time', () => {
    const root = tmpDir()
    const svc = new InstanceService(() => root)
    const a = svc.create(base)
    svc.recordPlay(a.id, 5000)
    svc.recordPlay(a.id, 1000)
    expect(svc.get(a.id).playTimeMs).toBe(6000)
    expect(svc.get(a.id).lastPlayedAt).not.toBeNull()
  })
})
