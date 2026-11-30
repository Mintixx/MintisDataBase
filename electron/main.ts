import { BrowserWindow, app, session, shell } from 'electron'
import path from 'node:path'
import type { IpcEventName, IpcEvents } from '../shared/ipc'
import { createServices } from './composition'
import { registerIpc } from './ipc'

app.setName('Mintis')
app.setPath('userData', path.join(app.getPath('appData'), 'Mintis'))
process.env.DIST = path.join(__dirname, '../dist')
const isDev = !!process.env.VITE_DEV_SERVER_URL

let win: BrowserWindow | null = null
const getWindow = () => (win && !win.isDestroyed() ? win : null)

function send<E extends IpcEventName>(event: E, payload: IpcEvents[E]): void {
  const w = getWindow()
  if (w && !w.webContents.isDestroyed()) w.webContents.send(event, payload)
}

function createWindow(): BrowserWindow {
  const w = new BrowserWindow({
    // The Play screen is designed on a 1280 x 800 canvas and scales up from there (see App.tsx).
    width: 1280,
    height: 800,
    useContentSize: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    minWidth: 960,
    minHeight: 600,
    show: false,
    backgroundColor: '#0b0b0c',
    title: 'Mintis',
    icon: path.join(__dirname, '../build/icon.png'),
    // Windows/Linux use the launcher's own window controls (see TopBar); macOS keeps its native traffic lights.
    frame: process.platform === 'darwin',
    titleBarStyle: process.platform === 'darwin' ? 'hidden' : 'default',
    trafficLightPosition: { x: 20, y: 22 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  })
  w.once('ready-to-show', () => w.show())
  w.on('maximize', () => send('window:maximized', true))
  w.on('unmaximize', () => send('window:maximized', false))

  // Only ever navigate inside the app; external https links open in the system browser.
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  w.webContents.on('will-navigate', (e, url) => {
    if (!isDev || !url.startsWith(process.env.VITE_DEV_SERVER_URL!)) e.preventDefault()
  })

  if (process.env.VITE_DEV_SERVER_URL) void w.loadURL(process.env.VITE_DEV_SERVER_URL)
  else void w.loadFile(path.join(process.env.DIST!, 'index.html'))
  return w
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const w = getWindow()
    if (w) {
      if (w.isMinimized()) w.restore()
      w.focus()
    }
  })

  void app.whenReady().then(() => {
    // Deny every permission request (camera, geolocation, ...) – the launcher never needs them.
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false))
    const { services, logger } = createServices(getWindow, send)
    registerIpc(services, getWindow, app.getVersion())
    win = createWindow()
    app.on('before-quit', () => {
      services.launch.dispose()
      services.downloads.flush()
      logger.close()
    })
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) win = createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
