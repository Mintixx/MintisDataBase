import fs from 'node:fs'
import path from 'node:path'

/** Abstraction over Electron's `safeStorage` so the vault can be unit tested. */
export interface Cipher {
  isAvailable(): boolean
  backend(): string
  encrypt(plain: string): Buffer
  decrypt(data: Buffer): string
}

/**
 * Stores a JSON document encrypted with the OS keychain (DPAPI / Keychain / libsecret).
 * If no real encryption is available the data is NEVER written to disk – callers keep it in memory only.
 */
export class SecureVault {
  constructor(
    private readonly file: string,
    private readonly cipher: Cipher
  ) {}

  get available(): boolean {
    return this.cipher.isAvailable()
  }

  get backend(): string {
    return this.cipher.backend()
  }

  load<T>(): T | null {
    if (!this.available) return null
    try {
      const data = fs.readFileSync(this.file)
      return JSON.parse(this.cipher.decrypt(data)) as T
    } catch {
      return null
    }
  }

  /** @returns `true` if persisted, `false` if encryption is unavailable (nothing is written). */
  save(value: unknown): boolean {
    if (!this.available) return false
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    const tmp = `${this.file}.${process.pid}.tmp`
    fs.writeFileSync(tmp, this.cipher.encrypt(JSON.stringify(value)))
    fs.renameSync(tmp, this.file)
    return true
  }

  clear(): void {
    fs.rmSync(this.file, { force: true })
  }
}
