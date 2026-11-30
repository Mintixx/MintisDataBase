import fs from 'node:fs'
import path from 'node:path'

/**
 * Small JSON persistence helper.
 * - Writes are atomic (temp file + rename) so a crash never leaves a half-written file.
 * - A corrupt file is moved to `<name>.corrupt-<ts>` instead of being silently discarded.
 */
export class JsonStore<T> {
  constructor(
    private readonly file: string,
    private readonly defaults: () => T
  ) {}

  read(): T {
    try {
      const raw = fs.readFileSync(this.file, 'utf8')
      return JSON.parse(raw) as T
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      if (code !== 'ENOENT') {
        try {
          fs.renameSync(this.file, `${this.file}.corrupt-${Date.now()}`)
        } catch {
          /* nothing else we can do */
        }
      }
      return this.defaults()
    }
  }

  write(value: T): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    const tmp = `${this.file}.${process.pid}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8')
    fs.renameSync(tmp, this.file)
  }
}
