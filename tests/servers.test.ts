import { describe, expect, it } from 'vitest'
import { PARTNERED_SERVERS, ServerService, motdLine, parseMcSrvStat, parseMcStatus } from '../electron/services/servers'
import { tmpDir } from './helpers'

const ICON = 'data:image/png;base64,iVBORw0KGgo='

describe('server status', () => {
  it('includes Freshvanilla.eu in the bundled partner list', () => {
    expect(PARTNERED_SERVERS.map((server) => server.name)).toEqual(['Hypixel', 'CubeCraft', 'Wynncraft', 'Freshvanilla.eu'])
  })

  it('parses both status APIs', () => {
    expect(parseMcStatus({ online: true, players: { online: 35000 }, icon: ICON })).toEqual({ online: true, players: 35000, icon: ICON, motd: null })
    expect(parseMcStatus({ online: false })).toEqual({ online: false, players: 0, icon: null, motd: null })
    expect(parseMcSrvStat({ online: true, players: { online: 12 }, icon: 'javascript:alert(1)' })).toEqual({ online: true, players: 12, icon: null, motd: null })
    expect(parseMcStatus('nope')).toBeNull()
  })

  it('extracts the first line of the MOTD as plain text', () => {
    expect(motdLine('  \u00a76HYPIXEL NETWORK \u00a7c[1.8-1.21]\n\u00a7bSKYBLOCK')).toBe('HYPIXEL NETWORK [1.8-1.21]')
    expect(motdLine(['', 'Hello   world', 'second'])).toBe('Hello world')
    expect(motdLine(undefined)).toBeNull()
    expect(parseMcStatus({ online: true, players: { online: 1 }, motd: { clean: 'Welcome\nline two' } })?.motd).toBe('Welcome')
    expect(parseMcSrvStat({ online: true, players: { online: 1 }, motd: { clean: ['Hi there', 'x'] } })?.motd).toBe('Hi there')  })

  it('refreshes, falls back to the second API, and keeps the last good value on failure', async () => {
    let fail = false
    const calls: string[] = []
    const svc = new ServerService(async (url) => {
      calls.push(url)
      if (fail) throw new Error('down')
      if (url.includes('hypixel') && url.includes('mcstatus.io')) throw new Error('first api down')
      return { online: true, players: { online: url.includes('hypixel') ? 100 : 5 }, icon: ICON }
    }, tmpDir())
    const first = await svc.status(true)
    expect(first.map((s) => s.host)).toEqual(PARTNERED_SERVERS.map((s) => s.host))
    expect(first[0].players).toBe(100)
    expect(calls.some((c) => c.includes('mcsrvstat.us') && c.includes('hypixel'))).toBe(true)
    fail = true
    const second = await svc.status(true)
    expect(second[0].players).toBe(100)
    expect(second[1].icon).toBe(ICON)
  })

  it('shows null players (not 0) before any lookup succeeded', async () => {
    const svc = new ServerService(async () => { throw new Error('offline') }, tmpDir())
    const list = await svc.status(true)
    expect(list.every((s) => s.players === null && !s.online)).toBe(true)
  })

  it('loads partnered servers from the configured repository JSON', async () => {
    const remote = [{ name: 'Freshvanilla.eu', host: 'freshvanilla.eu', tag: 'Survival', color: '#3FA34D' }]
    const svc = new ServerService(async () => null, tmpDir(), PARTNERED_SERVERS, async () => JSON.stringify(remote))
    const result = await svc.partners()
    expect(result.servers).toEqual(remote)
    expect(result.warning).toBeNull()
  })

  it('uses an intentionally empty repository server list', async () => {
    const svc = new ServerService(async () => null, tmpDir(), PARTNERED_SERVERS, async () => '[]')
    const result = await svc.partners()
    expect(result.servers).toEqual([])
    expect(result.warning).toBeNull()
  })

  it('reloads the repository list when forced', async () => {
    let remote = [{ name: 'Freshvanilla.eu', host: 'freshvanilla.eu', tag: 'Survival', color: '#3FA34D' }]
    const svc = new ServerService(async () => null, tmpDir(), PARTNERED_SERVERS, async () => JSON.stringify(remote))
    expect((await svc.partners()).servers).toEqual(remote)

    remote = [
      ...remote,
      { name: 'Hypixel', host: 'mc.hypixel.net', tag: 'Minigames', color: '#FFAA00' }
    ]
    expect((await svc.partners(true)).servers).toEqual(remote)
  })

  it('uses the bundled server list when the repository JSON is empty', async () => {
    const svc = new ServerService(async () => null, tmpDir(), PARTNERED_SERVERS, async () => '\n')
    const result = await svc.partners()
    expect(result.servers).toEqual(PARTNERED_SERVERS)
    expect(result.warning).toContain('bundled server list')
  })

  it('rejects repository lists with more than four server slots', async () => {
    const remote = [...PARTNERED_SERVERS, { ...PARTNERED_SERVERS[0] }]
    const svc = new ServerService(async () => null, tmpDir(), PARTNERED_SERVERS, async () => JSON.stringify(remote))
    const result = await svc.partners()
    expect(result.servers).toEqual(PARTNERED_SERVERS)
    expect(result.warning).toContain('at most 4 servers')
  })

  it('looks up custom server icons by host or IP', async () => {
    const calls: string[] = []
    const svc = new ServerService(async (url) => {
      calls.push(url)
      return { online: true, players: { online: 4 }, icon: ICON }
    }, tmpDir())
    const status = await svc.lookup([{ name: 'My server', host: '192.0.2.10:25565' }])
    expect(status[0]).toMatchObject({ name: 'My server', host: '192.0.2.10:25565', icon: ICON, online: true })
    expect(calls[0]).toContain(encodeURIComponent('192.0.2.10:25565'))
  })

  it('rejects invalid custom server addresses', async () => {
    const svc = new ServerService(async () => null, tmpDir())
    await expect(svc.lookup([{ name: 'Bad', host: 'example.net:65536' }])).rejects.toThrow('Invalid Quick Play server address')
  })
})
