import type { Account } from 'eml-lib'
import type { AppSettings, GamePhase, GameState, Instance, LogLine } from '../../shared/types'
import type { WorkerMessage, WorkerStart } from '../workers/launch-worker'
import type { ScopedLogger } from '../core/logger'
import type { DownloadRegistry } from './downloads'
import { buildLauncherConfig, redact } from './launch-config'
import { isJoinableHost } from '../../shared/partners'

/** Minimal surface of Electron's UtilityProcess – lets tests substitute a fake. */
export interface WorkerHandle {
  postMessage(msg: WorkerStart): void
  onMessage(cb: (msg: WorkerMessage) => void): void
  onExit(cb: (code: number) => void): void
  kill(): void
}

export interface LaunchDeps {
  getSettings: () => AppSettings
  getInstance: (id: string) => Instance
  getAccount: () => Promise<Account>
  gameRoot: () => string
  spawn: () => WorkerHandle
  downloads: DownloadRegistry
  log: ScopedLogger
  onState: (s: GameState) => void
  onLog: (l: LogLine) => void
  onPlayed: (instanceId: string, sessionMs: number) => void
  /** Called right before the game process is prepared (e.g. to write the launcher→mod link file). Errors are logged, never fatal. */
  beforeLaunch?: (instance: Instance) => void
  onLaunching?: (instanceId: string) => void
}

const IDLE: GameState = { instanceId: null, phase: 'idle', message: '', progress: null, speed: null, exitCode: null }
const MAX_LOG_LINES = 3000
const BUSY: GamePhase[] = ['preparing', 'downloading', 'loader', 'java', 'assets', 'natives', 'patching', 'launching', 'running']

export class LaunchService {
  private state: GameState = IDLE
  private worker: WorkerHandle | null = null
  private logs = new Map<string, LogLine[]>()
  private taskId: string | null = null
  private runningSince: number | null = null
  private account: Account | null = null
  private finished = false

  constructor(private readonly deps: LaunchDeps) {}

  getState(): GameState {
    return this.state
  }

  getLogs(instanceId: string): LogLine[] {
    return this.logs.get(instanceId) ?? []
  }

  private set(patch: Partial<GameState>): void {
    this.state = { ...this.state, ...patch }
    this.deps.onState(this.state)
  }

  private addLog(instanceId: string, text: string, level: LogLine['level'] = 'info'): void {
    const clean = this.account ? redact(text, this.account) : text
    const line: LogLine = { instanceId, ts: Date.now(), text: clean, level }
    const buf = this.logs.get(instanceId) ?? []
    buf.push(line)
    if (buf.length > MAX_LOG_LINES) buf.splice(0, buf.length - MAX_LOG_LINES)
    this.logs.set(instanceId, buf)
    this.deps.onLog(line)
  }

  isBusy(): boolean {
    return BUSY.includes(this.state.phase)
  }

  async launch(instanceId: string, joinServer?: string): Promise<void> {
    if (this.isBusy()) throw new Error('A game is already running or being prepared.')
    if (joinServer !== undefined && !isJoinableHost(joinServer)) throw new Error('Invalid server address.')
    const instance = this.deps.getInstance(instanceId)
    this.logs.set(instanceId, [])
    this.finished = false
    this.state = { ...IDLE, instanceId, phase: 'preparing', message: 'Signing in…' }
    this.deps.onState(this.state)

    try {
      this.account = await this.deps.getAccount()
    } catch (err) {
      this.fail(instanceId, err instanceof Error ? err.message : 'Sign-in failed')
      throw err
    }

    this.set({ message: 'Checking game files…' })
    const config = buildLauncherConfig({ instance, settings: this.deps.getSettings(), account: this.account, joinServer })
    this.deps.log.info(`Launching ${instance.id} (${instance.mcVersion}/${instance.loader})`)

    try {
      this.deps.beforeLaunch?.(instance)
    } catch (err) {
      this.deps.log.warn('Could not write launcher link file', err)
    }

    const worker = this.deps.spawn()
    this.worker = worker
    worker.onMessage((m) => this.handle(instanceId, instance, m))
    worker.onExit((code) => this.exited(instanceId, code))
    worker.postMessage({ config, gameRoot: this.deps.gameRoot() })
  }

