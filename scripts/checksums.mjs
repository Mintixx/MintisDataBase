// Writes a SHA-256 checksum list for every installer in a folder (built-in modules only).
// Usage: node scripts/checksums.mjs <folder> <output-file>
// Output format matches `sha256sum`: "<hash>  <file name>".
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const [dir = 'release', out = 'SHA256SUMS.txt'] = process.argv.slice(2)
const INSTALLER = /\.(exe|dmg|zip|AppImage|deb|rpm)$/

const hash = (file) =>
  new Promise((resolve, reject) => {
    const h = createHash('sha256')
    createReadStream(file).on('data', (c) => h.update(c)).on('error', reject).on('end', () => resolve(h.digest('hex')))
  })

const names = (await readdir(dir)).filter((n) => INSTALLER.test(n)).sort()
if (names.length === 0) {
  console.error(`No installers found in ${dir}`)
  process.exit(1)
}
const lines = []
for (const name of names) lines.push(`${await hash(path.join(dir, name))}  ${name}`)
await writeFile(out, lines.join('\n') + '\n')
console.log(lines.join('\n'))
