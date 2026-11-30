import type { MintisApi } from '../../shared/ipc'

declare global {
  interface Window {
    mintis: MintisApi
  }
}

/** Typed bridge to the main process. See shared/ipc.ts for the full contract. */
export const api: MintisApi = window.mintis

/** Electron wraps errors as "Error invoking remote method 'x': Error: message" – show only the message. */
export function errorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  return raw.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}
