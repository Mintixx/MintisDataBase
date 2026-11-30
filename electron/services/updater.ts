import type { UpdateStatus } from '../../shared/types'

/** Subset of electron-updater's AppUpdater that we use – allows testing without Electron. */
export interface UpdaterLike {
  autoDownload: boolean
  on(event: string, cb: (...args: any[]) => void): unknown
  checkForUpdates(): Promise<unknown>
  downloadUpdate(): Promise<unknown>
  quitAndInstall(): void
}

export class UpdaterService {
  private status: UpdateStatus

  constructor(
    private readonly updater: UpdaterLike | null,
    isPackaged: boolean,
    private readonly onChange: (s: UpdateStatus) => void = () => {}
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
