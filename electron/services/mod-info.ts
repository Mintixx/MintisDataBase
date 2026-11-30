import fs from 'node:fs'
import { unzipSync } from 'fflate'

export interface LocalInfo {
  name: string
  version: string
  description: string
}

const WANTED = new Set(['fabric.mod.json', 'quilt.mod.json', 'META-INF/mods.toml', 'META-INF/neoforge.mods.toml'])

/** Reads display info from the metadata file inside a mod jar. Returns `null` for unrecognised jars. */
export function parseModMetadata(files: Record<string, Uint8Array>): LocalInfo | null {
  const text = (n: string) => (files[n] ? new TextDecoder().decode(files[n]) : null)
  try {
    const fabric = text('fabric.mod.json')
    if (fabric) {
      const j = JSON.parse(fabric)
      return { name: String(j.name ?? j.id ?? ''), version: String(j.version ?? ''), description: String(j.description ?? '') }
    }
    const quilt = text('quilt.mod.json')
    if (quilt) {
      const j = JSON.parse(quilt)
      const m = j.quilt_loader?.metadata ?? {}
      return { name: String(m.name ?? j.quilt_loader?.id ?? ''), version: String(j.quilt_loader?.version ?? ''), description: String(m.description ?? '') }
    }
    const toml = text('META-INF/neoforge.mods.toml') ?? text('META-INF/mods.toml')
    if (toml) {
      const pick = (key: string) => new RegExp(`^\\s*${key}\\s*=\\s*"([^"]*)"`, 'm').exec(toml)?.[1] ?? ''
      const desc = /description\s*=\s*(?:'''|""")([\s\S]*?)(?:'''|""")/.exec(toml)?.[1]?.trim() ?? pick('description')
      return { name: pick('displayName'), version: pick('version'), description: desc }
    }
  } catch {
    /* malformed metadata */
  }
  return null
}

export function readModInfo(file: string): LocalInfo | null {
  try {
    const data = fs.readFileSync(file)
    return parseModMetadata(unzipSync(new Uint8Array(data), { filter: (f) => WANTED.has(f.name) }))
  } catch {
    return null
  }
}
