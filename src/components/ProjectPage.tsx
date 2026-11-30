import { useEffect, useMemo, useState } from 'preact/hooks'
import type { ProjectDetail, ProjectMember, ProjectVersion } from '../../shared/types'
import { api } from '../lib/api'
import { dateLabel, formatCount, loaderLabel, timeAgoIso } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { renderMarkdown } from '../lib/markdown'
import { discoverTarget, installContent, installModpack, instances, navigate, projectModal, route } from '../lib/store'
import { Badge, Button, EmptyState, Skeleton } from './ui/controls'
import { Icon } from './ui/Icon'
import { Select } from './ui/Select'
import { ProjectIcon } from './ui/ProjectIcon'
import { Calendar, ChevronLeft, Clock, Download, ExternalLink, Scale, TriangleAlert, Users } from './ui/icon-set'

const open = (url: string) => void api.invoke('app:openExternal', url)

function Body({ p }: { p: ProjectDetail }) {
  const html = useMemo(() => renderMarkdown(p.body), [p.body])
  return (
    <div class="markdown selectable" dangerouslySetInnerHTML={{ __html: html }} onClick={(e) => {
      const a = (e.target as HTMLElement).closest('a')
      if (a) { e.preventDefault(); const href = a.getAttribute('href'); if (href) open(href) }
    }} />
  )
}

function Gallery({ p }: { p: ProjectDetail }) {
  const [shot, setShot] = useState(0)
  if (p.gallery.length === 0) return null
  return (
    <div class="stack" style={{ gap: '8px' }}>
      <div class="eyebrow">Gallery</div>
      <img class="gallery__main" src={p.gallery[shot]?.url} alt={p.gallery[shot]?.title ?? ''} />
      {p.gallery.length > 1 && <div class="gallery__thumbs">{p.gallery.map((g, i) => <button key={g.url} type="button" aria-pressed={i === shot} onClick={() => setShot(i)}><img src={g.url} alt="" loading="lazy" /></button>)}</div>}
    </div>
  )
}

function Versions({ p }: { p: ProjectDetail }) {
  const target = instances.value.find((i) => i.id === discoverTarget.value) ?? null
  const [all, setAll] = useState(false)
  const filter = !all && target ? { mcVersion: target.mcVersion, loader: target.loader } : { mcVersion: null, loader: null }
  const { data, loading, error, reload } = useAsync(() => api.invoke('modrinth:versions', p.id, filter), [p.id, all, target?.id])
  const [busy, setBusy] = useState<string | null>(null)
  const isPack = p.projectType === 'modpack'

  const install = async (v: ProjectVersion) => {
    setBusy(v.id)
    if (isPack) { const i = await installModpack(p.id, v.id); if (i) { projectModal.value = null; navigate('library', i.id) } }
    else if (target) await installContent(target.id, p.id, v.id)
    setBusy(null)
  }
  return (
    <div class="stack">
      {!isPack && (
        <div class="row" style={{ gap: '10px' }}>
          <Select class="dd--280" ariaLabel="Target instance" placeholder="Choose an instance…" value={discoverTarget.value ?? ''} onChange={(v) => (discoverTarget.value = v || null)} options={[{ value: '', label: 'Choose an instance…' }, ...instances.value.map((i) => ({ value: i.id, label: i.name }))]} />
          {target && <label class="row dim" style={{ gap: '6px', fontSize: '13px' }}><input type="checkbox" checked={all} onChange={(e) => setAll(e.currentTarget.checked)} />Show all versions</label>}
        </div>
      )}
      {loading && !data ? <Skeleton h={120} r={12} /> : error ? (
        <EmptyState icon={TriangleAlert} title="Couldn’t load versions" action={<Button onClick={reload}>Retry</Button>}>{error}</EmptyState>
      ) : (data ?? []).length === 0 ? (
        <EmptyState icon={TriangleAlert} title="No matching versions">{target && !all ? `Nothing is published for Minecraft ${target.mcVersion} (${loaderLabel(target.loader)}).` : 'This project has no published versions.'}</EmptyState>
      ) : (
        <div class="pvers">{(data ?? []).slice(0, 40).map((v) => (
          <div key={v.id} class="pver">
            <div class="grow">
              <div class="pver__name">{v.name || v.versionNumber}</div>
              <div class="faint pver__meta">{v.versionNumber} · {v.gameVersions.slice(-3).join(', ')} · {v.loaders.map(loaderLabel).join(', ')} · {timeAgoIso(v.datePublished)}</div>
            </div>
            <Badge tone={v.channel === 'release' ? 'success' : v.channel === 'beta' ? 'warn' : 'danger'}>{v.channel}</Badge>
            <Button size="sm" variant="primary" icon={Download} loading={busy === v.id} disabled={!isPack && !target} title={!isPack && !target ? 'Choose an instance first' : undefined} onClick={() => install(v)}>Install</Button>
          </div>
        ))}</div>
      )}
    </div>
  )
}

