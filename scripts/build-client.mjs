// Builds the Fabric mod (needs JDK 21 + network for Gradle) and copies the jar to client-dist/ so Mintis can install it.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const mod = path.join(root, 'mintis-client')
const gradle = path.join(mod, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew')
if (!fs.existsSync(gradle)) {
  console.error('No Gradle wrapper found. In mintis-client/ run `gradle wrapper --gradle-version 8.12` once (needs Gradle installed), then retry.')
  process.exit(1)
}
const r = spawnSync(gradle, ['build'], { cwd: mod, stdio: 'inherit', shell: process.platform === 'win32' })
if (r.status !== 0) process.exit(r.status ?? 1)
const libs = path.join(mod, 'build', 'libs')
const jar = fs.readdirSync(libs).find((f) => f.endsWith('.jar') && !f.endsWith('-sources.jar') && !f.endsWith('-dev.jar'))
if (!jar) { console.error('Build finished but no jar was found in', libs); process.exit(1) }
fs.mkdirSync(path.join(root, 'client-dist'), { recursive: true })
fs.copyFileSync(path.join(libs, jar), path.join(root, 'client-dist', 'mintis-client.jar'))
console.log('Copied', jar, '→ client-dist/mintis-client.jar')
