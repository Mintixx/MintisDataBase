import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { clientModInfo, findClientJar, installClientMod, writeLauncherLink } from '../electron/services/client-mod'
import type { Instance } from '../shared/types'
import { tmpDir } from './helpers'

const inst = (over: Partial<Instance> = {}): Instance => ({ id: 'a', name: 'A', mcVersion: '1.21.4', loader: 'fabric', loaderVersion: '0.16.9', createdAt: 1, lastPlayedAt: null, playTimeMs: 0, java: { mode: 'auto', path: null }, memory: null, jvmArgs: '', gameArgs: '', resolution: null, notes: '', ...over })

describe('launcher → mod link', () => {
  it('writes the versioned schema the mod reads', () => {
    const dir = tmpDir()
    writeLauncherLink(dir, inst({ name: 'My Pack' }), '#38BDF8', '2.0.0')
    const j = JSON.parse(fs.readFileSync(path.join(dir, 'config/mintis/launcher.json'), 'utf8'))
    expect(j).toMatchObject({ schema: 1, accent: '#38BDF8', launcherVersion: '2.0.0', instance: { name: 'My Pack', mcVersion: '1.21.4', loader: 'fabric' } })
    expect(fs.readdirSync(path.join(dir, 'config/mintis'))).toEqual(['launcher.json'])
  })
})

describe('Mintis Client install', () => {
  const makeJar = () => { const j = path.join(tmpDir(), 'mintis-client.jar'); fs.writeFileSync(j, 'jar-bytes'); return j }

  it('explains why an instance is not eligible', () => {
    const d = tmpDir(), jar = makeJar()
    expect(clientModInfo(inst({ loader: 'forge' }), d, jar)).toMatchObject({ available: false, reason: expect.stringContaining('Fabric') })
    expect(clientModInfo(inst({ mcVersion: '1.20.1' }), d, jar).reason).toContain('1.21.4')
    expect(clientModInfo(inst(), d, null).reason).toContain('doesn’t include')
    expect(clientModInfo(inst(), d, jar)).toEqual({ installed: false, available: true, reason: null })
  })

  it('installs and reports installed; refuses ineligible instances without touching mods', () => {
    const d = tmpDir(), jar = makeJar()
    installClientMod(inst(), d, jar)
    expect(fs.readFileSync(path.join(d, 'mods/mintis-client.jar'), 'utf8')).toBe('jar-bytes')
    expect(clientModInfo(inst(), d, jar).installed).toBe(true)
    const other = tmpDir()
    expect(() => installClientMod(inst({ loader: 'neoforge' }), other, jar)).toThrow()
    expect(fs.existsSync(path.join(other, 'mods'))).toBe(false)
  })

  it('finds the jar in packaged or dev locations', () => {
    const res = tmpDir(), app = tmpDir()
    expect(findClientJar(res, app)).toBeNull()
    fs.mkdirSync(path.join(app, 'client-dist')); fs.writeFileSync(path.join(app, 'client-dist/mintis-client.jar'), 'x')
    expect(findClientJar(res, app)).toBe(path.join(app, 'client-dist/mintis-client.jar'))
  })
})
