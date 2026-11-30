import { useState } from 'preact/hooks'
import { tileInk, type PartnerServer } from '../../../shared/partners'
import type { ServerStatus } from '../../../shared/types'
import { isBusy, navigate, partnerServers, playOnServer, serverStatus, toast } from '../../lib/store'
import { formatPlayers } from '../../lib/usage'
import { Icon } from '../ui/Icon'
import { Copy, Play, ChevronRight } from '../ui/icon-set'

const initials = (name: string) => name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase()
const copyHost = (host: string) => void navigator.clipboard?.writeText(host).then(() => toast('success', `Copied ${host}`), () => {})

export function PartneredServersPanel() {
  const live = serverStatus.value
  const servers = partnerServers.value
  return (
    <section class="partner-box" aria-label="Partnered servers" style={{ height: `${Math.min(180, 52 + servers.length * 32)}px` }}>
      <header class="partner-box__head">
        <h3>Partnered servers</h3>
        <button type="button" class="partner-box__all" onClick={() => navigate('partners')}>See all <Icon icon={ChevronRight} size={14} /></button>
      </header>
      <div class="partner-box__list">
        {servers.map((seed) => {
          const status = live?.find((server) => server.host === seed.host)
          return (
            <div class="partner-box__row" key={seed.host}>
              <ServerLogo seed={seed} icon={status?.icon ?? null} size={28} />
              <span class="partner-box__txt"><b>{seed.name}</b><small>{seed.host}</small></span>
              <span class="partner-box__count" aria-label={status?.online ? `${formatPlayers(status.players ?? 0)} players online` : 'Server status unavailable'}>
                {status && status.players !== null ? <><i class={`dot${status.online ? '' : ' dot--off'}`} />{formatPlayers(status.players)}</> : <i class="skel" />}
              </span>
              <JoinButton host={seed.host} name={seed.name} />
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** The server's own favicon (fetched live by the main process); a coloured initials tile until/unless it is available. */
export function ServerLogo({ seed, icon, size = 40 }: { seed: PartnerServer; icon: string | null; size?: number }) {
  const [broken, setBroken] = useState(false)
  if (icon && !broken) return <img class="srv__logo" src={icon} alt="" width={size} height={size} onError={() => setBroken(true)} draggable={false} style={{ width: `${size}px`, height: `${size}px` }} />
  return <span class="srv__logo srv__logo--tile" style={{ background: seed.color, '--tile-ink': tileInk(seed.color), width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.33)}px` }}>{initials(seed.name)}</span>
}


/** Join = launch the selected profile and connect to this server as soon as the game has loaded. */
export function JoinButton({ host, name, class: cls = '' }: { host: string; name: string; class?: string }) {
  return (
    <button type="button" class={`srv__join ${cls}`} aria-label={`Join ${name}`} onClick={(e) => { e.stopPropagation(); void playOnServer(host) }} disabled={isBusy()}>
      <Icon icon={Play} size={11} />Join
    </button>
  )
}

/** Card for the Servers page: blurred favicon banner, big logo, address (click to copy), MOTD, Join. */
export function ServerCard({ seed, s }: { seed: PartnerServer; s: ServerStatus | undefined }) {
  return (
    <article class="scard">
      <div class="scard__banner">
        <i class="srv__bg" style={s?.icon ? { backgroundImage: `url("${s.icon}")` } : { background: seed.color }} />
        <i class="srv__shade" />
        {s && s.players !== null ? <span class="ch ch--ok"><i class={`dot${s.online ? '' : ' dot--off'}`} />{formatPlayers(s.players)} online</span> : <span class="ch ch--n">checking…</span>}
      </div>
      <div class="scard__body">
        <ServerLogo seed={seed} icon={s?.icon ?? null} size={48} />
        <h2>{seed.name}</h2>
        <button type="button" class="scard__host" onClick={() => copyHost(seed.host)} aria-label={`Copy ${seed.host}`}>{seed.host}<Icon icon={Copy} size={13} /></button>
        <p class="scard__motd">{s?.motd ?? 'Fetching the server message…'}</p>
        <div class="scard__tags"><span class="ch ch--n">{seed.tag}</span><span class="ch ch--n">Java</span></div>
        <JoinButton host={seed.host} name={seed.name} class="srv__join--lg" />
      </div>
    </article>
  )
}