  cancel(): void {
    if (!this.worker || !this.isBusy() || this.state.phase === 'running') return
    this.worker.kill()
    this.worker = null
    if (this.taskId) this.deps.downloads.cancel(this.taskId)
    this.taskId = null
    this.set({ phase: 'idle', message: '', progress: null, speed: null })
  }

  private fail(instanceId: string, message: string): void {
    this.finished = true
    if (this.taskId) this.deps.downloads.fail(this.taskId, message)
    this.taskId = null
    this.addLog(instanceId, message, 'error')
    this.deps.log.error(`Launch failed: ${message}`)
    this.set({ phase: 'error', message, progress: null, speed: null })
  }

  private handle(instanceId: string, instance: Instance, msg: WorkerMessage): void {
    if (msg.type === 'error') return this.fail(instanceId, msg.message)
    if (msg.type === 'done') return
    const p = msg.payload as any
    switch (msg.name) {
      case 'launch_compute_download':
        return this.set({ phase: 'preparing', message: 'Checking game files…' })
      case 'launch_download':
        this.taskId = this.deps.downloads.create({
          title: `Minecraft ${instance.mcVersion}`,
          subtitle: `${instance.name} · game files`,
          kind: 'game'
        })
        this.deps.downloads.progress(this.taskId, 0, p?.total?.size ?? 0, 0)
        return this.set({ phase: 'downloading', message: 'Downloading game files…', progress: 0 })
      case 'download_progress': {
        const total = p?.total?.size ?? 0
        const done = p?.downloaded?.size ?? 0
        if (this.taskId) this.deps.downloads.progress(this.taskId, done, total, p?.speed ?? 0)
        return this.set({ phase: 'downloading', progress: total > 0 ? Math.min(1, done / total) : null, speed: p?.speed ?? null })
      }
      case 'download_error':
        return this.addLog(instanceId, `Download error: ${p?.filename ?? ''} ${String(p?.message ?? '')}`, 'warn')
      case 'download_end':
        if (this.taskId) this.deps.downloads.complete(this.taskId)
        this.taskId = null
        return this.set({ progress: null, speed: null })
      case 'launch_install_loader':
        return this.set({ phase: 'loader', message: p?.type && p.type !== 'VANILLA' ? `Installing ${String(p.type).toLowerCase()}…` : 'Preparing Minecraft…' })
      case 'launch_check_java':
        return this.set({ phase: 'java', message: 'Checking Java runtime…' })
      case 'launch_copy_assets':
        return this.set({ phase: 'assets', message: 'Preparing assets…' })
      case 'launch_extract_natives':
        return this.set({ phase: 'natives', message: 'Extracting natives…' })
      case 'launch_patch_loader':
        return this.set({ phase: 'patching', message: 'Patching loader…' })
      case 'launch_launch':
        this.deps.onLaunching?.(instanceId)
        return this.set({ phase: 'launching', message: 'Starting Minecraft…' })
      case 'launch_data': {
        if (this.state.phase !== 'running') {
          this.runningSince = Date.now()
          this.set({ phase: 'running', message: 'Minecraft is running' })
        }
        for (const line of String(p).split(/\r?\n/)) if (line.trim()) this.addLog(instanceId, line, /\b(ERROR|FATAL|Exception)\b/.test(line) ? 'error' : /\bWARN\b/.test(line) ? 'warn' : 'info')
        return
      }
      case 'launch_debug':
        return this.addLog(instanceId, String(p), 'info')
      case 'launch_close': {
        const code = typeof p === 'number' ? p : -1
        this.finished = true
        if (this.runningSince) this.deps.onPlayed(instanceId, Date.now() - this.runningSince)
        this.runningSince = null
        this.worker = null
        if (code === 0) return this.set({ phase: 'closed', message: 'Game closed', exitCode: 0 })
        this.addLog(instanceId, `Minecraft exited with code ${code}`, 'error')
        return this.set({ phase: 'error', message: `Minecraft crashed or exited unexpectedly (code ${code}). Check the logs.`, exitCode: code })
      }
      default:
        return
    }
  }

  private exited(instanceId: string, code: number): void {
    this.worker = null
    if (this.finished || this.state.phase === 'idle') return
    this.fail(instanceId, `Launch process stopped unexpectedly (code ${code}).`)
  }

  /** Terminates the running game's launcher worker (used when the app quits). */
  dispose(): void {
    this.worker?.kill()
    this.worker = null
  }
}
