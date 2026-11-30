/** Types shared by the Electron main process and the renderer. No runtime imports allowed here. */

export type LoaderType = 'vanilla' | 'fabric' | 'quilt' | 'forge' | 'neoforge'
export const LOADERS: readonly LoaderType[] = ['vanilla', 'fabric', 'quilt', 'forge', 'neoforge']

export interface Resolution {
  width: number
  height: number
  fullscreen: boolean
}

export interface MemoryRange {
  min: number
  max: number
}

export interface Instance {
  /** Folder-safe slug; also the directory name. Never changes after creation. */
  id: string
  name: string
  mcVersion: string
  loader: LoaderType
  loaderVersion: string | null
  createdAt: number
  lastPlayedAt: number | null
  playTimeMs: number
  java: { mode: 'auto' | 'custom'; path: string | null }
  /** `null` = use the global default */
  memory: MemoryRange | null
  jvmArgs: string
  gameArgs: string
  /** `null` = use the global default */
  resolution: Resolution | null
  notes: string
  /** Set when the instance was created from a modpack; absent for instances the user built by hand. */
  origin?: 'modpack'
}

export type NewInstance = Pick<Instance, 'name' | 'mcVersion' | 'loader' | 'loaderVersion'> & Partial<Pick<Instance, 'notes' | 'origin'>>

export type InstanceUpdate = Partial<Omit<Instance, 'id' | 'createdAt'>>

export interface DashboardSettings {
  showUpdates: boolean
  showRecent: boolean
  showFeatured: boolean
}

export interface QuickPlayServer {
  name: string
  host: string
}

export interface AppSettings {
  appearance: { accent: string; /** id of a built-in theme (see src/lib/themes.ts) */ theme: string; reduceMotion: boolean; /** file name (without extension) of a bundled hero background, or 'rotate' */ background: string }
  launcher: { onGameLaunch: 'keep' | 'minimize'; startPage: AppPage }
  quickPlay: { servers: QuickPlayServer[] }
  game: { memory: MemoryRange; resolution: Resolution; resolutionCustom: boolean; jvmArgs: string; javaPath: string | null }
  /** Parent folder for the `mintis` data directory (libraries, assets, instances). `null` = OS default. */
  gameDir: string | null
  notifications: { downloadComplete: boolean; gameCrash: boolean }
  dashboard: DashboardSettings
  advanced: { msaClientId: string | null }
  setupComplete: boolean
}

export type AppPage = 'home' | 'library' | 'partners' | 'discover' | 'news' | 'downloads' | 'settings' | 'wardrobe'

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] }

export interface AccountSummary {
  id: string
  name: string
  active: boolean
  /** `false` when tokens could not be persisted (no OS keychain) – the account is lost on restart. */
  persisted: boolean
}

export interface SecurityStatus {
  encryptionAvailable: boolean
  backend: string
}

export type GamePhase =
  | 'idle'
  | 'preparing'
  | 'downloading'
  | 'loader'
  | 'java'
  | 'assets'
  | 'natives'
  | 'patching'
  | 'launching'
  | 'running'
  | 'closed'
  | 'error'

export interface GameState {
  instanceId: string | null
  phase: GamePhase
  message: string
  /** 0..1 while downloading, otherwise `null` */
  progress: number | null
  speed: number | null
  exitCode: number | null
}

export interface LogLine {
  instanceId: string
  ts: number
  text: string
  level: 'info' | 'warn' | 'error'
}

export type DownloadStatus = 'queued' | 'active' | 'done' | 'failed' | 'cancelled'

export interface DownloadTask {
  id: string
  title: string
  subtitle: string
  kind: 'game' | 'mod' | 'modpack' | 'resource'
  status: DownloadStatus
  bytesDone: number
  bytesTotal: number
  /** bytes/second */
  speed: number
  error: string | null
  startedAt: number
  finishedAt: number | null
}

export interface McVersionEntry {
  id: string
  type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha'
  releaseTime: string
}

export interface LoaderVersionEntry {
  version: string
  stable: boolean
}

export interface JavaInstall {
  path: string
  version: string
  major: number
  arch: string
  source: 'JAVA_HOME' | 'PATH' | 'system'
}

export interface PatchNote {
  id: string
  title: string
  type: 'release' | 'snapshot'
  version: string
  date: string
  imageUrl: string | null
  summary: string
}

