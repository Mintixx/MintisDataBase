import type { Account, Config } from 'eml-lib'
import type { AppSettings, Instance } from '../../shared/types'
import { isJoinableHost } from '../../shared/partners'

/** Splits an argument string on whitespace while respecting single/double quotes. */
export function splitArgs(input: string): string[] {
  const out: string[] = []
  let cur = ''
  let quote: '"' | "'" | null = null
  let has = false
  for (const ch of input) {
    if (quote) {
      if (ch === quote) quote = null
      else cur += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      has = true
    } else if (/\s/.test(ch)) {
      if (cur || has) out.push(cur)
      cur = ''
      has = false
    } else cur += ch
  }
  if (cur || has) out.push(cur)
  return out
}

/** JVM flags the user must set through the memory controls instead of raw arguments. */
const MANAGED_JVM = /^-Xm[sx]/

/** `--quickPlayMultiplayer` exists since Minecraft 1.20 (and every 26.x release); older versions use `--server`/`--port`. */
export function supportsQuickPlay(mcVersion: string): boolean {
  const m = /^(\d+)\.(\d+)/.exec(mcVersion)
  if (!m) return true // snapshots such as 24w14a are all newer than 1.20
  const major = Number(m[1])
  return major > 1 || Number(m[2]) >= 20
}

/** Game arguments that make Minecraft connect to `host[:port]` straight after start-up. */
export function joinArgs(mcVersion: string, host: string): string[] {
  if (!isJoinableHost(host)) throw new Error('Invalid server address.')
  if (supportsQuickPlay(mcVersion)) return ['--quickPlayMultiplayer', host]
  const [h, port] = host.split(':')
  return port ? ['--server', h, '--port', port] : ['--server', h]
}

export interface LauncherInputs {
  instance: Instance
  settings: AppSettings
  account: Account
  /** join this server as soon as the game has loaded */
  joinServer?: string
}

/**
 * Builds the eml-lib config for one instance. Pure function – no I/O – so it can be unit tested.
 * Instance values override global defaults; everything else falls back to global settings.
 */
export function buildLauncherConfig({ instance, settings, account, joinServer }: LauncherInputs): Config {
  const memory = instance.memory ?? settings.game.memory
  const resolution = instance.resolution ?? settings.game.resolution
  const javaPath = instance.java.mode === 'custom' ? instance.java.path : settings.game.javaPath
  const jvm = [...splitArgs(settings.game.jvmArgs), ...splitArgs(instance.jvmArgs)].filter((a) => !MANAGED_JVM.test(a))

  return {
    root: 'mintis',
    storage: 'shared',
    cleaning: { enabled: false },
    profile: {
      slug: instance.id,
      minecraft: {
        version: instance.mcVersion,
        loader: { loader: instance.loader, version: instance.loaderVersion ?? undefined },
        args: [...splitArgs(instance.gameArgs), ...(joinServer ? joinArgs(instance.mcVersion, joinServer) : [])]
      }
    },
    account,
    java: javaPath ? { install: 'manual', absolutePath: javaPath, args: jvm } : { install: 'auto', args: jvm },
    window: resolution,
    memory: { min: Math.min(memory.min, memory.max), max: memory.max }
  }
}

/** Removes secrets before anything is logged. */
export function redact(text: string, account: Account): string {
  let out = text
  for (const secret of [account.accessToken, account.refreshToken, account.clientToken]) {
    if (secret && secret.length > 8) out = out.split(secret).join('***')
  }
  return out
}
