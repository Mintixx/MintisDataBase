import type { Account } from 'eml-lib'
import type { AccountSummary, SecurityStatus } from '../../shared/types'
import type { SecureVault } from '../core/secure-vault'

export interface AuthBackend {
  /** Opens the official Microsoft sign-in window and resolves with a Minecraft account. */
  login(): Promise<Account>
  validate(account: Account): Promise<boolean>
  refresh(account: Account): Promise<Account>
}

interface Stored {
  version: 1
  activeId: string | null
  accounts: Account[]
}

export class AccountError extends Error {
  constructor(
    message: string,
    readonly code: 'NO_ACCOUNT' | 'SESSION_EXPIRED' | 'LOGIN_FAILED'
  ) {
    super(message)
  }
}

/**
 * Multi-account manager. Tokens live only in the main process and are persisted exclusively through the
 * encrypted vault. If the OS cannot encrypt, accounts stay in memory for the current session only.
 */
export class AccountService {
  private data: Stored = { version: 1, activeId: null, accounts: [] }

  constructor(
    private readonly vault: SecureVault,
    private readonly backend: AuthBackend,
    private readonly onChange: (list: AccountSummary[]) => void = () => {}
  ) {
    const saved = vault.load<Stored>()
    if (saved?.version === 1 && Array.isArray(saved.accounts)) this.data = saved
  }

  security(): SecurityStatus {
    return { encryptionAvailable: this.vault.available, backend: this.vault.backend }
  }

  list(): AccountSummary[] {
    return this.data.accounts.map((a) => ({
      id: a.uuid,
      name: a.name,
      active: a.uuid === this.data.activeId,
      persisted: this.vault.available
    }))
  }

  private commit(): AccountSummary[] {
    this.vault.save(this.data)
    const list = this.list()
    this.onChange(list)
    return list
  }

  async login(): Promise<AccountSummary[]> {
    let account: Account
    try {
      account = await this.backend.login()
    } catch (err) {
      throw new AccountError(err instanceof Error ? err.message : 'Sign-in failed', 'LOGIN_FAILED')
    }
    const others = this.data.accounts.filter((a) => a.uuid !== account.uuid)
    this.data = { ...this.data, accounts: [...others, account], activeId: account.uuid }
    return this.commit()
  }

  switch(id: string): AccountSummary[] {
    if (!this.data.accounts.some((a) => a.uuid === id)) throw new AccountError('Unknown account', 'NO_ACCOUNT')
    this.data.activeId = id
    return this.commit()
  }

  remove(id: string): AccountSummary[] {
    const accounts = this.data.accounts.filter((a) => a.uuid !== id)
    const activeId = this.data.activeId === id ? (accounts[0]?.uuid ?? null) : this.data.activeId
    this.data = { ...this.data, accounts, activeId }
    return this.commit()
  }

  activeId(): string | null {
    return this.data.activeId
  }

  /** Returns a valid, refreshed Minecraft account for launching. Never exposed over IPC. */
  async getLaunchAccount(id: string | null = this.data.activeId): Promise<Account> {
    const found = this.data.accounts.find((a) => a.uuid === id)
    if (!found) throw new AccountError('Sign in with a Microsoft account to play.', 'NO_ACCOUNT')
    let account = found
    let valid = false
    try {
      valid = await this.backend.validate(account)
    } catch {
      /* network problems fall through to refresh */
    }
    if (!valid) {
      try {
        account = await this.backend.refresh(account)
      } catch {
        throw new AccountError('Your session expired. Please sign in again.', 'SESSION_EXPIRED')
      }
      this.data.accounts = this.data.accounts.map((a) => (a.uuid === account.uuid ? account : a))
      this.vault.save(this.data)
    }
    return account
  }
}