export interface SystemInfo {
  totalMemoryMb: number
  freeMemoryMb: number
  cpuCores: number
  platform: 'win32' | 'darwin' | 'linux' | (string & {})
  arch: string
  appVersion: string
  defaultGameDir: string
  gameRoot: string
}

export interface SkinEntry {
  id: string
  url: string
  state: 'active' | 'inactive'
  variant: 'classic' | 'slim'
}

export interface CapeEntry {
  id: string
  url: string
  state: 'active' | 'inactive'
  alias: string
}

export interface SkinLibrary {
  skins: SkinEntry[]
  capes: CapeEntry[]
}

export interface UpdateStatus {
  state: 'idle' | 'unavailable' | 'checking' | 'available' | 'downloading' | 'ready' | 'error'
  version: string | null
  progress: number | null
  message: string
}

// ---------- Modrinth & content ----------

export type ProjectType = 'mod' | 'modpack' | 'resourcepack' | 'shader'
export type ContentKind = 'mod' | 'resourcepack' | 'shader'
export type SortIndex = 'relevance' | 'downloads' | 'follows' | 'newest' | 'updated'

export interface SearchQuery {
  query: string
  projectType: ProjectType
  mcVersion: string | null
  loader: LoaderType | null
  categories: string[]
  sort: SortIndex
  offset: number
  limit: number
}

export interface ProjectHit {
  id: string
  slug: string
  title: string
  description: string
  iconUrl: string | null
  author: string
  downloads: number
  follows: number
  categories: string[]
  projectType: ProjectType
  gameVersions: string[]
  updatedAt: string
}

export interface SearchResult {
  hits: ProjectHit[]
  total: number
}

export interface ProjectDetail extends ProjectHit {
  body: string
  gallery: Array<{ url: string; title: string }>
  loaders: string[]
  license: string | null
  sourceUrl: string | null
  issuesUrl: string | null
  wikiUrl: string | null
  discordUrl: string | null
  clientSide: string
  serverSide: string
  /** ISO timestamps from the project endpoint (empty when Modrinth omits them). */
  published: string
  updated: string
  followers: number
}

/** A person on a project's team (Owner / Member / custom role). */
export interface ProjectMember {
  name: string
  role: string
  avatarUrl: string | null
}

export interface VersionFile {
  url: string
  filename: string
  size: number
  primary: boolean
  sha1: string | null
  sha512: string | null
}

export interface VersionDependency {
  projectId: string | null
  versionId: string | null
  type: 'required' | 'optional' | 'incompatible' | 'embedded'
}

export interface ProjectVersion {
  id: string
  projectId: string
  name: string
  versionNumber: string
  channel: 'release' | 'beta' | 'alpha'
  gameVersions: string[]
  loaders: string[]
  datePublished: string
  downloads: number
  files: VersionFile[]
  dependencies: VersionDependency[]
}

export interface InstalledContent {
  kind: ContentKind
  filename: string
  enabled: boolean
  name: string
  version: string
  description: string
  iconUrl: string | null
  source: 'modrinth' | 'local'
  projectId: string | null
  versionId: string | null
  size: number
  /** `null` when unknown (not from Modrinth) */
  compatible: boolean | null
}

export interface ContentUpdate {
  filename: string
  name: string
  projectId: string
  currentVersion: string
  newVersionId: string
  newVersionNumber: string
}

export interface InstallResult {
  installed: string[]
  warnings: string[]
}

export interface ClientModInfo {
  installed: boolean
  available: boolean
  /** why it can't be installed, or `null` */
  reason: string | null
}

export interface CategoryInfo {
  name: string
  projectType: ProjectType
  header: string
}

// ---------- partnered servers ----------

export interface ServerStatus {
  host: string
  name: string
  online: boolean
  /** `null` until the first successful lookup */
  players: number | null
  /** `data:image/png;base64,...` favicon, or `null` (the UI falls back to a bundled tile) */
  icon: string | null
  /** first line of the server list message (MOTD) as plain text, or `null` until known */
  motd: string | null
  /** epoch ms of the last successful lookup */
  checkedAt: number | null
}

// ---------- wardrobe (three local skin slots and built-in defaults) ----------

export interface WardrobeSlot {
  /** `data:image/png;base64,...` (64x64, <= 25 KB) */
  dataUrl: string
  variant: 'classic' | 'slim'
}

export interface WardrobeState {
  slots: [WardrobeSlot | null, WardrobeSlot | null, WardrobeSlot | null]
  /** Active local slot, built-in default, or `null` when the account's own skin is used. */
  active: number | 'steve' | 'alex' | null
}
