import { describe, expect, it } from 'vitest'
import { resolveMinecraftUuid, type Fetcher } from '../electron/services/avatars'

describe('Minecraft avatar identities', () => {
  it('resolves a username through Mojang profiles', async () => {
    const calls: string[] = []
    const fetcher: Fetcher = async (url) => {
      calls.push(url)
      return { ok: true, json: async () => ({ id: '069a79f444e94726a5befca90e38aaf5' }), arrayBuffer: async () => new ArrayBuffer(0) }
    }

    await expect(resolveMinecraftUuid('Notch', fetcher)).resolves.toBe('069a79f444e94726a5befca90e38aaf5')
    expect(calls).toEqual(['https://api.mojang.com/users/profiles/minecraft/Notch'])
  })

  it('accepts UUIDs directly and rejects invalid identities without a lookup', async () => {
    const fetcher: Fetcher = async () => {
      throw new Error('Unexpected profile lookup')
    }

    await expect(resolveMinecraftUuid('069a79f444e94726a5befca90e38aaf5', fetcher)).resolves.toBe('069a79f444e94726a5befca90e38aaf5')
    await expect(resolveMinecraftUuid('not a player', fetcher)).resolves.toBeNull()
  })
})
