import type {
  CategoryInfo, ClientModInfo, ContentKind, ContentUpdate, InstallResult, InstalledContent, ProjectDetail, ProjectMember, ProjectVersion, SearchQuery, SearchResult,
  AccountSummary, AppSettings, DeepPartial, DownloadTask, GameState, Instance, InstanceUpdate, JavaInstall, QuickPlayServer,
  LoaderType, LoaderVersionEntry, LogLine, McVersionEntry, NewInstance, PatchNote, SecurityStatus, ServerStatus, SkinLibrary, SystemInfo, UpdateStatus, WardrobeState
} from './types'
import type { PartnerServer } from './partners'

/** Request/response channels (renderer -> main). */
export interface IpcContract {
  'app:system': { args: []; result: SystemInfo }
  'app:openPath': { args: [path: string]; result: void }
  'app:openExternal': { args: [url: string]; result: void }
  'app:pickFolder': { args: [title: string]; result: string | null }
  'app:pickFile': { args: [title: string]; result: string | null }

  'window:minimize': { args: []; result: void }
  'window:toggleMaximize': { args: []; result: boolean }
  'window:close': { args: []; result: void }
  'window:isMaximized': { args: []; result: boolean }

  'settings:get': { args: []; result: AppSettings }
  'settings:update': { args: [patch: DeepPartial<AppSettings>]; result: AppSettings }

  'accounts:list': { args: []; result: AccountSummary[] }
  'accounts:login': { args: []; result: AccountSummary[] }
  'accounts:switch': { args: [id: string]; result: AccountSummary[] }
  'accounts:remove': { args: [id: string]; result: AccountSummary[] }
  'accounts:skin': { args: [id: string]; result: string | null }
  'accounts:security': { args: []; result: SecurityStatus }

  'instances:list': { args: []; result: Instance[] }
  'instances:create': { args: [data: NewInstance]; result: Instance }
  'instances:update': { args: [id: string, patch: InstanceUpdate]; result: Instance }
  'instances:duplicate': { args: [id: string]; result: Instance }
  'instances:delete': { args: [id: string]; result: void }
  'instances:openFolder': { args: [id: string]; result: void }
  'instances:folder': { args: [id: string]; result: string }

  'versions:minecraft': { args: []; result: McVersionEntry[] }
  'versions:loader': { args: [loader: LoaderType, mcVersion: string]; result: LoaderVersionEntry[] }
  'versions:patchNotes': { args: []; result: PatchNote[] }
  'java:detect': { args: []; result: JavaInstall[] }

  'game:launch': { args: [instanceId: string, joinServer?: string]; result: void }
  'game:cancel': { args: []; result: void }
  'game:state': { args: []; result: GameState }
  'game:logs': { args: [instanceId: string]; result: LogLine[] }

  'modrinth:search': { args: [query: SearchQuery]; result: SearchResult }
  'modrinth:categories': { args: []; result: CategoryInfo[] }
  'modrinth:project': { args: [id: string]; result: ProjectDetail }
  'modrinth:members': { args: [id: string]; result: ProjectMember[] }
  'modrinth:versions': { args: [id: string, filter: { mcVersion: string | null; loader: LoaderType | null }]; result: ProjectVersion[] }
  'content:list': { args: [instanceId: string, kind: ContentKind]; result: InstalledContent[] }
  'content:install': { args: [instanceId: string, projectId: string, versionId: string | null]; result: InstallResult }
  'content:toggle': { args: [instanceId: string, kind: ContentKind, filenames: string[], enabled: boolean]; result: void }
  'content:remove': { args: [instanceId: string, kind: ContentKind, filenames: string[]]; result: void }
  'content:updates': { args: [instanceId: string]; result: ContentUpdate[] }
  'content:update': { args: [instanceId: string, filenames: string[]]; result: InstallResult }
  'modpack:install': { args: [projectId: string, versionId: string | null]; result: Instance }
  'modpack:import': { args: []; result: Instance | null }
  'modpack:export': { args: [instanceId: string]; result: string | null }

