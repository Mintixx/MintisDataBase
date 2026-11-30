/** Every outbound link / label shown on the Play screen, in one place. Replace the placeholders with your real ones. */
export const LINKS = {
  /** No invite existed in the source – placeholder, change it. */
  discord: 'discord.gg/mintis',
  /** No store URL existed in the source – placeholder, change it. */
  store: 'mintis.net/store',
  features: 'mintis.net',
  updates: 'mintis.net/updates'
} as const

export const toHttps = (v: string): string => (v.startsWith('https://') ? v : `https://${v}`)
