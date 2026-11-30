import { formatPlayTime, timeAgo } from '../../lib/format'
import { instances, paletteOpen } from '../../lib/store'

/** Playtime at a glance, from the numbers the launcher already records per profile. */
export function StatsCard() {
  const list = instances.value
  const total = list.reduce((n, i) => n + i.playTimeMs, 0)
  const ranked = [...list].filter((i) => i.playTimeMs > 0).sort((a, b) => b.playTimeMs - a.playTimeMs)
  const top = ranked.slice(0, 3)
  const max = top[0]?.playTimeMs ?? 1
  const last = list.reduce<number | null>((m, i) => (i.lastPlayedAt && (!m || i.lastPlayedAt > m) ? i.lastPlayedAt : m), null)
  return (
    <section class="pstats" aria-label="Playtime">
      <div class="pstats__top">
        <div><div class="eyebrow">Your playtime</div><div class="pstats__big">{total > 0 ? formatPlayTime(total) : '0 min'}</div></div>
        <button type="button" class="pstats__kbd" onClick={() => (paletteOpen.value = true)} aria-label="Open search"><kbd class="kbd">Ctrl</kbd><kbd class="kbd">K</kbd></button>
      </div>
      <dl class="pstats__facts">
        <div><dt>Profiles</dt><dd>{list.length}</dd></div>
        <div><dt>Most played</dt><dd>{ranked[0]?.name ?? '–'}</dd></div>
        <div><dt>Last played</dt><dd>{last ? timeAgo(last) : '–'}</dd></div>
      </dl>
      <div class="pstats__bars">
        {top.length === 0 ? <p>Play a profile and your hours show up here.</p> : top.map((i) => (
          <div key={i.id} class="sbar"><span class="sbar__name">{i.name}</span><span class="sbar__track"><i style={{ width: `${Math.max(6, (i.playTimeMs / max) * 100)}%` }} /></span><span class="sbar__v">{formatPlayTime(i.playTimeMs)}</span></div>
        ))}
      </div>
    </section>
  )
}
