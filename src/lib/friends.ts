import { effect, signal } from '@preact/signals'
import { accounts, playOnServer, toast } from './store'
import { errorMessage } from './api'

/**
 * Friends are backend-agnostic: the UI renders whatever the registered FriendsProvider returns, so nothing here is hard-coded.
 * Connect a backend (e.g. Supabase, see docs/FRIENDS.md) by calling `setFriendsProvider(provider)` once at startup.
 * With no provider registered the panel shows "unavailable"; with no signed-in account it asks the player to sign in.
 */
export type Presence = 'playing' | 'online' | 'away' | 'offline'

export interface Friend {
  id: string
  name: string
  /** Minecraft UUID – used for the head render */
  uuid: string
  presence: Presence
  /** "Hypixel", "Minecraft 1.21.1" … shown under the name while online */
  activity: string | null
  /** set when the friend is on a server the player can join in one click */
  serverHost: string | null
  /** epoch ms of the last time they were seen online */
  lastSeen: number | null
}

export interface FriendRequest {
  id: string
  name: string
  uuid: string
  at: number
  direction: 'incoming' | 'outgoing'
}

export interface FriendsSnapshot {
  friends: Friend[]
  requests: FriendRequest[]
  /** the signed-in player's own shareable friend code */
  code: string | null
}

export interface FriendsIdentity {
  uuid: string
  name: string
}

export interface FriendsProvider {
  load(me: FriendsIdentity): Promise<FriendsSnapshot>
  /** Realtime hook: call `onChange` whenever friends/requests/presence change; return the unsubscribe function. */
  subscribe?(me: FriendsIdentity, onChange: () => void): () => void
  /** `query` is a Minecraft name or a friend code. Throw an Error with a readable message on failure. */
  add(me: FriendsIdentity, query: string): Promise<void>
  respond(me: FriendsIdentity, requestId: string, accept: boolean): Promise<void>
  remove(me: FriendsIdentity, friendId: string): Promise<void>
}

export type FriendsState =
  | { phase: 'unavailable' }
  | { phase: 'signed-out' }
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; data: FriendsSnapshot }

const provider = signal<FriendsProvider | null>(null)
export const friendsState = signal<FriendsState>({ phase: 'unavailable' })

export const setFriendsProvider = (p: FriendsProvider | null): void => { provider.value = p }

const identity = (): FriendsIdentity | null => {
  const a = accounts.value.find((x) => x.active)
  return a ? { uuid: a.id, name: a.name } : null
}

const ORDER: Record<Presence, number> = { playing: 0, online: 1, away: 2, offline: 3 }
/** Playing first, then online, away, offline; alphabetical inside each group. */
export const sortFriends = (list: readonly Friend[]): Friend[] => [...list].sort((a, b) => ORDER[a.presence] - ORDER[b.presence] || a.name.localeCompare(b.name))
export const onlineCount = (list: readonly Friend[]): number => list.filter((f) => f.presence !== 'offline').length

let seq = 0
export async function refreshFriends(quiet = false): Promise<void> {
  const p = provider.value
  const me = identity()
  if (!p) { friendsState.value = { phase: 'unavailable' }; return }
  if (!me) { friendsState.value = { phase: 'signed-out' }; return }
  const id = ++seq
  if (!quiet || friendsState.peek().phase !== 'ready') friendsState.value = { phase: 'loading' }
  try {
    const data = await p.load(me)
    if (id === seq) friendsState.value = { phase: 'ready', data }
  } catch (e) {
    if (id === seq) friendsState.value = { phase: 'error', message: errorMessage(e) }
  }
}

/** Re-loads whenever the provider or the active account changes and keeps the realtime subscription alive. Call once at startup. */
export function startFriends(): () => void {
  return effect(() => {
    const p = provider.value
    const me = identity()
    void refreshFriends()
    if (!p?.subscribe || !me) return
    return p.subscribe(me, () => void refreshFriends(true))
  })
}

async function run(action: (p: FriendsProvider, me: FriendsIdentity) => Promise<void>, ok?: string): Promise<boolean> {
  const p = provider.value
  const me = identity()
  if (!p || !me) return false
  try {
    await action(p, me)
    if (ok) toast('success', ok)
    await refreshFriends(true)
    return true
  } catch (e) {
    toast('error', errorMessage(e))
    return false
  }
}

export const addFriend = (query: string) => run((p, me) => p.add(me, query.trim()), 'Friend request sent')
export const respondToRequest = (id: string, accept: boolean) => run((p, me) => p.respond(me, id, accept), accept ? 'Friend added' : undefined)
export const removeFriend = (id: string) => run((p, me) => p.remove(me, id), 'Friend removed')
export const joinFriend = (f: Friend): void => { if (f.serverHost) void playOnServer(f.serverHost) }