  'client:info': { args: [instanceId: string]; result: ClientModInfo }
  'client:install': { args: [instanceId: string]; result: void }

  'skins:list': { args: []; result: SkinLibrary }
  'skins:apply': { args: [source: string, variant: 'classic' | 'slim']; result: SkinLibrary }
  'skins:remove': { args: [id: string]; result: SkinLibrary }
  'skins:cape': { args: [id: string | null]; result: SkinLibrary }
  'skins:pickImage': { args: []; result: string | null }

  'wardrobe:get': { args: [key: string]; result: WardrobeState }
  'wardrobe:set': { args: [key: string, slot: number, dataUrl: string, variant: 'classic' | 'slim']; result: WardrobeState }
  'wardrobe:remove': { args: [key: string, slot: number]; result: WardrobeState }
  'wardrobe:activate': { args: [key: string, slot: number | 'steve' | 'alex' | null]; result: WardrobeState }

  'servers:status': { args: []; result: ServerStatus[] }
  'servers:partners': { args: [force?: boolean]; result: { servers: PartnerServer[]; warning: string | null } }
  'servers:lookup': { args: [servers: QuickPlayServer[]]; result: ServerStatus[] }

  'updater:status': { args: []; result: UpdateStatus }
  'updater:check': { args: []; result: UpdateStatus }
  'updater:download': { args: []; result: void }
  'updater:install': { args: []; result: void }

  'downloads:list': { args: []; result: DownloadTask[] }
  'downloads:clearFinished': { args: []; result: void }
}

/** Push events (main -> renderer). */
export interface IpcEvents {
  'game:state': GameState
  'game:log': LogLine
  'downloads:update': DownloadTask[]
  'accounts:changed': AccountSummary[]
  'settings:changed': AppSettings
  'updater:status': UpdateStatus
  'window:maximized': boolean
}

export type IpcChannel = keyof IpcContract
export type IpcEventName = keyof IpcEvents

export const IPC_CHANNELS: readonly IpcChannel[] = [
  'app:system', 'app:openPath', 'app:openExternal', 'app:pickFolder', 'app:pickFile',
  'window:minimize', 'window:toggleMaximize', 'window:close', 'window:isMaximized',
  'settings:get', 'settings:update',
  'accounts:list', 'accounts:login', 'accounts:switch', 'accounts:remove', 'accounts:skin', 'accounts:security',
  'instances:list', 'instances:create', 'instances:update', 'instances:duplicate', 'instances:delete',
  'instances:openFolder', 'instances:folder',
  'versions:minecraft', 'versions:loader', 'versions:patchNotes', 'java:detect',
  'game:launch', 'game:cancel', 'game:state', 'game:logs',
  'modrinth:search', 'modrinth:categories', 'modrinth:project', 'modrinth:members', 'modrinth:versions',
  'content:list', 'content:install', 'content:toggle', 'content:remove', 'content:updates', 'content:update',
  'modpack:install', 'modpack:import', 'modpack:export',
  'client:info', 'client:install',
  'skins:list', 'skins:apply', 'skins:remove', 'skins:cape', 'skins:pickImage',
  'wardrobe:get', 'wardrobe:set', 'wardrobe:remove', 'wardrobe:activate', 'servers:status', 'servers:partners', 'servers:lookup',
  'updater:status', 'updater:check', 'updater:download', 'updater:install',
  'downloads:list', 'downloads:clearFinished'
]

export const IPC_EVENTS: readonly IpcEventName[] = [
  'game:state', 'game:log', 'downloads:update', 'accounts:changed', 'settings:changed', 'updater:status', 'window:maximized'
]

export interface MintisApi {
  invoke<C extends IpcChannel>(channel: C, ...args: IpcContract[C]['args']): Promise<IpcContract[C]['result']>
  on<E extends IpcEventName>(event: E, listener: (payload: IpcEvents[E]) => void): () => void
}
