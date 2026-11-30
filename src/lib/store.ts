import { signal, effect } from '@preact/signals'
import type { AccountSummary, AppPage, AppSettings, DownloadTask, GameState, Instance, ServerStatus, SystemInfo, UpdateStatus, WardrobeState } from '../../shared/types'
import { PARTNER_SERVERS, type PartnerServer } from '../../shared/partners'
import { api, errorMessage } from './api'
import { inkFor } from './format'

export const settings = signal<AppSettings | null>(null)
export const accounts = signal<AccountSummary[]>([])
export const instances = signal<Instance[]>([])
export const game = signal<GameState>({ instanceId: null, phase: 'idle', message: '', progress: null, speed: null, exitCode: null })
export const downloads = signal<DownloadTask[]>([])
export const updater = signal<UpdateStatus>({ state: 'idle', version: null, progress: null, message: '' })
export const system = signal<SystemInfo | null>(null)
export const ready = signal(false)
export const partnerServers = signal<ReadonlyArray<PartnerServer>>(PARTNER_SERVERS)

export interface Route {
  page: AppPage
  instanceId?: string
  /** Optional sub-view to open: an instance tab (library) or a settings section. */
  section?: string
}
export const route = signal<Route>({ page: 'home' })
export const selectedInstanceId = signal<string | null>(localStorage.getItem('selectedInstance'))

export function navigate(page: AppPage, instanceId?: string, section?: string): void {
  if (page === 'settings') {
    openSettings(section)
    return
  }
  projectModal.value = null // a project page never outlives the page it was opened from
  route.value = { page, instanceId, section }
}

/** Project shown in the full-page project view (ProjectPage), on top of whichever page opened it. */
/** Command palette (Ctrl/⌘ K). */
export const paletteOpen = signal(false)
export const projectModal = signal<string | null>(null)
export const openProject = (id: string) => (projectModal.value = id)
export const settingsOpen = signal(false)
export const settingsSection = signal('general')
export function openSettings(section = 'general'): void {
  projectModal.value = null
  settingsSection.value = section
  settingsOpen.value = true
}
/** Instance that Discover installs content into. */
export const discoverTarget = signal<string | null>(null)

export const createInstanceOpen = signal(false)
export const openCreateInstance = () => (createInstanceOpen.value = true)

export const activeAccount = () => accounts.value.find((a) => a.active) ?? null
export const selectedInstance = () => instances.value.find((i) => i.id === selectedInstanceId.value) ?? instances.value[0] ?? null

export function selectInstance(id: string): void {
  selectedInstanceId.value = id
  localStorage.setItem('selectedInstance', id)
}

// ---------- toasts ----------
export interface Toast {
  id: number
  kind: 'info' | 'success' | 'error'
  text: string
}
export const toasts = signal<Toast[]>([])

let toastId = 0
export function toast(kind: Toast['kind'], text: string, ms = 5000): void {
  const id = ++toastId
  toasts.value = [...toasts.value, { id, kind, text }]
  setTimeout(() => (toasts.value = toasts.value.filter((t) => t.id !== id)), ms)
}

/** Runs an async action and reports failures as an error toast. Returns `undefined` on failure. */
export async function attempt<T>(fn: () => Promise<T>, failPrefix?: string): Promise<T | undefined> {
  try {
    return await fn()
  } catch (err) {
    toast('error', failPrefix ? `${failPrefix}: ${errorMessage(err)}` : errorMessage(err))
    return undefined
  }
}

export async function loadPartnerServers(force = false): Promise<void> {
  const result = await attempt(() => api.invoke('servers:partners', force), 'Could not load partnered servers')
  if (!result) return
  partnerServers.value = result.servers
  if (result.warning) toast('info', result.warning, 10_000)
}

// ---------- actions ----------
export async function refreshInstances(): Promise<void> {
  instances.value = await api.invoke('instances:list')
  if (!instances.value.some((i) => i.id === selectedInstanceId.value) && instances.value[0]) selectInstance(instances.value[0].id)
}

export async function updateSettings(patch: Parameters<typeof api.invoke<'settings:update'>>[1]): Promise<void> {
  settings.value = await api.invoke('settings:update', patch)
}

export async function play(instanceId: string, joinServer?: string): Promise<void> {
  if (!activeAccount()) {
    toast('error', 'Sign in with a Microsoft account to play.')
    return
  }
  selectInstance(instanceId)
  await attempt(() => api.invoke('game:launch', instanceId, joinServer))
}

