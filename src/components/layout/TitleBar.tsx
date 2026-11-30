import { useEffect, useRef, useState } from 'preact/hooks'
import { accounts, activeAccount, attempt, navigate, playOnServer, settings, toast } from '../../lib/store'
import { api } from '../../lib/api'
import { LINKS, toHttps } from '../../lib/links'
import { Avatar } from '../ui/Avatar'
import { Icon } from '../ui/Icon'
import { Logo } from '../ui/Logo'
import { Dropdown } from '../ui/overlays'
import { MailMenu } from './MailMenu'
import { Check, Discord, LayoutGrid, LogOut, Minus, Plus, User, Users, X } from '../ui/icon-set'

export async function signIn(): Promise<void> {
  const list = await attempt(() => api.invoke('accounts:login'))
  if (list) {
    accounts.value = list
    toast('success', `Signed in as ${list.find((a) => a.active)?.name ?? 'player'}`)
  }
}

/** Account pill opens the account switcher and account actions. */
function AccountPill() {
  const active = activeAccount()
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 3000)
    return () => clearTimeout(t)
  }, [armed])
  if (!active) {
    return (
      <button type="button" class="acct acct--out" onClick={signIn}>
        <Icon icon={User} size={16} /> <span>Sign in</span>
      </button>
    )
  }
  const signOut = async (close: () => void) => {
    if (!armed) {
      setArmed(true)
      return
    }
    setArmed(false)
    close()
    const l = await attempt(() => api.invoke('accounts:remove', active.id))
    if (l) accounts.value = l
  }
  return (
    <Dropdown
      trigger={(toggle, open) => (
        <button type="button" class="acct" aria-label={`Account: ${active.name}`} aria-expanded={open} onClick={toggle}>
          <Avatar uuid={active.id} size={32} />
          <span class="acct__who"><small>Playing as</small><span class="acct__name">{active.name}</span></span>
        </button>
      )}
    >
      {(close) => (
        <div class="acct-menu">
          <div class="acct-menu__head">
            <Avatar uuid={active.id} size={40} />
            <div class="grow">
              <div class="acct-menu__name">{active.name}</div>
              <div class="faint">{active.persisted ? 'Microsoft account' : 'Session only'}</div>
            </div>
          </div>
          {accounts.value.length > 1 && <div class="menu__label">Switch account</div>}
          {accounts.value.length > 1 &&
            accounts.value.map((a) => (
              <button
                key={a.id}
                type="button"
                class="menu__item"
                onClick={async () => {
                  close()
                  const l = await attempt(() => api.invoke('accounts:switch', a.id))
                  if (l) accounts.value = l
                }}
              >
                <Avatar uuid={a.id} size={20} />
                <span class="grow">{a.name}</span>
                {a.active && <Icon icon={Check} size={16} />}
              </button>
            ))}
          <div class="menu__sep" />
          <button type="button" class="menu__item" onClick={() => { close(); navigate('settings', undefined, 'accounts') }}><Icon icon={Users} size={16} /> Manage accounts</button>
          <button type="button" class="menu__item" onClick={() => { close(); void signIn() }}><Icon icon={Plus} size={16} /> Add account</button>
          <button type="button" class={`menu__item menu__item--danger${armed ? ' menu__item--armed' : ''}`} onClick={() => void signOut(close)}>
            <Icon icon={LogOut} size={16} /> {armed ? 'Click again to sign out' : 'Sign out'}
          </button>
        </div>
      )}
    </Dropdown>
  )
}

export function WindowControls() {
  return (
    <div class="wc" role="group" aria-label="Window controls">
      <button type="button" class="wc__btn" aria-label="Minimize" onClick={() => void api.invoke('window:minimize')}><Icon icon={Minus} size={17} stroke={1.5} /></button>
      <button type="button" class="wc__btn wc__btn--close" aria-label="Close" onClick={() => void api.invoke('window:close')}><Icon icon={X} size={17} stroke={1.5} /></button>
    </div>
  )
}

