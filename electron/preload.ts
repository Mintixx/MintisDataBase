import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC_CHANNELS, IPC_EVENTS, type IpcChannel, type IpcEventName, type MintisApi } from '../shared/ipc'

const channels = new Set<string>(IPC_CHANNELS)
const events = new Set<string>(IPC_EVENTS)

/** The renderer only gets two functions, and both are restricted to the channels declared in shared/ipc.ts. */
const api: MintisApi = {
  invoke: (channel: IpcChannel, ...args: unknown[]) => {
    if (!channels.has(channel)) return Promise.reject(new Error(`Blocked IPC channel: ${channel}`))
    return ipcRenderer.invoke(channel, ...args) as never
  },
  on: (event: IpcEventName, listener: (payload: unknown) => void) => {
    if (!events.has(event)) throw new Error(`Blocked IPC event: ${event}`)
    const handler = (_e: IpcRendererEvent, payload: unknown) => listener(payload)
    ipcRenderer.on(event, handler)
    return () => ipcRenderer.removeListener(event, handler)
  }
} as MintisApi

contextBridge.exposeInMainWorld('mintis', api)