/** Launches the selected profile (or the first one) and joins `host` as soon as the game has loaded. */
export async function playOnServer(host: string): Promise<void> {
  const inst = selectedInstance() ?? instances.value[0]
  if (!inst) {
    toast('info', 'Create a profile first, then you can join servers with one click.')
    openCreateInstance()
    return
  }
  if (isBusy()) {
    toast('info', 'A game is already running or being prepared.')
    return
  }
  toast('info', `Launching ${inst.name} and joining ${host}…`)
  await play(inst.id, host)
}

export const isBusy = () => ['preparing', 'downloading', 'loader', 'java', 'assets', 'natives', 'patching', 'launching', 'running'].includes(game.value.phase)

/** Startup check: silent on every failure and when up to date; one existing-style toast when a new version exists. */
async function checkForUpdateQuietly(): Promise<void> {
  try {
    const status = await api.invoke('updater:check')
    updater.value = status
    if (status.state === 'available') toast('info', `Mintis ${status.version} is available. Open Settings to update.`, 8000)
  } catch {
    /* the Settings page still offers a manual check */
  }
}

// ---------- bootstrap ----------
export async function initStore(): Promise<void> {
  api.on('settings:changed', (s) => (settings.value = s))
  api.on('accounts:changed', (a) => (accounts.value = a))
  api.on('downloads:update', (d) => (downloads.value = d))
  api.on('updater:status', (u) => (updater.value = u))
  api.on('game:state', (s) => {
    const was = game.value.phase
    game.value = s
    if (s.phase === 'closed' || (s.phase === 'error' && was !== 'error')) void refreshInstances()
  })

  const [s, a, i, g, d, u, sys] = await Promise.all([
    api.invoke('settings:get'),
    api.invoke('accounts:list'),
    api.invoke('instances:list'),
    api.invoke('game:state'),
    api.invoke('downloads:list'),
    api.invoke('updater:status'),
    api.invoke('app:system')
  ])
  settings.value = s
  accounts.value = a
  instances.value = i
  game.value = g
  downloads.value = d
  updater.value = u
  system.value = sys
  if (!instances.value.some((x) => x.id === selectedInstanceId.value) && i[0]) selectInstance(i[0].id)
  route.value = { page: s.launcher.startPage }
  ready.value = true
  void checkForUpdateQuietly()
  void loadPartnerServers()

  // the wardrobe follows the active account
  effect(() => {
    const key = accounts.value.find((a) => a.active)?.id ?? 'guest'
    api.invoke('wardrobe:get', key).then((w) => (wardrobe.value = w)).catch(() => {})
  })
  startServerPolling()

  // keep CSS variables in sync with settings
  effect(() => {
    const st = settings.value
    if (!st) return
    const root = document.documentElement
    root.style.setProperty('--accent', st.appearance.accent)
    root.style.setProperty('--accent-ink', inkFor(st.appearance.accent))
    root.dataset.theme = st.appearance.theme
    root.dataset.reduceMotion = String(st.appearance.reduceMotion)
  })
}

/** Installs a mod/resource pack/shader into an instance and reports the outcome. */
export async function installContent(instanceId: string, projectId: string, versionId: string | null = null): Promise<boolean> {
  const res = await attempt(() => api.invoke('content:install', instanceId, projectId, versionId), 'Install failed')
  if (!res) return false
  if (res.installed.length) toast('success', `Installed ${res.installed.length} file${res.installed.length === 1 ? '' : 's'}`)
  res.warnings.forEach((w) => toast('info', w))
  contentVersion.value++
  return res.installed.length > 0
}

/** Bumped whenever instance content changes so lists refresh. */
export const contentVersion = signal(0)

export async function installModpack(projectId: string, versionId: string | null = null): Promise<Instance | undefined> {
  toast('info', 'Installing modpack… follow progress in Downloads.')
  const inst = await attempt(() => api.invoke('modpack:install', projectId, versionId), 'Modpack install failed')
  if (inst) {
    await refreshInstances()
    selectInstance(inst.id)
    toast('success', `“${inst.name}” is ready`)
  }
  return inst
}

// ---------- partnered servers (live player counts, refreshed every 60 s) ----------
export const serverStatus = signal<ServerStatus[] | null>(null)
let serverTimer: ReturnType<typeof setInterval> | null = null

export function startServerPolling(): void {
  if (serverTimer) return
  const tick = async () => {
    try {
      serverStatus.value = await api.invoke('servers:status')
    } catch {
      /* keep the previous values - the UI never flickers to 0 */
    }
  }
  void tick()
  serverTimer = setInterval(tick, 60_000)
}

// ---------- wardrobe ----------
export const wardrobe = signal<WardrobeState>({ slots: [null, null, null], active: null })
export const openWardrobe = () => navigate('wardrobe')
/** Wardrobe slots are stored per account; `guest` when nobody is signed in. */
export const wardrobeKey = () => activeAccount()?.id ?? 'guest'
