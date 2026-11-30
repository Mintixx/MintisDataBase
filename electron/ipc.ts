import { dialog, ipcMain, shell, type BrowserWindow } from 'electron'
import fs from 'node:fs'
import { IPC_CHANNELS, type IpcChannel, type IpcContract } from '../shared/ipc'
import type { Services } from './services'
import { loaderFilter } from './services/modrinth'
import { clientModInfo, installClientMod } from './services/client-mod'
import { defaultGameDirBase } from './core/paths'
import os from 'node:os'

type Handler<C extends IpcChannel> = (...args: IpcContract[C]['args']) => IpcContract[C]['result'] | Promise<IpcContract[C]['result']>
type HandlerMap = { [C in IpcChannel]: Handler<C> }

const SAFE_URL = /^https:\/\//

export function registerIpc(s: Services, getWindow: () => BrowserWindow | null, appVersion: string): void {
  /** Mods must not change underneath a running game. */
  const assertIdle = (instanceId: string) => {
    if (s.launch.isBusy() && s.launch.getState().instanceId === instanceId) throw new Error('Close Minecraft before changing this instance’s content.')
  }

  const handlers: HandlerMap = {
    'app:system': () => ({
      totalMemoryMb: Math.round(os.totalmem() / 1048576),
      freeMemoryMb: Math.round(os.freemem() / 1048576),
      cpuCores: os.cpus().length,
      platform: process.platform,
      arch: process.arch,
      appVersion,
      defaultGameDir: defaultGameDirBase(),
      gameRoot: s.gameRoot()
    }),
    'app:openPath': async (p) => {
      if (typeof p === 'string' && fs.existsSync(p)) await shell.openPath(p)
    },
    'app:openExternal': async (url) => {
      if (typeof url === 'string' && SAFE_URL.test(url)) await shell.openExternal(url)
    },
    'app:pickFolder': async (title) => {
      const win = getWindow()
      const r = await (win ? dialog.showOpenDialog(win, { title, properties: ['openDirectory', 'createDirectory'] }) : dialog.showOpenDialog({ title, properties: ['openDirectory'] }))
      return r.canceled ? null : (r.filePaths[0] ?? null)
    },
    'app:pickFile': async (title) => {
      const win = getWindow()
      const r = await (win ? dialog.showOpenDialog(win, { title, properties: ['openFile'] }) : dialog.showOpenDialog({ title, properties: ['openFile'] }))
      return r.canceled ? null : (r.filePaths[0] ?? null)
    },

    'window:minimize': () => getWindow()?.minimize(),
    'window:toggleMaximize': () => {
      const w = getWindow()
      if (!w) return false
      if (w.isMaximized()) w.unmaximize()
      else w.maximize()
      return w.isMaximized()
    },
    'window:close': () => getWindow()?.close(),
    'window:isMaximized': () => getWindow()?.isMaximized() ?? false,

    'settings:get': () => s.settings.get(),
    'settings:update': (patch) => s.settings.update(patch),

    'accounts:list': () => s.accounts.list(),
    'accounts:login': () => s.accounts.login(),
    'accounts:switch': (id) => s.accounts.switch(id),
    'accounts:remove': (id) => s.accounts.remove(id),
    'accounts:skin': (id) => s.avatars.skinDataUrl(id),
    'accounts:security': () => s.accounts.security(),

    'instances:list': () => s.instances.list(),
    'instances:create': (d) => s.instances.create(d),
    'instances:update': (id, patch) => s.instances.update(id, patch),
    'instances:duplicate': (id) => s.instances.duplicate(id),
    'instances:delete': async (id) => {
      if (s.launch.isBusy() && s.launch.getState().instanceId === id) throw new Error('Close the game before deleting this instance.')
      await s.instances.delete(id)
    },
    'instances:openFolder': async (id) => {
      await shell.openPath(s.instances.dir(id))
    },
    'instances:folder': (id) => s.instances.dir(id),

    'versions:minecraft': () => s.versions.minecraft(),
    'versions:loader': (loader, mc) => s.versions.loader(loader, mc),
    'versions:patchNotes': () => s.versions.patchNotes(),
    'java:detect': () => s.detectJava(),

    'game:launch': (id, join) => s.launch.launch(id, join),
    'game:cancel': () => s.launch.cancel(),
    'game:state': () => s.launch.getState(),
    'game:logs': (id) => s.launch.getLogs(id),

    'modrinth:search': (q) => s.modrinth.search(q),
    'modrinth:categories': () => s.modrinth.categories(),
    'modrinth:project': (id) => s.modrinth.project(id),
    'modrinth:members': (id) => s.modrinth.members(id),
    'modrinth:versions': async (id, f) => {
      const project = await s.modrinth.project(id)
      return s.modrinth.versions(id, { mcVersion: f.mcVersion, loaders: f.loader ? loaderFilter(f.loader, project.projectType) : null })
    },
    'content:list': (id, kind) => s.content.list(id, kind),
    'content:install': (id, project, version) => (assertIdle(id), s.content.install(id, project, version)),
    'content:toggle': (id, kind, files, on) => (assertIdle(id), s.content.toggle(id, kind, files, on)),
    'content:remove': (id, kind, files) => (assertIdle(id), s.content.remove(id, kind, files)),
    'content:updates': (id) => s.content.updates(id),
    'content:update': (id, files) => (assertIdle(id), s.content.update(id, files)),
    'modpack:install': (project, version) => s.modpacks.installFromModrinth(project, version),
    'modpack:import': async () => {
      const win = getWindow()
      const opts = { title: 'Import modpack', properties: ['openFile' as const], filters: [{ name: 'Modrinth modpack', extensions: ['mrpack'] }] }
      const r = await (win ? dialog.showOpenDialog(win, opts) : dialog.showOpenDialog(opts))
      return r.canceled || !r.filePaths[0] ? null : s.modpacks.importFile(r.filePaths[0])
    },
    'modpack:export': async (id) => {
      const win = getWindow()
      const name = s.instances.get(id).name.replace(/[^\w.-]+/g, '_')
      const opts = { title: 'Export modpack', defaultPath: `${name}.mrpack`, filters: [{ name: 'Modrinth modpack', extensions: ['mrpack'] }] }
      const r = await (win ? dialog.showSaveDialog(win, opts) : dialog.showSaveDialog(opts))
      if (r.canceled || !r.filePath) return null
      fs.writeFileSync(r.filePath, await s.modpacks.export(id))
      return r.filePath
    },

    'client:info': (id) => clientModInfo(s.instances.get(id), s.instances.dir(id), s.clientJar()),
    'client:install': (id) => (assertIdle(id), installClientMod(s.instances.get(id), s.instances.dir(id), s.clientJar())),

    'skins:list': () => s.skins.list(),
    'skins:apply': (src, variant) => s.skins.apply(src, variant),
    'skins:remove': (id) => s.skins.remove(id),
    'skins:cape': (id) => s.skins.setCape(id),
    'skins:pickImage': async () => {
      const win = getWindow()
      const opts = { title: 'Choose a skin (PNG)', properties: ['openFile' as const], filters: [{ name: 'PNG image', extensions: ['png'] }] }
      const r = await (win ? dialog.showOpenDialog(win, opts) : dialog.showOpenDialog(opts))
      if (r.canceled || !r.filePaths[0]) return null
      const buf = fs.readFileSync(r.filePaths[0])
      if (buf.length > 1024 * 1024) throw new Error('That image is too large for a skin.')
      return `data:image/png;base64,${buf.toString('base64')}`
    },

    'wardrobe:get': (key) => s.wardrobe.get(key),
    'wardrobe:set': (key, slot, dataUrl, variant) => s.wardrobe.set(key, slot, dataUrl, variant),
    'wardrobe:remove': (key, slot) => s.wardrobe.remove(key, slot),
    'wardrobe:activate': (key, slot) => s.wardrobe.activate(key, slot),
    'servers:status': () => s.servers.status(),
    'servers:partners': (force) => s.servers.partners(force),
    'servers:lookup': (servers) => s.servers.lookup(servers),

    'updater:status': () => s.updater.getStatus(),
    'updater:check': () => s.updater.check(),
    'updater:download': () => s.updater.download(),
    'updater:install': () => s.updater.install(),

    'downloads:list': () => s.downloads.list(),
    'downloads:clearFinished': () => s.downloads.clearFinished()
  }

  for (const channel of IPC_CHANNELS) {
    ipcMain.handle(channel, async (_e, ...args: unknown[]) => {
      try {
        return await (handlers[channel] as (...a: unknown[]) => unknown)(...args)
      } catch (err) {
        s.log.error(`IPC ${channel} failed`, err)
        throw err
      }
    })
  }
}
