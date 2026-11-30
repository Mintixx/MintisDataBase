import type { Instance } from '../../../shared/types'
import { api } from '../../lib/api'
import { formatSpeed, loaderLabel } from '../../lib/format'
import { game, isBusy, play } from '../../lib/store'
import { Badge, Button, Progress } from '../ui/controls'
import { Gamepad2, Play, X } from '../ui/icon-set'

export function InstanceBadges({ instance }: { instance: Instance }) {
  return (
    <div class="row" style={{ gap: '6px' }}>
      <Badge>{instance.mcVersion}</Badge>
      <Badge tone={instance.loader === 'vanilla' ? 'neutral' : 'accent'}>{loaderLabel(instance.loader)}</Badge>
    </div>
  )
}

/** Play button that reflects the global game state for this instance. */
export function PlayButton({ instance, size = 'lg', class: cls }: { instance: Instance; size?: 'md' | 'lg' | 'sm'; class?: string }) {
  const g = game.value
  const mine = g.instanceId === instance.id
  const busy = isBusy()
  if (mine && g.phase === 'running') return <Button size={size} class={cls} icon={Gamepad2} disabled>Running</Button>
  if (mine && busy) return <Button size={size} class={cls} loading disabled>{g.phase === 'downloading' ? 'Downloading' : 'Preparing'}</Button>
  return (
    <Button size={size} class={cls} variant="primary" icon={Play} disabled={busy} title={busy ? 'Another game is running' : undefined} onClick={() => play(instance.id)}>
      Launch
    </Button>
  )
}

/** Progress line shown under the play button while launching. */
export function LaunchStatus({ instanceId }: { instanceId: string }) {
  const g = game.value
  if (g.instanceId !== instanceId || g.phase === 'idle') return null
  const active = isBusy() && g.phase !== 'running'
  return (
    <div class="stack" style={{ gap: '8px' }}>
      <div class="row row--between" style={{ fontSize: '13px' }}>
        <span style={{ color: g.phase === 'error' ? 'var(--danger)' : g.phase === 'closed' ? 'var(--text-dim)' : 'var(--text)' }}>{g.message}</span>
        <span class="row" style={{ gap: '10px' }}>
          {g.speed ? <span class="dim">{formatSpeed(g.speed)}</span> : null}
          {g.progress !== null && <span class="dim">{Math.round(g.progress * 100)}%</span>}
          {active && <Button size="sm" variant="ghost" icon={X} onClick={() => api.invoke('game:cancel')}>Cancel</Button>}
        </span>
      </div>
      {active && <Progress value={g.phase === 'downloading' ? g.progress : null} />}
      {g.phase === 'running' && (
        <div class="dim" style={{ fontSize: '12.5px' }}>Game output is available in the instance’s Logs tab.</div>
      )}
    </div>
  )
}
