import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { Account } from 'eml-lib'
import { AccountError, AccountService, type AuthBackend } from '../electron/services/accounts'
import { SecureVault, type Cipher } from '../electron/core/secure-vault'
import { tmpDir } from './helpers'

const cipher = (available = true): Cipher => ({
  isAvailable: () => available,
  backend: () => 'test',
  encrypt: (s) => Buffer.from(Buffer.from(s).toString('base64')),
  decrypt: (b) => Buffer.from(b.toString(), 'base64').toString()
})
const acc = (uuid: string, token = `tok-${uuid}-abcdefgh`): Account => ({ name: `P-${uuid}`, uuid, accessToken: token, clientToken: 'c', refreshToken: `r-${uuid}-abcdefgh`, meta: { online: true, type: 'msa' } })

function setup(opts: { available?: boolean; backend?: Partial<AuthBackend> } = {}) {
  const dir = tmpDir()
  const file = path.join(dir, 'accounts.enc')
  const queue = [acc('a'), acc('b')]
  const backend: AuthBackend = {
    login: async () => queue.shift()!,
    validate: async () => true,
    refresh: async (a) => ({ ...a, accessToken: 'refreshed-token-xyz' }),
    ...opts.backend
  }
  const make = () => new AccountService(new SecureVault(file, cipher(opts.available ?? true)), backend)
  return { file, make, svc: make() }
}

describe('AccountService', () => {
  it('supports multiple accounts and switching', async () => {
    const { svc } = setup()
    await svc.login()
    const list = await svc.login()
    expect(list.map((a) => a.id)).toEqual(['a', 'b'])
    expect(list.find((a) => a.active)?.id).toBe('b')
    expect(svc.switch('a').find((a) => a.active)?.id).toBe('a')
    expect(() => svc.switch('zzz')).toThrow(AccountError)
  })

  it('persists across restarts without exposing tokens on disk', async () => {
    const { svc, make, file } = setup()
    await svc.login()
    expect(fs.readFileSync(file, 'utf8')).not.toContain('tok-a-abcdefgh')
    expect(fs.readFileSync(file, 'utf8')).not.toContain('r-a-abcdefgh')
    expect(make().list()).toHaveLength(1)
  })

  it('keeps accounts in memory only when encryption is unavailable', async () => {
    const { svc, file } = setup({ available: false })
    const list = await svc.login()
    expect(list[0].persisted).toBe(false)
    expect(fs.existsSync(file)).toBe(false)
  })

  it('removing the active account falls back to another one', async () => {
    const { svc } = setup()
    await svc.login()
    await svc.login()
    const list = svc.remove('b')
    expect(list).toHaveLength(1)
    expect(list[0].active).toBe(true)
    expect(svc.remove('a')).toEqual([])
    expect(svc.activeId()).toBeNull()
  })

  it('refreshes an invalid session and persists the new token', async () => {
    const validate = vi.fn().mockResolvedValue(false)
    const { svc, make } = setup({ backend: { validate } })
    await svc.login()
    expect((await svc.getLaunchAccount()).accessToken).toBe('refreshed-token-xyz')
    expect((await make().getLaunchAccount()).accessToken).toBe('refreshed-token-xyz')
  })

  it('reports an expired session when refresh fails', async () => {
    const { svc } = setup({ backend: { validate: async () => false, refresh: async () => { throw new Error('nope') } } })
    await svc.login()
    await expect(svc.getLaunchAccount()).rejects.toMatchObject({ code: 'SESSION_EXPIRED' })
  })

  it('reports no account', async () => {
    const { svc } = setup()
    await expect(svc.getLaunchAccount()).rejects.toMatchObject({ code: 'NO_ACCOUNT' })
  })

  it('wraps sign-in failures and leaves state untouched', async () => {
    const { svc } = setup({ backend: { login: async () => { throw new Error('closed window') } } })
    await expect(svc.login()).rejects.toMatchObject({ code: 'LOGIN_FAILED' })
    expect(svc.list()).toEqual([])
  })
})
