import { Notification, app, safeStorage, shell, utilityProcess, type BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import { MicrosoftAuth } from 'eml-lib'
import path from 'node:path'
import type { IpcEventName, IpcEvents } from '../shared/ipc'
import { PARTNER_SERVERS, PARTNER_SERVERS_URL } from '../shared/partners'
import { JsonStore } from './core/json-store'
import { Logger } from './core/logger'
import { resolveGameRoot } from './core/paths'
import { SecureVault, type Cipher } from './core/secure-vault'
import type { Services } from './services'
import { AccountService, type AuthBackend } from './services/accounts'
import { ContentService } from './services/content'
import { ModpackService } from './services/mrpack'
import { ModrinthClient } from './services/modrinth'
import { AvatarService } from './services/avatars'
import { DownloadRegistry } from './services/downloads'
import { InstanceService } from './services/instances'
import { findClientJar, writeLauncherLink } from './services/client-mod'
import { detectJava } from './services/java'
import { LaunchService, type WorkerHandle } from './services/launch'
import { SettingsService } from './services/settings'
import { ServerService } from './services/servers'
import { SkinService } from './services/skins'
import { WardrobeService } from './services/wardrobe'
import { UpdaterService } from './services/updater'
import { VersionService } from './services/versions'

/** `fetch` with timeout, a product User-Agent and light retry for transient failures. */
export function makeFetch(version: string) {
  return async (url: string, init: RequestInit = {}): Promise<Response> => {
    let last: unknown
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url, { ...init, headers: { 'User-Agent': `Mintis/${version} (launcher)`, ...init.headers }, signal: AbortSignal.timeout(15_000) })
        if (res.status < 500 && res.status !== 429) return res
        last = new Error(`HTTP ${res.status}`)
      } catch (e) {
        last = e
      }
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)))
    }
    throw last instanceof Error ? last : new Error('Network request failed')
  }
}

const electronCipher: Cipher = {
  isAvailable: () => {
    if (!safeStorage.isEncryptionAvailable()) return false
    // On Linux without a keyring Electron silently falls back to a hard-coded key – that is not real protection.
    return process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text'
  },
  backend: () => (process.platform === 'linux' ? safeStorage.getSelectedStorageBackend() : process.platform === 'win32' ? 'dpapi' : 'keychain'),
  encrypt: (s) => safeStorage.encryptString(s),
  decrypt: (b) => safeStorage.decryptString(b)
}

export function createServices(getWindow: () => BrowserWindow | null, send: <E extends IpcEventName>(e: E, p: IpcEvents[E]) => void): { services: Services; logger: Logger } {
  const userData = app.getPath('userData')
  const logger = new Logger(path.join(userData, 'logs', 'launcher.log'))
  const log = logger.scope('main')
  const version = app.getVersion()
  const fetcher = makeFetch(version)

  const settings = new SettingsService(new JsonStore(path.join(userData, 'settings.json'), () => ({})), (s) => send('settings:changed', s))
  const gameRoot = () => resolveGameRoot(settings.get().gameDir)

  const instances = new InstanceService(gameRoot, async (dir) => {
    await shell.trashItem(dir) // recoverable; never a silent permanent delete
  })

  const versions = new VersionService(async (url) => {
    const res = await fetcher(url)
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${new URL(url).host}`)
    return res.json()
  }, path.join(userData, 'cache'))

  const backend: AuthBackend = {
    login: () => {
      const win = getWindow()
      if (!win) throw new Error('No window available for sign-in')
      return new MicrosoftAuth(win, settings.get().advanced.msaClientId ?? undefined).auth()
    },
    validate: (a) => new MicrosoftAuth(getWindow()!, settings.get().advanced.msaClientId ?? undefined).validate(a),
    refresh: (a) => new MicrosoftAuth(getWindow()!, settings.get().advanced.msaClientId ?? undefined).refresh(a)
  }
  const accounts = new AccountService(new SecureVault(path.join(userData, 'accounts.vault'), electronCipher), backend, (l) => send('accounts:changed', l))

  const downloads = new DownloadRegistry((t) => {
    send('downloads:update', t)
    const done = t.find((x) => x.status === 'done' && Date.now() - (x.finishedAt ?? 0) < 1500)
    if (done && settings.get().notifications.downloadComplete && !getWindow()?.isFocused() && Notification.isSupported()) new Notification({ title: 'Download complete', body: done.title }).show()
  })

  const spawn = (): WorkerHandle => {
    const child = utilityProcess.fork(path.join(__dirname, 'launch-worker.js'), [], { serviceName: 'mintis-launch', stdio: 'ignore' })
    return {
      postMessage: (m) => child.postMessage(m),
      onMessage: (cb) => child.on('message', cb),
      onExit: (cb) => child.on('exit', cb),
      kill: () => void child.kill()
    }
  }

  const launch = new LaunchService({
    getSettings: () => settings.get(),
    getInstance: (id) => instances.get(id),
    getAccount: () => accounts.getLaunchAccount(),
    gameRoot,
    spawn,
    downloads,
    log: logger.scope('launch'),
    onState: (s) => {
      send('game:state', s)
      const win = getWindow()
      if (s.phase === 'error' && s.exitCode !== null && settings.get().notifications.gameCrash && Notification.isSupported()) new Notification({ title: 'Minecraft closed unexpectedly', body: 'Open the Logs tab to see what happened.' }).show()
      if ((s.phase === 'closed' || s.phase === 'error') && win?.isMinimized()) win.restore()
    },
    beforeLaunch: (inst) => writeLauncherLink(instances.dir(inst.id), inst, settings.get().appearance.accent, version),
    onLog: (l) => send('game:log', l),
    onPlayed: (id, ms) => instances.recordPlay(id, ms),
    onLaunching: (id) => {
      instances.markLaunched(id)
      if (settings.get().launcher.onGameLaunch === 'minimize') getWindow()?.minimize()
    }
  })

  const modrinth = new ModrinthClient(fetcher)
  const content = new ContentService(modrinth, fetcher, instances, downloads)
  const modpacks = new ModpackService(fetcher, modrinth, instances, downloads, content, path.join(userData, 'tmp'))

  const avatars = new AvatarService((u) => fetcher(u), path.join(userData, 'cache'))
  const skins = new SkinService(() => accounts.getLaunchAccount(), path.join(userData, 'skins'))
  const wardrobe = new WardrobeService(path.join(userData, 'wardrobe'))
  const servers = new ServerService(async (url) => {
    const res = await fetcher(url)
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${new URL(url).host}`)
    return res.json()
  }, path.join(userData, 'cache'), PARTNER_SERVERS, async () => {
    const res = await fetcher(PARTNER_SERVERS_URL, { cache: 'no-store' })
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${new URL(PARTNER_SERVERS_URL).host}`)
    return res.text()
  })
  const updater = new UpdaterService(app.isPackaged ? autoUpdater : null, app.isPackaged, (s) => send('updater:status', s), (m) => log.warn(m))

  return {
    logger,
    services: { clientJar: () => findClientJar(process.resourcesPath, app.getAppPath()), log, settings, accounts, instances, versions, launch, downloads, skins, wardrobe, servers, modrinth, content, modpacks, avatars, updater, gameRoot, detectJava: () => detectJava() }
  }
}
