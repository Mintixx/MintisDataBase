import { randomUUID } from 'node:crypto'
import type { DownloadStatus, DownloadTask } from '../../shared/types'

export type NewTask = Pick<DownloadTask, 'title' | 'subtitle' | 'kind'>

/** Single source of truth for everything shown on the Downloads page. */
export class DownloadRegistry {
  private tasks: DownloadTask[] = []
  private timer: NodeJS.Timeout | null = null

  constructor(private readonly onChange: (tasks: DownloadTask[]) => void = () => {}) {}

  list(): DownloadTask[] {
    return this.tasks
  }

  private emit(): void {
    // coalesce bursts (progress events can fire hundreds of times per second)
    if (this.timer) return
    this.timer = setTimeout(() => {
      this.timer = null
      this.onChange(this.tasks)
    }, 100)
  }

  private patch(id: string, patch: Partial<DownloadTask>): void {
    this.tasks = this.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t))
    this.emit()
  }

  private find(id: string): DownloadTask | undefined {
    return this.tasks.find((t) => t.id === id)
  }

  create(task: NewTask, status: DownloadStatus = 'active'): string {
    const id = randomUUID()
    this.tasks = [
      { ...task, id, status, bytesDone: 0, bytesTotal: 0, speed: 0, error: null, startedAt: Date.now(), finishedAt: null },
      ...this.tasks
    ]
    this.emit()
    return id
  }

  progress(id: string, bytesDone: number, bytesTotal: number, speed: number): void {
    if (this.find(id)?.status !== 'active') return
    this.patch(id, { bytesDone, bytesTotal, speed })
  }

  complete(id: string): void {
    const t = this.find(id)
    if (!t || t.status !== 'active') return
    this.patch(id, { status: 'done', bytesDone: t.bytesTotal || t.bytesDone, speed: 0, finishedAt: Date.now() })
  }

  fail(id: string, error: string): void {
    const t = this.find(id)
    if (!t || (t.status !== 'active' && t.status !== 'queued')) return
    this.patch(id, { status: 'failed', error, speed: 0, finishedAt: Date.now() })
  }

  cancel(id: string): void {
    const t = this.find(id)
    if (!t || (t.status !== 'active' && t.status !== 'queued')) return
    this.patch(id, { status: 'cancelled', speed: 0, finishedAt: Date.now() })
  }

  clearFinished(): void {
    this.tasks = this.tasks.filter((t) => t.status === 'active' || t.status === 'queued')
    this.emit()
  }

  /** Flush pending notifications immediately (used on shutdown and in tests). */
  flush(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.onChange(this.tasks)
  }
}
