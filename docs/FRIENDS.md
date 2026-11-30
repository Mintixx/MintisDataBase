# Friends – connecting Supabase

The Friends panel (`src/components/play/FriendsPanel.tsx`) only renders `friendsState` from `src/lib/friends.ts`.
Nothing is hard-coded: plug in a `FriendsProvider` and the list, requests, presence, add-friend form and Join buttons all work.

```ts
// src/main.tsx (after initStore)
import { setFriendsProvider } from './lib/friends'
import { createSupabaseFriends } from './lib/friends-supabase' // your file, see the sketch below
setFriendsProvider(createSupabaseFriends(supabase))
```

States the panel already handles: no provider (`unavailable`), signed out, loading skeleton, error + retry, empty, populated.
Friends sort Playing → Online → Away → Offline. A friend with `serverHost` gets a Join button.

## Suggested schema

```sql
create table profiles (
  uuid uuid primary key,              -- Minecraft UUID
  name text not null,
  code text unique not null,          -- shareable friend code
  presence text not null default 'offline' check (presence in ('playing','online','away','offline')),
  activity text,                      -- "Hypixel", "Minecraft 1.21.1"
  server_host text,
  last_seen timestamptz
);
create table friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references profiles(uuid),
  addressee uuid not null references profiles(uuid),
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  unique (requester, addressee)
);
alter table profiles enable row level security;
alter table friendships enable row level security;
-- profiles: everyone signed in can read; you can only write your own row
-- friendships: only the two people involved can read/insert/update/delete their row
```

Authenticate the player (Microsoft/Xbox token -> Supabase JWT via an Edge Function) so `auth.uid()` can be mapped to the Minecraft UUID in the policies.

## Provider sketch

```ts
export function createSupabaseFriends(sb: SupabaseClient): FriendsProvider {
  return {
    async load(me) { /* select friendships + joined profiles for me.uuid -> map to Friend[] / FriendRequest[]; code from profiles */ },
    subscribe(me, onChange) {
      const ch = sb.channel('friends').on('postgres_changes', { event: '*', schema: 'public' }, onChange).subscribe()
      return () => void sb.removeChannel(ch)
    },
    async add(me, query) { /* resolve profiles by name or code, insert pending friendship; throw Error('No player called …') if missing */ },
    async respond(me, id, accept) { /* accept: update status; decline/cancel: delete */ },
    async remove(me, id) { /* delete the accepted friendship */ }
  }
}
```

Publish your own presence (`online` on launch, `playing` + `activity`/`server_host` when the game starts, `offline` + `last_seen` on exit)
from the launcher's game-state events; Supabase Realtime then pushes it to your friends' panels through `subscribe`.
