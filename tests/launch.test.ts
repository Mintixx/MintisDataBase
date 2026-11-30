import { describe, expect, it, vi } from 'vitest'
import type { Account } from 'eml-lib'
import emlUtils from 'eml-lib/lib/utils/utils.js'
import { buildLauncherConfig, joinArgs, redact, splitArgs, supportsQuickPlay } from '../electron/services/launch-config'
import { LaunchService, type WorkerHandle } from '../electron/services/launch'
import { DownloadRegistry } from '../electron/services/downloads'
import { DEFAULT_SETTINGS } from '../electron/services/settings'
import type { Instance, GameState } from '../shared/types'
import type { WorkerMessage, WorkerStart } from '../electron/workers/launch-worker'

const account: Account = { name: 'Steve', uuid: 'u', accessToken: 'ACCESS-TOKEN-SECRET', clientToken: 'c', refreshToken: 'REFRESH-TOKEN-SECRET', meta: { online: true, type: 'msa' } }
const instance: Instance = {
  id: 'my-pack', name: 'My Pack', mcVersion: '1.21.4', loader: 'fabric', loaderVersion: '0.16.9', createdAt: 1, lastPlayedAt: null, playTimeMs: 0,
  java: { mode: 'auto', path: null }, memory: null, jvmArgs: '-Dfoo="a b" -Xmx9G', gameArgs: '--quickPlayMultiplayer play.example.com', resolution: null, notes: ''
}

describe('splitArgs', () => {
  it('handles quotes and empty strings', () => {
    expect(splitArgs('-a "b c" \'d e\' -f')).toEqual(['-a', 'b c', 'd e', '-f'])
    expect(splitArgs('   ')).toEqual([])
    expect(splitArgs('""')).toEqual([''])
  })
})

describe('joining a server', () => {
  it('uses quick play from 1.20 on and --server before', () => {
    expect(supportsQuickPlay('1.21.4')).toBe(true)
    expect(supportsQuickPlay('26.2')).toBe(true)
    expect(supportsQuickPlay('1.20')).toBe(true)
    expect(supportsQuickPlay('1.19.4')).toBe(false)
    expect(supportsQuickPlay('1.8.9')).toBe(false)
    expect(joinArgs('1.21.4', 'mc.hypixel.net')).toEqual(['--quickPlayMultiplayer', 'mc.hypixel.net'])
    expect(joinArgs('1.8.9', 'mc.hypixel.net:25570')).toEqual(['--server', 'mc.hypixel.net', '--port', '25570'])
  })
  it('rejects anything that is not a plain host name', () => {
    for (const bad of ['', 'a b', 'x --demo', 'host;rm', '-evil.com', 'a'.repeat(300), 'server.example:0', 'server.example:65536']) {
      expect(() => joinArgs('1.21.4', bad)).toThrow('Invalid server address')
    }
  })
  it('appends the join arguments to the instance game args', () => {
    const c = buildLauncherConfig({ instance: { ...instance, gameArgs: '--fullscreen' }, settings: DEFAULT_SETTINGS, account, joinServer: 'play.hivemc.com' })
    expect(c.profile?.minecraft?.args).toEqual(['--fullscreen', '--quickPlayMultiplayer', 'play.hivemc.com'])
  })
})

