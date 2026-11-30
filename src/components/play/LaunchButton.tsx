import { api } from '../../lib/api'
import { game, instances, isBusy, openCreateInstance, play, selectedInstance, selectInstance } from '../../lib/store'
import { Icon } from '../ui/Icon'
import { Dropdown } from '../ui/overlays'
import { Check, ChevronDown, Gamepad2, Plus } from '../ui/icon-set'
import { loaderLabel } from '../../lib/format'

/** Big green launch button (LAUNCH <version> / READY TO LAUNCH) with a chevron that picks the profile. Progress lives inside it. */
export function LaunchButton({ onHover, onPress }: { onHover: (hovered: boolean) => void; onPress: () => void }) {
  const inst = selectedInstance()
  const g = game.value
  const busy = isBusy()
  const mine = !!inst && g.instanceId === inst.id
  const running = mine && g.phase === 'running'
  const working = mine && busy && !running
  const pct = working && g.phase === 'downloading' && g.progress !== null ? Math.round(g.progress * 100) : null

  const err = mine && g.phase === 'error'
  let title = inst ? `LAUNCH ${inst.mcVersion}` : 'LAUNCH GAME'
  let sub = inst ? 'READY TO LAUNCH' : 'CREATE A PROFILE TO PLAY'
  if (running) { title = 'PLAYING'; sub = 'GAME IS RUNNING' }
  else if (working) { title = pct !== null ? `DOWNLOADING ${pct}%` : 'LAUNCHING…'; sub = (g.message || 'PLEASE WAIT').toUpperCase() }
  else if (busy) sub = 'ANOTHER GAME IS RUNNING'
  else if (err) sub = (g.message || 'LAUNCH FAILED – TRY AGAIN').toUpperCase()

  const go = () => {
    onPress()
    onHover(false)
    if (inst) void play(inst.id)
    else openCreateInstance()
  }
  return (
    <div class={`launch${working ? ' launch--busy' : ''}${running ? ' launch--live' : ''}${err ? ' launch--err' : ''}`}>
      <button
        type="button"
        class="launch__go"
        disabled={busy}
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        onFocus={() => onHover(true)}
        onBlur={() => onHover(false)}
        onClick={go}
      >
        <b>{title}</b>
        <small>{running ? <span class="launch__dot" /> : <Icon icon={Gamepad2} size={13} stroke={2.25} />}{sub}</small>
        {pct !== null && <span class="launch__bar" style={{ width: `${pct}%` }} />}
      </button>
      <Dropdown
        up
        align="right"
        trigger={(toggle, open) => (
          <button type="button" class="launch__dd" aria-label="Choose profile" aria-expanded={open} onClick={toggle}>
            <Icon icon={ChevronDown} size={16} stroke={2.75} />
          </button>
        )}
      >
        {(close) => (
          <div class="vpick">
            <div class="menu__label">Profiles</div>
            {instances.value.map((i) => (
              <button key={i.id} type="button" class="menu__item" onClick={() => { selectInstance(i.id); close() }}>
                <span class="grow">{i.name} · {i.mcVersion} {loaderLabel(i.loader)}</span>
                {inst?.id === i.id && <Icon icon={Check} size={16} />}
              </button>
            ))}
            <div class="menu__sep" />
            {working && <button type="button" class="menu__item menu__item--danger" onClick={() => { close(); void api.invoke('game:cancel') }}>Cancel launch</button>}
            <button type="button" class="menu__item" onClick={() => { close(); openCreateInstance() }}><Icon icon={Plus} size={16} /> New profile</button>
          </div>
        )}
      </Dropdown>
    </div>
  )
}
