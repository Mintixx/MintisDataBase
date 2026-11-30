import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { LOADERS, type CategoryInfo, type LoaderType, type ProjectHit, type ProjectType, type SearchQuery, type SortIndex } from '../../shared/types'
import { api, errorMessage } from '../lib/api'
import { formatCount, loaderLabel } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { discoverTarget, instances, installContent, installModpack, openProject, navigate } from '../lib/store'
import { ProjectIcon } from '../components/ui/ProjectIcon'
import { Button, EmptyState, Skeleton } from '../components/ui/controls'
import { Icon } from '../components/ui/Icon'
import { Select } from '../components/ui/Select'
import { ArrowDownToLine, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Compass, Download, LayoutGrid, List, RefreshCw, Search, Check } from '../components/ui/icon-set'
import type { IconFunction } from '../components/ui/icon-set'

const TYPES: Array<[ProjectType, string]> = [['mod', 'Mods'], ['modpack', 'Modpacks'], ['resourcepack', 'Resource packs'], ['shader', 'Shaders']]
const SORTS: Array<[SortIndex, string]> = [['relevance', 'Relevance'], ['downloads', 'Downloads'], ['follows', 'Followers'], ['newest', 'Newest'], ['updated', 'Recently updated']]
const PAGE = 20

/** 1 … 4 5 6 … 612 – always the first/last page and the neighbours of the current one. */
export function pageList(current: number, pages: number): Array<number | '…'> {
  const keep = new Set([1, pages, current - 1, current, current + 1])
  if (current <= 3) { keep.add(2); keep.add(3) }
  if (current >= pages - 2) { keep.add(pages - 1); keep.add(pages - 2) }
  const nums = [...keep].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  const out: Array<number | '…'> = []
  nums.forEach((n, i) => { if (i > 0 && n - nums[i - 1] > 1) out.push('…'); out.push(n) })
  return out
}

/** One result "bar": icon, title + author, one-line description, downloads and the action. Clicking it opens the project page. */
function ProjectRow({ hit, onInstall, busy }: { hit: ProjectHit; onInstall: () => void; busy: boolean }) {
  return (
    <article class="prow" role="button" tabIndex={0} onClick={() => openProject(hit.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openProject(hit.id))}>
      <ProjectIcon url={hit.iconUrl} size={48} />
      <div class="prow__main">
        <h3 class="prow__title">{hit.title}{hit.author && <span class="prow__by">by {hit.author}</span>}</h3>
        <p class="prow__desc">{hit.description}</p>
      </div>
      <span class="prow__dl"><Icon icon={Download} size={14} />{formatCount(hit.downloads)}</span>
      <div class="prow__act" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <Button variant="primary" size="sm" icon={ArrowDownToLine} loading={busy} onClick={onInstall}>{hit.projectType === 'modpack' ? 'Install pack' : 'Install'}</Button>
      </div>
    </article>
  )
}

function Pager({ page, pages, onGo }: { page: number; pages: number; onGo: (p: number) => void }) {
  if (pages <= 1) return null
  const btn = (label: string, to: number, icon: IconFunction, off: boolean) => (
    <button type="button" class="pg" aria-label={label} disabled={off} onClick={() => onGo(to)}><Icon icon={icon} size={15} stroke={2.25} /></button>
  )
  return (
    <nav class="pager" aria-label="Pages">
      {btn('First page', 1, ChevronsLeft, page === 1)}
      {btn('Previous page', page - 1, ChevronLeft, page === 1)}
      {pageList(page, pages).map((n, i) => (n === '…' ? <span key={`d${i}`} class="pg pg--gap">…</span> : <button key={n} type="button" class="pg" aria-current={n === page ? 'page' : undefined} onClick={() => onGo(n)}>{n}</button>))}
      {btn('Next page', page + 1, ChevronRight, page === pages)}
      {btn('Last page', pages, ChevronsRight, page === pages)}
    </nav>
  )
}

