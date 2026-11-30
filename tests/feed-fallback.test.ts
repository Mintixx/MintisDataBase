import { describe, expect, it } from 'vitest'
import { loadWithFallback, type FeedStore } from '../shared/feed-fallback'

const memoryStore = (): FeedStore & { data: Map<string, string> } => {
  const data = new Map<string, string>()
  return { data, get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v) }
}
const validate = (v: unknown): string[] => {
  if (!Array.isArray(v)) throw new Error('bad shape')
  return v as string[]
}
const base = { key: 'k', validate, timeoutMs: 1000 }

describe('loadWithFallback', () => {
  it('returns fresh data and stores it', async () => {
    const store = memoryStore()
    expect(await loadWithFallback({ ...base, store, load: async () => ['a'] })).toEqual(['a'])
    expect(store.data.has('k')).toBe(true)
  })

  it('falls back to the last good copy when the request fails', async () => {
    const store = memoryStore()
    await loadWithFallback({ ...base, store, load: async () => ['a'] })
    expect(await loadWithFallback({ ...base, store, load: async () => { throw new Error('offline') } })).toEqual(['a'])
  })

  it('throws the original error when there is no cached copy', async () => {
    await expect(loadWithFallback({ ...base, store: memoryStore(), load: async () => { throw new Error('offline') } })).rejects.toThrow('offline')
  })

  it('ignores a cached copy with the wrong shape', async () => {
    const store = memoryStore()
    store.set('k', JSON.stringify({ value: { nope: true } }))
    await expect(loadWithFallback({ ...base, store, load: async () => { throw new Error('offline') } })).rejects.toThrow('offline')
  })

  it('does not answer an aborted request from the cache', async () => {
    const store = memoryStore()
    await loadWithFallback({ ...base, store, load: async () => ['a'] })
    const controller = new AbortController()
    controller.abort()
    await expect(loadWithFallback({ ...base, store, signal: controller.signal, load: async () => { throw new Error('aborted') } })).rejects.toThrow('aborted')
  })

  it('abandons a request that exceeds the timeout', async () => {
    const store = memoryStore()
    const slow = (signal: AbortSignal) => new Promise<string[]>((_, reject) => signal.addEventListener('abort', () => reject(new Error('timed out'))))
    const keepAlive = setTimeout(() => {}, 1000) // AbortSignal.timeout's own timer is unref'd
    await expect(loadWithFallback({ ...base, timeoutMs: 20, store, load: slow })).rejects.toThrow('timed out')
    clearTimeout(keepAlive)
  })
})
