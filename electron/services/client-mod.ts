import fs from 'node:fs'
import path from 'node:path'
import type { ClientModInfo, Instance } from '../../shared/types'

/** Minecraft versions the bundled Mintis Client jar supports. Add entries when new adapters ship. */
export const CLIENT_MC_VERSIONS = ['1.21.4']
export const CLIENT_JAR_NAME = 'mintis-client.jar'

/** Written before every launch; read (never written) by the in-game mod. Schema is versioned. */
export function writeLauncherLink(instanceDir: string, instance: Instance, accent: string, launcherVersion: string): void {
  const dir = path.join(instanceDir, 'config', 'mintis')
  fs.mkdirSync(dir, { recursive: true })
  const body = { schema: 1, instance: { id: instance.id, name: instance.name, mcVersion: instance.mcVersion, loader: instance.loader }, launcherVersion, accent }
  const tmp = path.join(dir, 'launcher.json.tmp')
  fs.writeFileSync(tmp, JSON.stringify(body, null, 2))
  fs.renameSync(tmp, path.join(dir, 'launcher.json'))
}

export function clientModInfo(instance: Instance, instanceDir: string, jar: string | null): ClientModInfo {
  const installed = fs.existsSync(path.join(instanceDir, 'mods', CLIENT_JAR_NAME)) || fs.existsSync(path.join(instanceDir, 'mods', CLIENT_JAR_NAME + '.disabled'))
  let reason: string | null = null
  if (instance.loader !== 'fabric' && instance.loader !== 'quilt') reason = 'Mintis Client needs a Fabric or Quilt instance.'
  else if (!CLIENT_MC_VERSIONS.includes(instance.mcVersion)) reason = `Mintis Client currently supports Minecraft ${CLIENT_MC_VERSIONS.join(', ')}.`
  else if (!jar) reason = 'This build of Mintis doesn’t include the client jar. Build it from the mintis-client folder (see its README).'
  return { installed, available: reason === null, reason }
}

export function installClientMod(instance: Instance, instanceDir: string, jar: string | null): void {
  const info = clientModInfo(instance, instanceDir, jar)
  if (!info.available || !jar) throw new Error(info.reason ?? 'Mintis Client isn’t available.')
  const mods = path.join(instanceDir, 'mods')
  fs.mkdirSync(mods, { recursive: true })
  fs.rmSync(path.join(mods, CLIENT_JAR_NAME + '.disabled'), { force: true })
  const tmp = path.join(mods, `${CLIENT_JAR_NAME}.part`)
  fs.copyFileSync(jar, tmp)
  fs.renameSync(tmp, path.join(mods, CLIENT_JAR_NAME))
}

/** Finds the bundled jar in a packaged app (resources/client) or a dev checkout (client-dist). */
export function findClientJar(resourcesPath: string, appPath: string): string | null {
  for (const p of [path.join(resourcesPath, 'client', CLIENT_JAR_NAME), path.join(appPath, 'client-dist', CLIENT_JAR_NAME)]) if (fs.existsSync(p)) return p
  return null
}