describe('buildLauncherConfig', () => {
  it('isolates the instance, uses shared storage and never cleans', () => {
    const c = buildLauncherConfig({ instance, settings: DEFAULT_SETTINGS, account })
    expect(c.storage).toBe('shared')
    expect(c.cleaning?.enabled).toBe(false)
    expect(c.profile?.slug).toBe('my-pack')
    expect(c.profile?.minecraft).toMatchObject({ version: '1.21.4', loader: { loader: 'fabric', version: '0.16.9' } })
  })

  it('strips raw -Xmx/-Xms so the memory controls stay authoritative, keeps other flags', () => {
    const c = buildLauncherConfig({ instance, settings: DEFAULT_SETTINGS, account })
    expect(c.java?.args).toEqual(['-Dfoo=a b'])
    expect(c.memory).toEqual(DEFAULT_SETTINGS.game.memory)
  })

  it('applies instance overrides over global defaults', () => {
    const c = buildLauncherConfig({
      instance: { ...instance, memory: { min: 2048, max: 8192 }, resolution: { width: 1920, height: 1080, fullscreen: true }, java: { mode: 'custom', path: '/opt/j21/bin/java' } },
      settings: { ...DEFAULT_SETTINGS, game: { ...DEFAULT_SETTINGS.game, javaPath: '/global/java' } },
      account
    })
    expect(c.memory).toEqual({ min: 2048, max: 8192 })
    expect(c.window).toEqual({ width: 1920, height: 1080, fullscreen: true })
    expect(c.java).toMatchObject({ install: 'manual', absolutePath: '/opt/j21/bin/java' })
  })

  it('falls back to the global Java path, else automatic Java', () => {
    const g = buildLauncherConfig({ instance, settings: { ...DEFAULT_SETTINGS, game: { ...DEFAULT_SETTINGS.game, javaPath: '/global/java' } }, account })
    expect(g.java?.absolutePath).toBe('/global/java')
    expect(buildLauncherConfig({ instance, settings: DEFAULT_SETTINGS, account }).java?.install).toBe('auto')
  })

  it('vanilla instances omit the loader version', () => {
    const c = buildLauncherConfig({ instance: { ...instance, loader: 'vanilla', loaderVersion: null }, settings: DEFAULT_SETTINGS, account })
    expect(c.profile?.minecraft?.loader).toEqual({ loader: 'vanilla', version: undefined })
  })

  it('redacts tokens', () => {
    expect(redact('x ACCESS-TOKEN-SECRET y REFRESH-TOKEN-SECRET', account)).toBe('x *** y ***')
  })
})

/** Guards the worker's reliance on eml-lib internals: if an upgrade changes this, instance folders would break. */
describe('eml-lib integration contract', () => {
  it('honours a redirected server folder and places instances in <root>/<slug>', async () => {
    const { Launcher } = await import('eml-lib')
    const original = emlUtils.getServerFolder
    emlUtils.getServerFolder = () => '/custom/mintis-root'
    try {
      const l = new Launcher(buildLauncherConfig({ instance, settings: DEFAULT_SETTINGS, account }))
      expect(l.config.root.replaceAll('\\', '/')).toBe('/custom/mintis-root')
      expect(l.config.storage).toBe('shared')
      expect(l.config.slug).toBe('my-pack')
      expect(l.config.minecraft.loader).toEqual({ loader: 'fabric', version: '0.16.9' })
    } finally {
      emlUtils.getServerFolder = original
    }
  })
})

class FakeWorker implements WorkerHandle {
  msg?: (m: WorkerMessage) => void
  exit?: (c: number) => void
  started?: WorkerStart
  killed = false
  postMessage(m: WorkerStart) { this.started = m }
  onMessage(cb: (m: WorkerMessage) => void) { this.msg = cb }
  onExit(cb: (c: number) => void) { this.exit = cb }
  kill() { this.killed = true }
  ev(name: string, payload?: unknown) { this.msg!({ type: 'event', name, payload }) }
}

function harness(getAccount: () => Promise<Account> = async () => account, beforeLaunch?: () => void) {
  const worker = new FakeWorker()
  const states: GameState[] = []
  const played: Array<[string, number]> = []
  const downloads = new DownloadRegistry()
  const log = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }
  const svc = new LaunchService({
    getSettings: () => DEFAULT_SETTINGS, getInstance: () => instance, getAccount, gameRoot: () => '/root', spawn: () => worker, downloads, log,
    beforeLaunch, onState: (s) => states.push(s), onLog: () => {}, onPlayed: (i, ms) => played.push([i, ms])
  })
  return { svc, worker, states, played, downloads }
}

