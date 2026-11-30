import type { ContentService } from './content'
import type { ModpackService } from './mrpack'
import type { ModrinthClient } from './modrinth'
import type { AccountService } from './accounts'
import type { AvatarService } from './avatars'
import type { DownloadRegistry } from './downloads'
import type { InstanceService } from './instances'
import type { LaunchService } from './launch'
import type { SettingsService } from './settings'
import type { ServerService } from './servers'
import type { SkinService } from './skins'
import type { WardrobeService } from './wardrobe'
import type { UpdaterService } from './updater'
import type { VersionService } from './versions'
import type { JavaInstall } from '../../shared/types'
import type { ScopedLogger } from '../core/logger'

/** Everything the IPC layer needs. Built once in composition.ts. */
export interface Services {
  log: ScopedLogger
  settings: SettingsService
  accounts: AccountService
  instances: InstanceService
  versions: VersionService
  launch: LaunchService
  downloads: DownloadRegistry
  skins: SkinService
  wardrobe: WardrobeService
  servers: ServerService
  modrinth: ModrinthClient
  content: ContentService
  modpacks: ModpackService
  avatars: AvatarService
  updater: UpdaterService
  clientJar(): string | null
  gameRoot(): string
  detectJava(): Promise<JavaInstall[]>
}