function Authors({ members }: { members: ProjectMember[] }) {
  return (
    <div class="pbox">
      <h3 class="pbox__h">Authors</h3>
      {members.map((m) => (
        <div key={m.name} class="pauth">
          {m.avatarUrl ? <img src={m.avatarUrl} alt="" width={34} height={34} loading="lazy" /> : <span class="pauth__ph"><Icon icon={Users} size={16} /></span>}
          <div><b>{m.name}</b><small>{m.role}</small></div>
        </div>
      ))}
    </div>
  )
}

/** Full-page project view (opened by clicking a result): left info column, right About / Versions. Sits on top of the page it was opened from. */
export function ProjectPage({ id }: { id: string }) {
  const { data: p, error, loading, reload } = useAsync(() => api.invoke('modrinth:project', id), [id])
  const team = useAsync(() => api.invoke('modrinth:members', id), [id])
  const [tab, setTab] = useState<'about' | 'versions'>('about')
  const [installing, setInstalling] = useState(false)
  const target = instances.value.find((i) => i.id === discoverTarget.value) ?? null
  const close = () => (projectModal.value = null)
  const fromBrowse = route.value.page === 'discover'

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const isPack = p?.projectType === 'modpack'
  const installLatest = async () => {
    if (!p) return
    setInstalling(true)
    if (isPack) { const i = await installModpack(p.id); if (i) { projectModal.value = null; navigate('library', i.id) } }
    else if (target) await installContent(target.id, p.id)
    setInstalling(false)
  }
  const versionsShown = p ? [...p.gameVersions].reverse() : []
  const typeWord = p ? { mod: 'Mod', modpack: 'Modpack', resourcepack: 'Resource pack', shader: 'Shader' }[p.projectType] : ''
  const links: Array<[string, string | null]> = p ? [['Source code', p.sourceUrl], ['Issue tracker', p.issuesUrl], ['Wiki', p.wikiUrl], ['Discord', p.discordUrl]] : []

  return (
    <div class="ppage" role="dialog" aria-label={p?.title ?? 'Project'}>
      <div class="ppage__scroll">
        <button type="button" class="back" onClick={close}><Icon icon={ChevronLeft} size={16} /> {fromBrowse ? 'Back to Browser' : 'Back'}</button>

        {loading && !p ? (
          <div class="pgrid"><div class="stack"><Skeleton h={300} r={16} /><Skeleton h={120} r={16} /></div><Skeleton h={420} r={16} /></div>
        ) : error || !p ? (
          <EmptyState icon={TriangleAlert} title="Couldn’t load this project" action={<Button onClick={reload}>Retry</Button>}>{error}</EmptyState>
        ) : (
          <div class="pgrid">
            <aside class="pside">
              <div class="pbox pbox--hero">
                <div class="phero">
                  {p.iconUrl && <i class="phero__bg" style={{ backgroundImage: `url("${p.iconUrl}")` }} />}
                  <ProjectIcon url={p.iconUrl} size={72} />
                </div>
                <div class="pbox__body">
                  <h2 class="ptitle">{p.title}</h2>
                  <a href="#" class="plink-src" onClick={(e) => { e.preventDefault(); open(`https://modrinth.com/${p.projectType}/${p.slug}`) }}>{typeWord} on Modrinth</a>
                  <p class="pdesc">{p.description}</p>
                  <span class="pstat"><Icon icon={Download} size={14} />{formatCount(p.downloads)} downloads</span>
                </div>
              </div>

              {!isPack && (
                <Select class="dd--block" ariaLabel="Install into" value={discoverTarget.value ?? ''} onChange={(v) => (discoverTarget.value = v || null)} options={[{ value: '', label: 'Install into…' }, ...instances.value.map((i) => ({ value: i.id, label: i.name, hint: `${i.mcVersion} ${loaderLabel(i.loader)}` }))]} />
              )}
              <Button class="pinstall" variant="primary" loading={installing} disabled={!isPack && !target} icon={Download} onClick={installLatest}>{isPack ? 'Install pack' : target ? 'Install latest' : 'Choose an instance'}</Button>

              {(team.data?.length ?? 0) > 0 && <Authors members={team.data!} />}

              <div class="pbox">
                <h3 class="pbox__h">Details</h3>
                {versionsShown.length > 0 && (
                  <div class="pdet">
                    <span class="pdet__k">Versions</span>
                    <div class="pchips">{versionsShown.slice(0, 14).map((v) => <span key={v} class="pchip">{v}</span>)}{versionsShown.length > 14 && <span class="pchip pchip--more">+{versionsShown.length - 14}</span>}</div>
                  </div>
                )}
                {p.loaders.length > 0 && (
                  <div class="pdet">
                    <span class="pdet__k">Loaders</span>
                    <div class="pchips">{p.loaders.map((l) => <span key={l} class="pchip">{loaderLabel(l)}</span>)}</div>
                  </div>
                )}
                {(p.clientSide !== 'unknown' || p.serverSide !== 'unknown') && (
                  <div class="pdet">
                    <span class="pdet__k">Environment</span>
                    <div class="pchips">{p.clientSide !== 'unknown' && <span class="pchip">Client: {p.clientSide}</span>}{p.serverSide !== 'unknown' && <span class="pchip">Server: {p.serverSide}</span>}</div>
                  </div>
                )}
                {p.license && <div class="pmeta"><Icon icon={Scale} size={14} /><span class="pmeta__k">License</span><b>{p.license}</b></div>}
                <div class="pmeta"><Icon icon={Calendar} size={14} /><span class="pmeta__k">Created</span><b>{dateLabel(p.published)}</b></div>
                <div class="pmeta"><Icon icon={Clock} size={14} /><span class="pmeta__k">Updated</span><b>{dateLabel(p.updated)}</b></div>
              </div>

              {links.some(([, u]) => u) && (
                <div class="pbox">
                  <h3 class="pbox__h">Links</h3>
                  {links.filter(([, u]) => u).map(([label, url]) => <a key={label} href="#" class="plink" onClick={(e) => { e.preventDefault(); open(url!) }}><Icon icon={ExternalLink} size={14} />{label}</a>)}
                </div>
              )}
            </aside>

            <section class="pmain">
              <div class="ptabs" role="tablist">
                <button type="button" role="tab" aria-selected={tab === 'about'} onClick={() => setTab('about')}>About</button>
                <button type="button" role="tab" aria-selected={tab === 'versions'} onClick={() => setTab('versions')}>Versions</button>
              </div>
              <div class="pcard">
                {tab === 'about' ? (<><Body p={p} /><Gallery p={p} /></>) : <Versions p={p} />}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