describe('LaunchService', () => {
  it('walks through download → launch → running → closed and records play time', async () => {
    const h = harness()
    await h.svc.launch('my-pack')
    expect(h.worker.started?.gameRoot).toBe('/root')
    h.worker.ev('launch_download', { total: { amount: 2, size: 1000 } })
    h.worker.ev('download_progress', { total: { amount: 2, size: 1000 }, downloaded: { amount: 1, size: 250 }, speed: 100, type: 'x' })
    expect(h.svc.getState()).toMatchObject({ phase: 'downloading', progress: 0.25, speed: 100 })
    h.worker.ev('download_end', {})
    h.worker.ev('launch_launch', {})
    h.worker.ev('launch_data', 'Setting user: Steve\n[main/WARN]: careful')
    expect(h.svc.getState().phase).toBe('running')
    expect(h.svc.getLogs('my-pack').map((l) => l.level)).toEqual(['info', 'warn'])
    h.worker.ev('launch_close', 0)
    expect(h.svc.getState()).toMatchObject({ phase: 'closed', exitCode: 0 })
    expect(h.played).toHaveLength(1)
    h.downloads.flush()
    expect(h.downloads.list()[0]).toMatchObject({ status: 'done', kind: 'game' })
  })

  it('reports crashes with the exit code', async () => {
    const h = harness()
    await h.svc.launch('my-pack')
    h.worker.ev('launch_data', 'boom')
    h.worker.ev('launch_close', 1)
    expect(h.svc.getState()).toMatchObject({ phase: 'error', exitCode: 1 })
  })

  it('fails the task and state on worker errors', async () => {
    const h = harness()
    await h.svc.launch('my-pack')
    h.worker.ev('launch_download', { total: { amount: 1, size: 10 } })
    h.worker.msg!({ type: 'error', message: 'HTTP 503' })
    expect(h.svc.getState()).toMatchObject({ phase: 'error', message: 'HTTP 503' })
    expect(h.downloads.list()[0].status).toBe('failed')
    expect(h.svc.isBusy()).toBe(false)
  })

  it('surfaces sign-in problems without spawning a worker', async () => {
    const h = harness(async () => { throw new Error('Sign in please') })
    await expect(h.svc.launch('my-pack')).rejects.toThrow('Sign in please')
    expect(h.svc.getState().phase).toBe('error')
    expect(h.worker.started).toBeUndefined()
  })

  it('cancels during download by killing the worker and cancelling the task', async () => {
    const h = harness()
    await h.svc.launch('my-pack')
    h.worker.ev('launch_download', { total: { amount: 1, size: 10 } })
    h.svc.cancel()
    expect(h.worker.killed).toBe(true)
    expect(h.svc.getState().phase).toBe('idle')
    expect(h.downloads.list()[0].status).toBe('cancelled')
  })

  it('cannot cancel a running game and rejects a second launch while busy', async () => {
    const h = harness()
    await h.svc.launch('my-pack')
    h.worker.ev('launch_data', 'x')
    h.svc.cancel()
    expect(h.worker.killed).toBe(false)
    await expect(h.svc.launch('my-pack')).rejects.toThrow(/already/)
  })

  it('treats an unexpected worker exit as a failure', async () => {
    const h = harness()
    await h.svc.launch('my-pack')
    h.worker.exit!(139)
    expect(h.svc.getState().phase).toBe('error')
  })

  it('still launches when writing the mod link file fails', async () => {
    const h = harness(undefined, () => { throw new Error('disk full') })
    await h.svc.launch('my-pack')
    expect(h.worker.started).toBeDefined()
    expect(h.svc.getState().phase).toBe('preparing')
  })

  it('never leaks tokens into logs', async () => {
    const h = harness()
    await h.svc.launch('my-pack')
    h.worker.ev('launch_data', 'args --accessToken ACCESS-TOKEN-SECRET')
    expect(h.svc.getLogs('my-pack')[0].text).not.toContain('ACCESS-TOKEN-SECRET')
  })
})
