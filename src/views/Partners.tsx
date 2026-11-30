import { useEffect, useState } from 'preact/hooks'
import { ServerCard } from '../components/play/RightColumn'
import { Icon } from '../components/ui/Icon'
import { Search, X } from '../components/ui/icon-set'
import { loadPartnerServers, partnerServers, serverStatus } from '../lib/store'

const TAGS = ['All', 'Minigames', 'PvP', 'MMORPG', 'Anarchy', 'Survival'] as const

/** Servers page: the partnered servers with live favicon, MOTD and player count – Join launches your profile and connects. */
export function Partners() {
  const [tag, setTag] = useState<(typeof TAGS)[number]>('All')
  const [q, setQ] = useState('')
  const live = serverStatus.value
  const shown = partnerServers.value.filter((s) => (tag === 'All' || s.tag === tag) && (!q || `${s.name} ${s.host}`.toLowerCase().includes(q.toLowerCase())))
  useEffect(() => { void loadPartnerServers(true) }, [])
  return (
    <div class="page page--servers">
      <div class="page-head">
        <div><h1>Servers</h1><p>Partnered communities with live player counts. Join launches your selected profile and connects.</p></div>
        <label class="input-wrap sfind"><Icon icon={Search} size={16} /><input class="input" placeholder="Search servers…" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} /></label>
      </div>
      <div class="chips" role="group" aria-label="Category">
        {TAGS.map((t) => <button key={t} type="button" class="chip" aria-pressed={tag === t} onClick={() => setTag(t)}>{t}</button>)}
      </div>
      {shown.length === 0 ? (
        <div class="sempty" role="status">
          <div class="sempty__art" aria-hidden="true"><Icon icon={Search} size={34} stroke={1.6} /><i class="sempty__x"><Icon icon={X} size={14} stroke={3} /></i></div>
          <h2>{q.trim() ? 'Server not found' : `No ${tag} servers yet`}</h2>
          <p>{q.trim() ? <><b class="sempty__q">“{q.trim()}”</b> isn’t one of our partnered servers.</> : 'We don’t have a partnered server in this category yet.'}</p>
          <span class="sempty__hint">Try another name, or pick a different category.</span>
          <div class="sempty__acts">
            {q && <button type="button" class="btn btn--primary" onClick={() => setQ('')}>Clear search</button>}
            {tag !== 'All' && <button type="button" class="btn" onClick={() => setTag('All')}>Show all servers</button>}
          </div>
        </div>
      ) : (
        <div class="sgrid">{shown.map((seed) => <ServerCard key={seed.host} seed={seed} s={live?.find((x) => x.host === seed.host)} />)}</div>
      )}
    </div>
  )
}
