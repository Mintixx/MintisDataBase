import type { AppSettings, DeepPartial } from '../../shared/types'
import { isJoinableHost, MAX_QUICK_PLAY_SERVERS } from '../../shared/partners'
import { JsonStore } from '../core/json-store'

export const DEFAULT_SETTINGS: AppSettings = {
  appearance: { accent: '#FF8A1F', theme: 'mintis', reduceMotion: false, background: 'rotate' },
  launcher: { onGameLaunch: 'keep', startPage: 'home' },
  quickPlay: { servers: [] },
  game: {
    memory: { min: 1024, max: 4096 },
    // Minecraft's own default window (854 x 480), the same size Modrinth's launcher opens. `resolutionCustom` flips to true as soon as the user edits it.
    resolution: { width: 854, height: 480, fullscreen: false },
    resolutionCustom: false,
    jvmArgs: '',
    javaPath: null
  },
  gameDir: null,
  notifications: { downloadComplete: true, gameCrash: true },
  dashboard: { showUpdates: true, showRecent: true, showFeatured: true },
  advanced: { msaClientId: null },
  setupComplete: false
}

const PAGES = ['home', 'library', 'partners', 'discover', 'news', 'downloads', 'settings']
const clamp = (n: unknown, min: number, max: number, fallback: number): number => {
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : fallback
  return Math.min(max, Math.max(min, v))
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Deep merge that only accepts keys that exist in `base` and keeps the base value type. */
export function mergeSettings<T extends object>(base: T, patch: unknown): T {
  const out = { ...base } as Record<string, unknown>
  if (!isPlainObject(patch)) return out as T
  for (const key of Object.keys(base)) {
    if (!(key in patch)) continue
    const b = (base as Record<string, unknown>)[key]
    const p = patch[key]
    if (isPlainObject(b)) out[key] = mergeSettings(b, p)
    else if (p === null ? b === null || typeof b === 'string' : typeof p === typeof b || b === null) out[key] = p
  }
  return out as T
}

/** Clamp/normalise values so a corrupt file or bad IPC payload can never produce an unusable config. */
export function sanitizeSettings(s: AppSettings): AppSettings {
  const min = clamp(s.game.memory.min, 256, 65536, 1024)
  const max = Math.max(min, clamp(s.game.memory.max, 512, 65536, 4096))
  const quickPlayServers = Array.isArray(s.quickPlay?.servers)
    ? s.quickPlay.servers.flatMap((entry) => {
        if (!isPlainObject(entry) || typeof entry.name !== 'string' || typeof entry.host !== 'string') return []
        const name = entry.name.trim().slice(0, 32)
        const host = entry.host.trim()
        return name && isJoinableHost(host) ? [{ name, host }] : []
      }).slice(0, MAX_QUICK_PLAY_SERVERS)
    : []
  return {
    ...s,
    appearance: {
      ...s.appearance,
      // the pre-redesign default (mint) is migrated to the new default (warm orange); any custom colour is kept
      accent: /^#[0-9a-f]{6}$/i.test(s.appearance.accent) && s.appearance.accent.toLowerCase() !== '#3ddc97' ? s.appearance.accent : DEFAULT_SETTINGS.appearance.accent,
      theme: typeof s.appearance.theme === 'string' && /^[a-z0-9-]{1,24}$/.test(s.appearance.theme) ? s.appearance.theme : DEFAULT_SETTINGS.appearance.theme,
      background: typeof s.appearance.background === 'string' && /^[a-z0-9-]{1,48}$/i.test(s.appearance.background) ? s.appearance.background : DEFAULT_SETTINGS.appearance.background
    },
    launcher: {
      ...s.launcher,
      onGameLaunch: ['keep', 'minimize'].includes(s.launcher.onGameLaunch) ? s.launcher.onGameLaunch : 'keep',
      startPage: PAGES.includes(s.launcher.startPage) ? s.launcher.startPage : 'home'
    },
    quickPlay: { servers: quickPlayServers },
    game: {
      ...s.game,
      memory: { min, max },
      resolution: {
        width: clamp(s.game.resolution.width, 320, 7680, 854),
        height: clamp(s.game.resolution.height, 240, 4320, 480),
        fullscreen: !!s.game.resolution.fullscreen
      },
      jvmArgs: String(s.game.jvmArgs ?? '').slice(0, 2000),
      javaPath: s.game.javaPath || null
    },
    gameDir: s.gameDir || null,
    advanced: { msaClientId: s.advanced.msaClientId?.trim() || null }
  }
}

export class SettingsService {
  private current: AppSettings

  constructor(
    private readonly store: JsonStore<Partial<AppSettings>>,
    private readonly onChange: (s: AppSettings) => void = () => {}
  ) {
    const raw = store.read() as Partial<AppSettings>
    const res = raw.game?.resolution
    // Older builds saved their 1280 x 720 default into settings.json, which made Minecraft open huge. Treat that untouched value as "not chosen".
    const legacyDefault = !!res && res.width === 1280 && res.height === 720 && !res.fullscreen && raw.game?.resolutionCustom !== true
    const fixed = legacyDefault ? { ...raw, game: { ...raw.game, resolution: DEFAULT_SETTINGS.game.resolution } } : raw
    this.current = sanitizeSettings(mergeSettings(DEFAULT_SETTINGS, fixed))
  }

  get(): AppSettings {
    return this.current
  }

  update(patch: DeepPartial<AppSettings>): AppSettings {
    this.current = sanitizeSettings(mergeSettings(this.current, patch))
    this.store.write(this.current)
    this.onChange(this.current)
    return this.current
  }
}