const EMPTY_SERVERS: Array<{ name: string; host: string }> = []

/** Quick play: the user's saved servers launch their selected profile and join directly. */
function QuickPlay() {
  const servers = settings.value?.quickPlay.servers ?? EMPTY_SERVERS
  const signedIn = !!activeAccount()
  const [icons, setIcons] = useState<Record<string, string | null>>({})
  const [hoveredServer, setHoveredServer] = useState<{ name: string; left: number } | null>(null)
  const bar = useRef<HTMLDivElement | null>(null)
  const showServerName = (name: string, tile: HTMLButtonElement) => {
    const bounds = bar.current?.getBoundingClientRect()
    if (!bounds) return
    const rect = tile.getBoundingClientRect()
    setHoveredServer({ name, left: rect.left + rect.width / 2 - bounds.left })
  }
  useEffect(() => {
    let active = true
    setIcons({})
    setHoveredServer(null)
    if (signedIn && servers.length > 0) {
      void attempt(() => api.invoke('servers:lookup', servers), 'Could not load Quick Play server icons').then((status) => {
        if (active && status) setIcons(Object.fromEntries(status.map((server) => [server.host, server.icon])))
      })
    }
    return () => { active = false }
  }, [servers, signedIn])

  return (
    <div ref={bar} class="qp" role="group" aria-label="Quick play">
      {hoveredServer && <span class="qp__hover-name" aria-hidden="true" style={{ left: `${hoveredServer.left}px` }}>{hoveredServer.name}</span>}
      <span class="qp__label"><Icon icon={LayoutGrid} size={13} /> QUICK PLAY</span>
      <div
        class="qp__servers"
        onWheel={(event) => {
          const strip = event.currentTarget
          const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
          const next = Math.max(0, Math.min(strip.scrollWidth - strip.clientWidth, strip.scrollLeft + delta))
          if (next !== strip.scrollLeft) event.preventDefault()
          strip.scrollLeft = next
        }}
      >
        {servers.map((server) => {
          const icon = icons[server.host]
          return (
            <button
              key={`${server.name}-${server.host}`}
              type="button"
              class="qp__tile"
              aria-label={`Quick play ${server.name} at ${server.host}`}
              disabled={!signedIn}
              onMouseEnter={(event) => showServerName(server.name, event.currentTarget)}
              onMouseLeave={() => setHoveredServer(null)}
              onFocus={(event) => showServerName(server.name, event.currentTarget)}
              onBlur={() => setHoveredServer(null)}
              onClick={() => void playOnServer(server.host)}
            >
              {icon ? <img src={icon} alt="" draggable={false} /> : <span class="qp__mark">{server.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase()}</span>}
            </button>
          )
        })}
      </div>
      <button type="button" class="qp__manage" data-tip="Manage Quick Play servers" aria-label="Manage Quick Play servers" disabled={!signedIn} onClick={() => navigate('settings', undefined, 'quickplay')}>
        <Icon icon={Plus} size={16} />
      </button>
    </div>
  )
}

/** Compact header with quick play, account, inbox and an exit control. */
export function TitleBar({ mac }: { mac: boolean }) {
  return (
    <header class={`titlebar${mac ? ' titlebar--mac' : ''}`}>
      <div class="brand">
        <Logo size={42} />
        <span class="brand__name">MINTIS CLIENT</span>
      </div>
      <QuickPlay />
      <div class="titlebar__right">
        <AccountPill />
        <MailMenu />
        <button type="button" class="discord-btn" aria-label="Open Discord" data-tip="Join our Discord" onClick={() => void attempt(() => api.invoke('app:openExternal', toHttps(LINKS.discord)))}>
          <Icon icon={Discord} size={18} />
        </button>
        {!mac && <WindowControls />}
      </div>
    </header>
  )
}
