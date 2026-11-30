import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { JsonStore } from '../electron/core/json-store'
import { SecureVault, type Cipher } from '../electron/core/secure-vault'
import { defaultGameDirBase, isInside, resolveGameRoot } from '../electron/core/paths'
import { tmpDir } from './helpers'

describe('JsonStore', () => {
  it('returns defaults when missing and round-trips values', () => {
    const file = path.join(tmpDir(), 'a', 'x.json')
    const store = new JsonStore(file, () => ({ n: 0 }))
    expect(store.read()).toEqual({ n: 0 })
    store.write({ n: 5 })
    expect(store.read()).toEqual({ n: 5 })
    expect(fs.readdirSync(path.dirname(file))).toEqual(['x.json']) // no temp file left behind
  })

  it('quarantines a corrupt file instead of deleting it', () => {
    const dir = tmpDir()
    const file = path.join(dir, 'x.json')
    fs.writeFileSync(file, '{not json')
    expect(new JsonStore(file, () => ({ ok: true })).read()).toEqual({ ok: true })
    expect(fs.readdirSync(dir).some((f) => f.startsWith('x.json.corrupt-'))).toBe(true)
  })
})

const fakeCipher = (available: boolean): Cipher => ({
  isAvailable: () => available,
  backend: () => 'fake',
  encrypt: (s) => Buffer.from(s, 'utf8').reverse(),
  decrypt: (b) => Buffer.from(b).reverse().toString('utf8')
})

describe('SecureVault', () => {
  it('stores data encrypted – the token never appears in plaintext on disk', () => {
    const file = path.join(tmpDir(), 'v.enc')
    const vault = new SecureVault(file, fakeCipher(true))
    expect(vault.save({ accessToken: 'SECRET-TOKEN-123' })).toBe(true)
    expect(fs.readFileSync(file, 'utf8')).not.toContain('SECRET-TOKEN-123')
    expect(vault.load<{ accessToken: string }>()?.accessToken).toBe('SECRET-TOKEN-123')
  })

  it('refuses to write anything when encryption is unavailable', () => {
    const file = path.join(tmpDir(), 'v.enc')
    const vault = new SecureVault(file, fakeCipher(false))
    expect(vault.save({ accessToken: 'x' })).toBe(false)
    expect(fs.existsSync(file)).toBe(false)
    expect(vault.load()).toBeNull()
  })

  it('returns null for a tampered file', () => {
    const file = path.join(tmpDir(), 'v.enc')
    fs.writeFileSync(file, 'garbage')
    expect(new SecureVault(file, fakeCipher(true)).load()).toBeNull()
  })
})

describe('paths', () => {
  it('matches eml-lib folder conventions per platform', () => {
    expect(resolveGameRoot('/data', 'linux')).toBe(path.join('/data', '.mintis'))
    expect(resolveGameRoot('/data', 'darwin')).toBe(path.join('/data', 'mintis'))
    expect(defaultGameDirBase('win32', { APPDATA: 'C:\\Users\\a\\AppData\\Roaming' })).toBe('C:\\Users\\a\\AppData\\Roaming')
    expect(defaultGameDirBase('linux', { HOME: '/home/a' })).toBe('/home/a')
  })

  it('isInside rejects traversal and the parent itself', () => {
    expect(isInside('/a/b', '/a/b/c')).toBe(true)
    expect(isInside('/a/b', '/a/b')).toBe(false)
    expect(isInside('/a/b', '/a/b/../c')).toBe(false)
    expect(isInside('/a/b', '/a/bc')).toBe(false)
  })
})
