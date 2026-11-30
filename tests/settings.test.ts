import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { JsonStore } from '../electron/core/json-store'
import { DEFAULT_SETTINGS, SettingsService, mergeSettings, sanitizeSettings } from '../electron/services/settings'
import { tmpDir } from './helpers'
import type { AppSettings } from '../shared/types'

const make = () => new SettingsService(new JsonStore(path.join(tmpDir(), 's.json'), () => ({})))

describe('settings', () => {
  it('starts from defaults and persists partial updates', () => {
    const dir = tmpDir()
    const file = path.join(dir, 's.json')
    const a = new SettingsService(new JsonStore(file, () => ({})))
    a.update({ appearance: { accent: '#112233' }, game: { memory: { max: 8192 } } })
    const b = new SettingsService(new JsonStore(file, () => ({})))
    expect(b.get().appearance.accent).toBe('#112233')
    expect(b.get().game.memory).toEqual({ min: 1024, max: 8192 })
    expect(b.get().appearance.reduceMotion).toBe(false)
  })

  it('persists and sanitizes custom Quick Play servers', () => {
    const s = make()
    s.update({ quickPlay: { servers: [{ name: '  My Server  ', host: '  play.example.net:25565  ' }] } })
    expect(s.get().quickPlay.servers).toEqual([{ name: 'My Server', host: 'play.example.net:25565' }])

    s.update({ quickPlay: { servers: [{ name: 'Invalid', host: 'play.example.net:65536' }] } })
    expect(s.get().quickPlay.servers).toEqual([])
  })

  it('ignores unknown keys and wrong types from IPC payloads', () => {
    const s = make()
    s.update({ bogus: 1, appearance: { accent: 42 } } as never)
    expect(s.get()).toEqual(DEFAULT_SETTINGS)
  })

  it('sanitises invalid values', () => {
    const bad: AppSettings = {
      ...DEFAULT_SETTINGS,
      appearance: { accent: 'red', theme: 'mintis', reduceMotion: false, background: 'rotate' },
      game: { ...DEFAULT_SETTINGS.game, memory: { min: 99999999, max: 1 }, resolution: { width: 1, height: 99999, fullscreen: false } }
    }
    const ok = sanitizeSettings(bad)
    expect(ok.appearance.accent).toBe(DEFAULT_SETTINGS.appearance.accent)
    expect(ok.game.memory.max).toBeGreaterThanOrEqual(ok.game.memory.min)
    expect(ok.game.resolution.width).toBe(320)
    expect(ok.game.resolution.height).toBe(4320)
  })

  it('allows nullable fields to be cleared', () => {
    const s = make()
    s.update({ gameDir: '/tmp/x' })
    expect(s.get().gameDir).toBe('/tmp/x')
    s.update({ gameDir: null })
    expect(s.get().gameDir).toBeNull()
  })

  it('mergeSettings does not mutate its base', () => {
    const base = { a: { b: 1 } }
    mergeSettings(base, { a: { b: 2 } })
    expect(base.a.b).toBe(1)
  })
})