export function Discover() {
  const [type, setType] = useState<ProjectType>('mod')
  const [text, setText] = useState('')
  const [debounced, setDebounced] = useState('')
  const [mc, setMc] = useState<string | null>(null)
  const [loader, setLoader] = useState<LoaderType | null>(null)
  const [sort, setSort] = useState<SortIndex>('relevance')
  const [cats, setCats] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [view, setView] = useState<'list' | 'grid'>('list')
  const [hits, setHits] = useState<ProjectHit[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [installing, setInstalling] = useState<string | null>(null)
  const req = useRef(0)
  const scroller = useRef<HTMLDivElement>(null)

  const versions = useAsync(() => api.invoke('versions:minecraft'), [])
  const categories = useAsync(() => api.invoke('modrinth:categories'), [])
  const target = instances.value.find((i) => i.id === discoverTarget.value) ?? null
  const releases = useMemo(() => (versions.data ?? []).filter((v) => v.type === 'release'), [versions.data])
  const catList: CategoryInfo[] = useMemo(() => (categories.data ?? []).filter((c) => c.projectType === type && c.header === 'categories'), [categories.data, type])
  const typeLabel = TYPES.find(([t]) => t === type)![1]
  const pages = Math.max(1, Math.ceil(total / PAGE))

  useEffect(() => { const t = setTimeout(() => setDebounced(text), 300); return () => clearTimeout(t) }, [text])
  useEffect(() => setCats([]), [type])

  const query = (p: number): SearchQuery => ({ query: debounced, projectType: type, mcVersion: mc, loader: type === 'mod' || type === 'modpack' ? loader : null, categories: cats, sort, offset: (p - 1) * PAGE, limit: PAGE })

  const run = (p: number) => {
    const id = ++req.current
    setLoading(true); setError(null)
    api.invoke('modrinth:search', query(p)).then((r) => {
      if (id !== req.current) return
      setHits(r.hits); setTotal(r.total); setLoading(false)
      scroller.current?.scrollTo({ top: 0 })
    }).catch((e) => { if (id === req.current) { setError(errorMessage(e)); setLoading(false) } })
  }

  // Any filter change goes back to page 1 (one request, not two); a page change alone keeps the filters.
  const key = [debounced, type, mc, loader, sort, cats.join(',')].join('|')
  const lastKey = useRef(key)
  useEffect(() => {
    if (lastKey.current !== key) { lastKey.current = key; if (page !== 1) { setPage(1); return } }
    run(page)
  }, [key, page])

  const matchInstance = (id: string) => {
    discoverTarget.value = id || null
    const i = instances.value.find((x) => x.id === id)
    if (i) { setMc(i.mcVersion); setLoader(i.loader === 'vanilla' ? null : i.loader) }
  }
  const install = async (h: ProjectHit) => {
    if (h.projectType === 'modpack') { setInstalling(h.id); const i = await installModpack(h.id); setInstalling(null); if (i) navigate('library', i.id); return }
    if (!target) return openProject(h.id)
    setInstalling(h.id); await installContent(target.id, h.id); setInstalling(null)
  }
  const toggleCat = (name: string) => setCats((p) => (p.includes(name) ? p.filter((x) => x !== name) : [...p, name]))

  return (
    <div class="page page--browse">
      <header class="bh">
        <div class="bh__title">
          <h1>Browse {typeLabel}</h1>
          {type !== 'modpack' && (
            <Select class="bh__target" ariaLabel="Install into" value={discoverTarget.value ?? ''} onChange={matchInstance} options={[{ value: '', label: 'Install into…' }, ...instances.value.map((i) => ({ value: i.id, label: i.name, hint: `${i.mcVersion} ${loaderLabel(i.loader)}` }))]} />
          )}
        </div>
        <div class="bh__right">
          <span class="bsrc" aria-label="Source"><i class="bsrc__dot" />Modrinth</span>
          <label class="input-wrap bsearch"><Icon icon={Search} size={16} /><input class="input" placeholder="Search for content" value={text} onInput={(e) => setText(e.currentTarget.value)} /></label>
        </div>
      </header>

      <div class="btabs" role="tablist">
        {TYPES.map(([t, label]) => <button key={t} type="button" role="tab" aria-selected={type === t} onClick={() => setType(t)}>{label}</button>)}
      </div>

      <div class="bwrap">
        <aside class="bcats" aria-label="Categories">
          <div class="eyebrow">Categories</div>
          <div class="bcats__list">
            {catList.map((c) => (
              <button key={c.name} type="button" class="bcat" aria-pressed={cats.includes(c.name)} onClick={() => toggleCat(c.name)}>
                <span>{c.name}</span>{cats.includes(c.name) && <Icon icon={Check} size={13} stroke={3} />}
              </button>
            ))}
            {catList.length === 0 && <span class="faint">No categories</span>}
          </div>
          {cats.length > 0 && <button type="button" class="bcats__clear" onClick={() => setCats([])}>Clear filters</button>}
        </aside>

        <section class="bmain">
          <div class="bbar">
            <span class="bbar__count">{error ? 'Couldn’t load results' : loading && hits.length === 0 ? 'Loading…' : `${formatCount(total)} results · page ${page} of ${pages}`}</span>
            <div class="bbar__ctl">
              <Select class="bbar__dd" ariaLabel="Minecraft version" align="right" value={mc ?? ''} onChange={(v) => setMc(v || null)} options={[{ value: '', label: 'Any version' }, ...releases.map((v) => ({ value: v.id, label: v.id }))]} />
              {(type === 'mod' || type === 'modpack') && (
                <Select class="bbar__dd" ariaLabel="Loader" align="right" value={loader ?? ''} onChange={(v) => setLoader((v || null) as LoaderType | null)} options={[{ value: '', label: 'Any loader' }, ...LOADERS.filter((l) => l !== 'vanilla').map((l) => ({ value: l as string, label: loaderLabel(l) }))]} />
              )}
              <Select class="bbar__dd" ariaLabel="Sort" align="right" value={sort} onChange={setSort} options={SORTS.map(([s, l]) => ({ value: s, label: l }))} />
              <div class="vtoggle" role="group" aria-label="Layout">
                <button type="button" aria-label="Grid" aria-pressed={view === 'grid'} onClick={() => setView('grid')}><Icon icon={LayoutGrid} size={16} /></button>
                <button type="button" aria-label="List" aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon icon={List} size={16} /></button>
              </div>
            </div>
          </div>

          <div class="blist-wrap" ref={scroller}>
            {error && hits.length === 0 ? (
              <EmptyState icon={Compass} title="Couldn’t reach Modrinth" action={<Button icon={RefreshCw} onClick={() => run(page)}>Try again</Button>}>{error}</EmptyState>
            ) : loading && hits.length === 0 ? (
              <div class="blist">{Array.from({ length: 8 }, (_, i) => <div key={i} class="prow prow--skel"><Skeleton w={48} h={48} r={12} /><div class="prow__main"><Skeleton w="35%" h={14} /><Skeleton w="70%" h={11} /></div></div>)}</div>
            ) : hits.length === 0 ? (
              <EmptyState icon={Search} title="No results">Try a different search, version or category.</EmptyState>
            ) : (
              <div class={`blist${view === 'grid' ? ' blist--grid' : ''}${loading ? ' is-loading' : ''}`}>
                {hits.map((h) => <ProjectRow key={h.id} hit={h} busy={installing === h.id} onInstall={() => install(h)} />)}
              </div>
            )}
          </div>

          <Pager page={page} pages={pages} onGo={(p) => setPage(Math.min(pages, Math.max(1, p)))} />
        </section>
      </div>
    </div>
  )
}
