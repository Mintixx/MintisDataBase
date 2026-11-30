import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import type { JavaInstall } from '../../shared/types'

/** Parses the stderr of `java -version`. Handles both `1.8.0_392` and `21.0.2` styles. */
export function parseJavaVersion(output: string): { version: string; major: number; arch: string } | null {
  const m = /version "([^"]+)"/.exec(output)
  if (!m) return null
  const version = m[1]
  const major = version.startsWith('1.') ? Number.parseInt(version.split('.')[1], 10) : Number.parseInt(version, 10)
  if (!Number.isFinite(major)) return null
  const arch = /64-Bit/i.test(output) ? '64-bit' : '32-bit'
  return { version, major, arch }
}

const exe = process.platform === 'win32' ? 'java.exe' : 'java'

export function candidateJavaPaths(env: NodeJS.ProcessEnv = process.env, platform = process.platform): Array<{ path: string; source: JavaInstall['source'] }> {
  const out: Array<{ path: string; source: JavaInstall['source'] }> = []
  if (env.JAVA_HOME) out.push({ path: path.join(env.JAVA_HOME, 'bin', exe), source: 'JAVA_HOME' })
  for (const dir of (env.PATH ?? '').split(path.delimiter).filter(Boolean)) out.push({ path: path.join(dir, exe), source: 'PATH' })

  const roots =
    platform === 'win32'
      ? ['C:\\Program Files\\Java', 'C:\\Program Files\\Eclipse Adoptium', 'C:\\Program Files\\Microsoft', 'C:\\Program Files\\Zulu', 'C:\\Program Files\\BellSoft']
      : platform === 'darwin'
        ? ['/Library/Java/JavaVirtualMachines']
        : ['/usr/lib/jvm', '/usr/java', path.join(os.homedir(), '.sdkman/candidates/java')]
  for (const root of roots) {
    try {
      for (const entry of fs.readdirSync(root)) {
        const home = platform === 'darwin' ? path.join(root, entry, 'Contents', 'Home') : path.join(root, entry)
        out.push({ path: path.join(home, 'bin', exe), source: 'system' })
      }
    } catch {
      /* folder not present */
    }
  }
  return out
}

function probe(javaPath: string): Promise<{ version: string; major: number; arch: string } | null> {
  return new Promise((resolve) => {
    execFile(javaPath, ['-version'], { timeout: 6000, windowsHide: true }, (err, stdout, stderr) => {
      if (err && !stderr) return resolve(null)
      resolve(parseJavaVersion(`${stderr}\n${stdout}`))
    })
  })
}

/** Finds usable Java installs. Duplicates (same real path) are removed; unreadable candidates are skipped. */
export async function detectJava(candidates = candidateJavaPaths()): Promise<JavaInstall[]> {
  const seen = new Set<string>()
  const unique = candidates.filter((c) => {
    try {
      const real = fs.realpathSync(c.path)
      if (seen.has(real)) return false
      seen.add(real)
      return true
    } catch {
      return false
    }
  })
  const results = await Promise.all(
    unique.map(async (c) => {
      const info = await probe(c.path)
      return info ? ({ path: c.path, source: c.source, ...info } satisfies JavaInstall) : null
    })
  )
  return results.filter((r): r is JavaInstall => r !== null).sort((a, b) => b.major - a.major)
}
