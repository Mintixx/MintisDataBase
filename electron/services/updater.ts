import type { UpdateStatus } from '../../shared/types'

/** Subset of electron-updater's AppUpdater that we use – allows testing without Electron. */
export interface UpdaterLike {
  autoDownload: boolean
  on(event: string, cb: (...args: any[]) => void): unknown
  checkForUpdates(): Promise<unknown>
  downloadUpdate(): Promise<unknown>
  quitAndInstall(): void
}

/**
 * Wraps electron-updater (GitHub Releases). electron-updater downloads the installer named in the release's
 * `latest*.yml`, verifies its SHA-512 from that file and refuses to install on a mismatch or a missing entry.
 * Every failure is reported as an `error` status; the running version is never touched.
 * Updates replace the program files only: instances, saves, accounts and settings live in the user data folders.
 */
export class UpdaterService {
  private status: UpdateStatus

  constructor(
    private readonly updater: UpdaterLike | null,
    isPackaged: boolean,
    private readonly onChange: (s: UpdateStatus) => void = () => {},
    private readonly log: (message: string) => void = () => {}
  ) {
    this.status = { state: 'idle', version: null, progress: null, message: '' }
    if (!updater || !isPackaged) {
      this.status = { state: 'unavailable', version: null, progress: null, message: 'Updates are only available in installed builds.' }
      return
    }
    updater.autoDownload = false
    updater.on('checking-for-update', () => this.set({ state: 'checking', message: 'Checking for updates…' }))
    updater.on('update-available', (i: { version: string }) => this.set({ state: 'available', version: i.version, message: `Version ${i.version} is available.` }))
    updater.on('update-not-available', () => this.set({ state: 'idle', version: null, message: 'You are up to date.' }))
    updater.on('download-progress', (p: { percent: number }) => this.set({ state: 'downloading', progress: p.percent / 100, message: 'Downloading update…' }))
    updater.on('update-downloaded', (i: { version: string }) => this.set({ state: 'ready', version: i.version, progress: 1, message: 'Restart to finish updating.' }))
    updater.on('error', (e: Error) => this.set({ state: 'error', progress: null, message: e?.message ?? 'Update check failed.' }))
  }

  private set(patch: Partial<UpdateStatus>): void {
    this.status = { ...this.status, progress: null, ...patch }
    if (this.status.state === 'error') this.log(`Update error: ${this.status.message}`)
    this.onChange(this.status)
  }

  getStatus(): UpdateStatus {
    return this.status
  }

  async check(): Promise<UpdateStatus> {
    if (this.status.state === 'unavailable' || !this.updater) return this.status
    try {
      await this.updater.checkForUpdates()
    } catch (e) {
      this.set({ state: 'error', message: e instanceof Error ? e.message : 'Update check failed.' })
    }
    return this.status
  }

  async download(): Promise<void> {
    if (this.status.state !== 'available' || !this.updater) return
    try {
      await this.updater.downloadUpdate()
    } catch (e) {
      this.set({ state: 'error', message: e instanceof Error ? e.message : 'Download failed.' })
    }
  }

  install(): void {
    if (this.status.state === 'ready') this.updater?.quitAndInstall()
  }
}
