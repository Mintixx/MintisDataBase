import os from 'node:os'
import path from 'node:path'

/** Name of the data folder that holds libraries, assets, runtimes and instances. */
export const ROOT_NAME = 'mintis'

/** OS default parent folder (identical to what eml-lib uses for its game folders). */
export function defaultGameDirBase(platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env): string {
  if (platform === 'win32') return env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming')
  if (platform === 'darwin') return path.join(env.HOME ?? os.homedir(), 'Library', 'Application Support')
  return env.HOME ?? os.homedir()
}

/**
 * Folder that holds everything Mintis installs. Layout:
 *   <root>/libraries, assets, versions, runtime   (shared between instances)
 *   <root>/<instance-id>/                         (one isolated game directory per instance)
 */
export function resolveGameRoot(gameDir: string | null, platform: NodeJS.Platform = process.platform): string {
  const base = gameDir ?? defaultGameDirBase(platform)
  return path.join(base, platform === 'darwin' ? ROOT_NAME : `.${ROOT_NAME}`)
}

/** Reserved top-level folders that can never be used as an instance id. */
export const RESERVED_NAMES = new Set(['libraries', 'assets', 'versions', 'runtime', 'logs', 'natives', 'cache', 'backups', 'tmp'])

export function isInside(parent: string, child: string): boolean {
  const rel = path.relative(path.resolve(parent), path.resolve(child))
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel)
}
