import { useState } from 'preact/hooks'
import { addFriend, friendsState, joinFriend, onlineCount, refreshFriends, removeFriend, respondToRequest, sortFriends, type Friend, type FriendRequest } from '../../lib/friends'
import { timeAgo } from '../../lib/format'
import { activeAccount, isBusy } from '../../lib/store'
import { signIn } from '../layout/TitleBar'
import { Avatar } from '../ui/Avatar'
import { Button, Skeleton } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { Dropdown } from '../ui/overlays'
import { Check, Ellipsis, Play, Plus, RefreshCw, Trash2, User, Users, X } from '../ui/icon-set'

const STATUS_LABEL = { playing: 'Playing', online: 'Online', away: 'Away', offline: 'Offline' } as const

function FriendRow({ f }: { f: Friend }) {
  const line = f.presence === 'offline' ? (f.lastSeen ? `Last seen ${timeAgo(f.lastSeen).toLowerCase()}` : 'Offline') : f.activity ?? STATUS_LABEL[f.presence]
  return (
    <div class={`frow frow--${f.presence}`}>
      <span class="frow__head"><Avatar uuid={f.uuid} size={32} /><i class="frow__dot" aria-hidden="true" /></span>
      <span class="frow__txt"><b>{f.name}</b><small>{line}</small></span>
      <span class="frow__act">
        {f.serverHost && <button type="button" class="frow__btn" data-tip={`Join ${f.activity ?? f.serverHost}`} aria-label={`Join ${f.name}`} disabled={isBusy()} onClick={() => joinFriend(f)}><Icon icon={Play} size={13} /></button>}
        <Dropdown trigger={(toggle) => <button type="button" class="frow__btn" aria-label={`More for ${f.name}`} onClick={toggle}><Icon icon={Ellipsis} size={15} /></button>}>
          {(close) => <button type="button" class="menu__item menu__item--danger" onClick={() => { close(); void removeFriend(f.id) }}><Icon icon={Trash2} size={15} /> Remove friend</button>}
        </Dropdown>
      </span>
    </div>
  )
}

function RequestRow({ r }: { r: FriendRequest }) {
  return (
    <div class="frow">
      <span class="frow__head"><Avatar uuid={r.uuid} size={32} /></span>
      <span class="frow__txt"><b>{r.name}</b><small>{r.direction === 'incoming' ? 'Wants to be friends' : 'Request sent'}</small></span>
      <span class="frow__act frow__act--on">
        {r.direction === 'incoming' ? (
          <>
            <button type="button" class="frow__btn frow__btn--ok" aria-label={`Accept ${r.name}`} data-tip="Accept" onClick={() => void respondToRequest(r.id, true)}><Icon icon={Check} size={14} stroke={2.5} /></button>
            <button type="button" class="frow__btn" aria-label={`Decline ${r.name}`} data-tip="Decline" onClick={() => void respondToRequest(r.id, false)}><Icon icon={X} size={14} stroke={2.5} /></button>
          </>
        ) : <button type="button" class="frow__btn" aria-label={`Cancel request to ${r.name}`} data-tip="Cancel" onClick={() => void respondToRequest(r.id, false)}><Icon icon={X} size={14} stroke={2.5} /></button>}
      </span>
    </div>
  )
}

function AddFriend({ code, onDone }: { code: string | null; onDone: () => void }) {
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    if (!q.trim() || busy) return
    setBusy(true)
    const ok = await addFriend(q)
    setBusy(false)
    if (ok) { setQ(''); onDone() }
  }
  return (
    <form class="fadd" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <label class="fadd__field"><Icon icon={User} size={15} /><input autoFocus placeholder="Minecraft name or friend code" value={q} onInput={(e) => setQ(e.currentTarget.value)} maxLength={48} /></label>
      <Button type="submit" variant="primary" size="sm" loading={busy} disabled={!q.trim()}>Add</Button>
      {code && <span class="fadd__code">Your code <code>{code}</code></span>}
    </form>
  )
}

function Message({ title, children, action }: { title: string; children?: string; action?: preact.ComponentChildren }) {
  return (
    <div class="fmsg">
      <span class="fmsg__ic"><Icon icon={Users} size={22} stroke={1.6} /></span>
      <b>{title}</b>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

/** Right-column friends panel. Pure view of `friendsState`: loading, signed-out, unavailable, error, empty and populated states. */
export function FriendsPanel() {
  const st = friendsState.value
  const signedIn = !!activeAccount()
  const [adding, setAdding] = useState(false)
  const ready = signedIn && st.phase === 'ready' ? st.data : null
  const friends = ready ? sortFriends(ready.friends) : []
  const incoming = ready?.requests.filter((r) => r.direction === 'incoming') ?? []
  const outgoing = ready?.requests.filter((r) => r.direction === 'outgoing') ?? []

  return (
    <section class="fpanel" aria-label="Friends">
      <header class="fpanel__head">
        <h3>Friends</h3>
        {ready && <span class="fpanel__count"><i class="dot" />{onlineCount(friends)} online</span>}
        <span class="grow" />
        {ready && <button type="button" class="fpanel__add" aria-pressed={adding} data-tip="Add a friend" aria-label="Add a friend" onClick={() => setAdding((a) => !a)}><Icon icon={Plus} size={16} stroke={2.25} /></button>}
      </header>

      {adding && ready && <AddFriend code={ready.code} onDone={() => setAdding(false)} />}

      <div class="fpanel__body">
        {!signedIn && <Message title="Log in to access Friends" action={<Button size="sm" variant="primary" onClick={() => void signIn()}>Log in</Button>}>Sign in to see who is online and manage friend requests.</Message>}
        {signedIn && st.phase === 'loading' && <div class="fskel">{Array.from({ length: 4 }, (_, i) => <div key={i} class="frow"><Skeleton w={32} h={32} r={8} /><span class="frow__txt"><Skeleton w="55%" h={12} /><Skeleton w="35%" h={10} /></span></div>)}</div>}
        {signedIn && st.phase === 'unavailable' && <Message title="Friends are on the way">Add friends by name or friend code, see who is online and join them in one click.</Message>}
        {signedIn && st.phase === 'error' && <Message title="Couldn’t load friends" action={<Button size="sm" icon={RefreshCw} onClick={() => void refreshFriends()}>Try again</Button>}>{st.message}</Message>}
        {signedIn && ready && friends.length === 0 && incoming.length === 0 && outgoing.length === 0 && (
          <Message title="No friends yet" action={<Button size="sm" variant="primary" icon={Plus} onClick={() => setAdding(true)}>Add a friend</Button>}>Find a player by Minecraft name or friend code.</Message>
        )}
        {ready && (friends.length > 0 || incoming.length > 0 || outgoing.length > 0) && (
          <div class="flist">
            {incoming.length > 0 && <div class="eyebrow">Requests · {incoming.length}</div>}
            {incoming.map((r) => <RequestRow key={r.id} r={r} />)}
            {friends.length > 0 && incoming.length > 0 && <div class="eyebrow">Friends</div>}
            {friends.map((f) => <FriendRow key={f.id} f={f} />)}
            {outgoing.length > 0 && <div class="eyebrow">Pending</div>}
            {outgoing.map((r) => <RequestRow key={r.id} r={r} />)}
          </div>
        )}
      </div>
    </section>
  )
}
