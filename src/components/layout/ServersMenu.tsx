import { navigate, partnerServers, route, serverStatus } from '../../lib/store'
import { formatPlayers } from '../../lib/usage'
import { Icon } from '../ui/Icon'
import { Dropdown } from '../ui/overlays'
import { Globe } from '../ui/icon-set'
import { JoinButton, ServerLogo } from '../play/RightColumn'

/** Header button (like a launcher "Servers" tab): total players online + a popover with every partnered server and a Join button. */
export function ServersMenu() {
  const live = serverStatus.value
  const total = live?.reduce((n, s) => n + (s.online && s.players ? s.players : 0), 0) ?? null
  return (
    <Dropdown
      align="left"
      trigger={(toggle, open) => (
        <button type="button" class="hbtn" aria-expanded={open} aria-current={route.value.page === 'partners' ? 'page' : undefined} onClick={toggle}>
          <Icon icon={Globe} size={17} stroke={1.75} />
          <span>SERVERS</span>
          {total !== null && total > 0 && <small class="hbtn__n"><i class="dot" />{formatPlayers(total)}</small>}
        </button>
      )}
    >
      {(close) => (
        <div class="srvmenu">
          <div class="menu__label">Partner servers</div>
          {partnerServers.value.map((seed) => {
            const s = live?.find((x) => x.host === seed.host)
            return (
              <div key={seed.host} class="srvmenu__row">
                <ServerLogo seed={seed} icon={s?.icon ?? null} size={36} />
                <span class="srvmenu__txt"><b>{seed.name}</b><small>{s?.motd ?? seed.host}</small></span>
                <span class="srvmenu__count">{s && s.players !== null ? <><i class={`dot${s.online ? '' : ' dot--off'}`} />{formatPlayers(s.players)}</> : <i class="skel" />}</span>
                <span onClick={close}><JoinButton host={seed.host} name={seed.name} /></span>
              </div>
            )
          })}
          <div class="menu__sep" />
          <button type="button" class="menu__item" onClick={() => { close(); navigate('partners') }}>See all servers</button>
        </div>
      )}
    </Dropdown>
  )
}
