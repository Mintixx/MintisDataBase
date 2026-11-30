import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import type { HttpFetch } from './modrinth'

/** Hosts the .mrpack specification allows file downloads from – anything else is refused. */
export const ALLOWED_HOSTS = ['cdn.modrinth.com', 'github.com', 'raw.githubusercontent.com', 'gitlab.com']

export function isAllowedUrl(url: string, hosts: readonly string[] = ALLOWED_HOSTS): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && hosts.includes(u.hostname)
  } catch {
    return false
  }
}

export interface DownloadOptions {
  url: string
  dest: string
  sha1?: string | null
  sha512?: string | null
  onBytes?: (delta: number) => void
  signal?: AbortSignal
}

export class DownloadError extends Error {}

/**
 * Streams a file to `<dest>.part`, verifies its checksum, then atomically renames it into place.
 * A failed or cancelled download never leaves a partial file at `dest`.
 */
export async function downloadVerified(http: HttpFetch, o: DownloadOptions): Promise<void> {
  if (!isAllowedUrl(o.url)) throw new DownloadError(`Refusing to download from ${safeHost(o.url)}`)
  const res = await http(o.url, { signal: o.signal })
  if (!res.ok || !res.body) throw new DownloadError(`Download failed (HTTP ${res.status})`)
  fs.mkdirSync(path.dirname(o.dest), { recursive: true })
  const part = `${o.dest}.part`
  const sha1 = createHash('sha1')
  const sha512 = createHash('sha512')
  const out = fs.createWriteStream(part)
  try {
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      sha1.update(value)
      sha512.update(value)
      o.onBytes?.(value.byteLength)
      if (!out.write(value)) await new Promise<void>((r) => out.once('drain', r))
    }
    await new Promise<void>((resolve, reject) => out.end((e?: Error | null) => (e ? reject(e) : resolve())))
    if (o.sha512 && sha512.digest('hex') !== o.sha512.toLowerCase()) throw new DownloadError('Checksum mismatch – the file was corrupted in transit.')
    if (!o.sha512 && o.sha1 && sha1.digest('hex') !== o.sha1.toLowerCase()) throw new DownloadError('Checksum mismatch – the file was corrupted in transit.')
    fs.renameSync(part, o.dest)
  } catch (err) {
    out.destroy()
    fs.rmSync(part, { force: true })
    throw err
  }
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return 'an invalid address'
  }
}

export function sha1File(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const h = createHash('sha1')
    fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject)
  })
}
