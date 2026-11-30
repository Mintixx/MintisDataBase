/**
 * Loads a remote feed with a timeout and keeps the last good copy, so an offline or broken
 * feed shows the previous content instead of an error. Pure (no DOM, no Electron) so it can be unit tested.
 */

export interface FeedStore {
  get(key: string): string | null
  set(key: string, value: string): void
}

export interface FeedLoadOptions<T> {
  /** storage key for the last good copy */
  key: string
  /** fetches and validates the feed; must honour the signal */
  load: (signal: AbortSignal) => Promise<T>
  /** re-validates a cached copy; must throw if the shape is wrong */
  validate: (value: unknown) => T
  store: FeedStore
  timeoutMs: number
  /** caller's own signal (e.g. component unmount); an abort is never answered from the cache */
  signal?: AbortSignal
}

function readCache<T>(options: FeedLoadOptions<T>): { value: T } | null {
  try {
    const raw = options.store.get(options.key)
    if (!raw) return null
    const entry = JSON.parse(raw) as { value?: unknown }
    return { value: options.validate(entry.value) }
  } catch {
    return null
  }
}

export async function loadWithFallback<T>(options: FeedLoadOptions<T>): Promise<T> {
  const timeout = AbortSignal.timeout(options.timeoutMs)
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout
  try {
    const value = await options.load(signal)
    try {
      options.store.set(options.key, JSON.stringify({ savedAt: Date.now(), value }))
    } catch {
      /* storage full or unavailable: the feed just won't be available offline */
    }
    return value
  } catch (error) {
    if (options.signal?.aborted) throw error
    const cached = readCache(options)
    if (cached) return cached.value
    throw error
  }
}
