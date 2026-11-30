import fs from 'node:fs'
import path from 'node:path'

type Level = 'debug' | 'info' | 'warn' | 'error'
const MAX_BYTES = 2 * 1024 * 1024

/** Minimal rotating file logger. Never logs secrets – callers must redact tokens before logging. */
export class Logger {
  private stream: fs.WriteStream | null = null

  constructor(private readonly file: string) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    this.rotate()
    this.stream = fs.createWriteStream(file, { flags: 'a' })
  }

  private rotate(): void {
    try {
      if (fs.statSync(this.file).size > MAX_BYTES) fs.renameSync(this.file, `${this.file}.1`)
    } catch {
      /* no log yet */
    }
  }

  private write(level: Level, scope: string, msg: string, extra?: unknown): void {
    const detail = extra instanceof Error ? ` ${extra.stack ?? extra.message}` : extra !== undefined ? ` ${safeJson(extra)}` : ''
    const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} [${scope}] ${msg}${detail}\n`
    this.stream?.write(line)
    if (process.env.NODE_ENV !== 'test') (level === 'error' ? console.error : console.log)(line.trimEnd())
  }

  scope(scope: string) {
    return {
      debug: (m: string, e?: unknown) => this.write('debug', scope, m, e),
      info: (m: string, e?: unknown) => this.write('info', scope, m, e),
      warn: (m: string, e?: unknown) => this.write('warn', scope, m, e),
      error: (m: string, e?: unknown) => this.write('error', scope, m, e)
    }
  }

  close(): void {
    this.stream?.end()
    this.stream = null
  }
}

export type ScopedLogger = ReturnType<Logger['scope']>

function safeJson(v: unknown): string {
  try {
    return JSON.stringify(v)
  } catch {
    return String(v)
  }
}
