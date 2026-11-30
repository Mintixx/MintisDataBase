import { describe, expect, it } from 'vitest'
import path from 'node:path'
import { VersionService, neoForgePrefix, parseFabricLike, parseForge, parseMinecraftVersions, parseNeoForge, parsePatchNotes } from '../electron/services/versions'
import { parseJavaVersion } from '../electron/services/java'
import { tmpDir } from './helpers'

describe('version parsers', () => {
  it('parses the Mojang manifest and drops malformed rows', () => {
    const v = parseMinecraftVersions({ versions: [{ id: '1.21.4', type: 'release', releaseTime: 't' }, { nope: 1 }, null] })
    expect(v).toEqual([{ id: '1.21.4', type: 'release', releaseTime: 't' }])
    expect(parseMinecraftVersions(null)).toEqual([])
  })

  it('parses fabric/quilt loader lists', () => {
    expect(parseFabricLike([{ loader: { version: '0.16.9', stable: true } }, { loader: { version: '0.17.0-beta', stable: false } }, {}])).toEqual([
      { version: '0.16.9', stable: true },
      { version: '0.17.0-beta', stable: false }
    ])
  })

  it('maps forge promotions to maven coordinates', () => {
    const promos = { promos: { '1.20.1-recommended': '47.3.0', '1.20.1-latest': '47.3.12', '1.21.1-latest': '52.0.1' } }
    expect(parseForge(promos, '1.20.1')).toEqual([
      { version: '1.20.1-47.3.0', stable: true },
      { version: '1.20.1-47.3.12', stable: false }
    ])
    expect(parseForge(promos, '1.21.1')).toEqual([{ version: '1.21.1-52.0.1', stable: false }])
    expect(parseForge(promos, '1.8')).toEqual([])
  })

  it('maps neoforge numbering and sorts newest first', () => {
    expect(neoForgePrefix('1.21.4')).toBe('21.4.')
    expect(neoForgePrefix('1.21')).toBe('21.0.')
    expect(neoForgePrefix('24w01a')).toBeNull()
    const json = { versions: ['21.4.9', '21.4.10', '21.4.11-beta', '21.1.5', '20.4.1'] }
    expect(parseNeoForge(json, '1.21.4').map((v) => v.version)).toEqual(['21.4.11-beta', '21.4.10', '21.4.9'])
    expect(parseNeoForge(json, '1.21.4')[0].stable).toBe(false)
  })

  it('parses patch notes defensively and resolves relative images', () => {
    const notes = parsePatchNotes({
      entries: [
        { id: 'a', title: 'Old', type: 'release', version: '1.0', date: '2020-01-01', image: { url: '/v2/x.jpg' }, shortText: '<p>Hello&nbsp;<b>world</b></p>' },
        { title: 'New', type: 'snapshot', date: '2025-05-05' },
        { bogus: true }
      ]
    })
    expect(notes.map((n) => n.title)).toEqual(['New', 'Old'])
    expect(notes[1].imageUrl).toBe('https://launchercontent.mojang.com/v2/x.jpg')
    expect(notes[1].summary).toBe('Hello world')
    expect(notes[0].type).toBe('snapshot')
  })
})

describe('VersionService', () => {
  it('falls back to the last good cache when offline', async () => {
    const dir = path.join(tmpDir(), 'cache')
    const good = new VersionService(async () => ({ versions: [{ id: '1.21.4', type: 'release', releaseTime: 't' }] }), dir)
    expect((await good.minecraft())[0].id).toBe('1.21.4')
    const offline = new VersionService(async () => { throw new Error('offline') }, dir)
    expect((await offline.minecraft())[0].id).toBe('1.21.4')
  })

  it('throws when offline with no cache', async () => {
    const svc = new VersionService(async () => { throw new Error('offline') }, path.join(tmpDir(), 'c'))
    await expect(svc.minecraft()).rejects.toThrow('offline')
  })

  it('returns no loader versions for vanilla', async () => {
    const svc = new VersionService(async () => ({}), tmpDir())
    expect(await svc.loader('vanilla', '1.21.4')).toEqual([])
  })
})

describe('java version parsing', () => {
  it('handles legacy and modern formats', () => {
    expect(parseJavaVersion('openjdk version "21.0.2" 2024-01-16\nOpenJDK 64-Bit Server VM')).toMatchObject({ major: 21, arch: '64-bit' })
    expect(parseJavaVersion('java version "1.8.0_392"\nJava HotSpot(TM) 64-Bit Server VM')).toMatchObject({ major: 8 })
    expect(parseJavaVersion('command not found')).toBeNull()
  })
})
