import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { useAsync } from '../lib/hooks'
import type { Instance, JavaInstall, LogLine } from '../../shared/types'
import { api } from '../lib/api'
import { artCss } from '../lib/artwork'
import { formatPlayTime, lastPlayedLabel, loaderLabel, timeAgo } from '../lib/format'
import { attempt, contentVersion, game, instances, navigate, openCreateInstance, refreshInstances, route, selectedInstance, selectInstance, settings, system, toast } from '../lib/store'
import { InstanceBadges, LaunchStatus, PlayButton } from '../components/instances/Play'
import { Badge, Button, EmptyState, Field, Segmented, Slider } from '../components/ui/controls'
import { Icon } from '../components/ui/Icon'
import { Select } from '../components/ui/Select'
import { ConfirmModal, Dropdown } from '../components/ui/overlays'
import { ContentTab } from '../components/instances/ContentTab'
import { Download, Compass, Check, ChevronLeft, Copy, Ellipsis, FolderOpen, Layers, LayoutGrid, List, ListFilter, Plus, Search, Settings, Terminal, Trash2, Wrench, Eraser, Package, Upload } from '../components/ui/icon-set'

function InstanceMenu({ inst, onDelete }: { inst: Instance; onDelete: (i: Instance) => void }) {
  return (
    <Dropdown trigger={(t) => <Button variant="ghost" size="sm" iconOnly icon={Ellipsis} class="btn--glass" title="More" label={`More actions for ${inst.name}`} onClick={t} />}>
      {(close) => (
        <div style={{ width: '190px' }}>
          <button class="menu__item" onClick={() => { close(); navigate('library', inst.id, 'settings') }}><Icon icon={Wrench} size={16} /> Settings</button>
          <button class="menu__item" onClick={async () => { close(); await attempt(() => api.invoke('instances:duplicate', inst.id)); await refreshInstances() }}><Icon icon={Copy} size={16} /> Duplicate</button>
          <button class="menu__item" onClick={() => { close(); void attempt(() => api.invoke('instances:openFolder', inst.id)) }}><Icon icon={FolderOpen} size={16} /> Open folder</button>
          <div class="menu__sep" />
          <button class="menu__item menu__item--danger" onClick={() => { close(); onDelete(inst) }}><Icon icon={Trash2} size={16} /> Delete</button>
        </div>
      )}
    </Dropdown>
  )
}

const activate = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn() }
}

function VersionCard({ inst, selected, onDelete }: { inst: Instance; selected: boolean; onDelete: (i: Instance) => void }) {
  const select = () => selectInstance(inst.id)
  const running = game.value.instanceId === inst.id && game.value.phase === 'running'
  return (
    <div class="vcard" role="button" tabIndex={0} aria-pressed={selected} style={{ '--art': artCss(inst) }} onClick={select} onKeyDown={activate(select)}>
      <div class="vcard__clip"><div class="vcard__art" /><div class="vcard__shade" /></div>
      <span class={`ch${inst.origin === 'modpack' ? '' : ' ch--n'} vcard__chip`}>{inst.origin === 'modpack' ? 'Modpack' : inst.name}</span>
      {running && <span class="acard__live"><span />Running</span>}
      <div class="vcard__menu" onClick={(e) => e.stopPropagation()}><InstanceMenu inst={inst} onDelete={onDelete} /></div>
      <div class="vcard__text">
        <div class="vcard__title">{inst.mcVersion}</div>
        <div class="vcard__sub">{inst.mcVersion} · {loaderLabel(inst.loader)}</div>
      </div>
    </div>
  )
}

function VersionRow({ inst, selected, onDelete }: { inst: Instance; selected: boolean; onDelete: (i: Instance) => void }) {
  const select = () => selectInstance(inst.id)
  return (
    <div class="vrow" role="button" tabIndex={0} aria-pressed={selected} style={{ '--art': artCss(inst) }} onClick={select} onKeyDown={activate(select)}>
      <div class="vrow__thumb" />
      <div class="grow">
        <div class="vrow__name">{inst.name}</div>
        <div class="faint vrow__meta">{inst.mcVersion} · {loaderLabel(inst.loader)}</div>
      </div>
      <span class="dim vrow__played">{lastPlayedLabel(inst.lastPlayedAt)}</span>
      <span class="dim vrow__time">{formatPlayTime(inst.playTimeMs)}</span>
      <div onClick={(e) => e.stopPropagation()}><PlayButton instance={inst} size="sm" /></div>
      <div onClick={(e) => e.stopPropagation()}><InstanceMenu inst={inst} onDelete={onDelete} /></div>
    </div>
  )
}

function DetailsPanel({ inst, origin }: { inst: Instance; origin: string }) {
  return (
    <aside class="vdetail" key={inst.id} aria-label="Instance details">
      <div class="vdetail__art" style={{ '--art': artCss(inst) }}>
        <span class="vdetail__chip">{origin}</span>
      </div>
      <div class="vdetail__body">
        <h2 class="vdetail__name">{inst.name}</h2>
        <div class="vdetail__sub">{inst.mcVersion} · {loaderLabel(inst.loader)}</div>
        <dl class="vdetail__kv">
          <dt>Minecraft</dt><dd>{inst.mcVersion}</dd>
          <dt>Loader</dt><dd>{loaderLabel(inst.loader)}{inst.loaderVersion ? ` ${inst.loaderVersion}` : ''}</dd>
          <dt>Last played</dt><dd>{lastPlayedLabel(inst.lastPlayedAt)}</dd>
          <dt>Playtime</dt><dd>{formatPlayTime(inst.playTimeMs)}</dd>
        </dl>
        {inst.notes ? <p class="vdetail__desc">{inst.notes}</p> : <p class="vdetail__desc vdetail__desc--empty">No description yet. Add notes in the instance settings.</p>}
      </div>
      <div class="vdetail__foot">
        <LaunchStatus instanceId={inst.id} />
        <div class="vdetail__actions">
          <PlayButton instance={inst} class="btn--launch-fill" />
          <Button class="btn--glass btn--launch-side" iconOnly icon={Settings} title="Instance settings" label="Instance settings" onClick={() => navigate('library', inst.id, 'settings')} />
          <Button class="btn--glass btn--launch-side" iconOnly icon={FolderOpen} title="Open folder" label="Open instance folder" onClick={() => void attempt(() => api.invoke('instances:openFolder', inst.id))} />
        </div>
      </div>
    </aside>
  )
}

type Cat = 'all' | 'mintis' | 'custom' | 'modpack'
type SortKey = 'recent' | 'name' | 'version' | 'playtime'
const CATS: Array<[Cat, string]> = [['all', 'All'], ['mintis', 'Mintis'], ['custom', 'Custom'], ['modpack', 'Modpacks']]
const SORTS: Array<[SortKey, string]> = [['recent', 'Recently played'], ['name', 'Name'], ['version', 'Minecraft version'], ['playtime', 'Most played']]

const versionParts = (v: string) => v.split(/[.\-]/).map((n) => Number.parseInt(n, 10) || 0)
function compareVersionsDesc(a: string, b: string): number {
  const pa = versionParts(a)
  const pb = versionParts(b)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pb[i] ?? 0) - (pa[i] ?? 0)
    if (d) return d
  }
  return 0
}

function readView(): 'grid' | 'list' {
  try { return localStorage.getItem('versionsView') === 'list' ? 'list' : 'grid' } catch { return 'grid' }
}

function VersionsPage() {
  const [cat, setCat] = useState<Cat>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortKey>('recent')
  const [view, setView] = useState<'grid' | 'list'>(readView)
  const [del, setDel] = useState<Instance | null>(null)
  const [hasClient, setHasClient] = useState<Record<string, boolean>>({})

  const all = instances.value
  const idKey = all.map((i) => i.id).join(',')
  const cv = contentVersion.value
  useEffect(() => {
    let live = true
    void Promise.all(all.map((i) => api.invoke('client:info', i.id).then((r) => [i.id, r.installed] as const).catch(() => [i.id, false] as const))).then((e) => live && setHasClient(Object.fromEntries(e)))
    return () => { live = false }
  }, [idKey, cv]) // eslint-disable-line react-hooks/exhaustive-deps

  const setViewMode = (v: 'grid' | 'list') => {
    setView(v)
    try { localStorage.setItem('versionsView', v) } catch { /* storage unavailable – the choice just won't persist */ }
  }

  const matches = (i: Instance) => {
    if (cat === 'mintis' && !hasClient[i.id]) return false
    if (cat === 'custom' && i.origin === 'modpack') return false
    if (cat === 'modpack' && i.origin !== 'modpack') return false
    const needle = q.trim().toLowerCase()
    return !needle || i.name.toLowerCase().includes(needle) || i.mcVersion.includes(needle) || loaderLabel(i.loader).toLowerCase().includes(needle)
  }
  const list = all.filter(matches).sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name)
    if (sort === 'version') return compareVersionsDesc(a.mcVersion, b.mcVersion)
    if (sort === 'playtime') return b.playTimeMs - a.playTimeMs
    return (b.lastPlayedAt ?? b.createdAt) - (a.lastPlayedAt ?? a.createdAt)
  })
  const sel = selectedInstance()
  const origin = sel ? (sel.origin === 'modpack' ? 'Modpack' : hasClient[sel.id] ? 'Mintis' : 'Custom') : ''

  return (
    <div class="page page--versions">
      <div class="versions">
        <section class="versions__main">
          <div class="vhead">
            <div><h1>Profiles</h1><p>Pick a version, or launch one of your own instances.</p></div>
            <div class="row">
              <Button class="btn--glass" icon={Compass} onClick={() => navigate('discover')}>Browse mods</Button>
              <Button class="btn--glass" icon={Download} onClick={() => navigate('downloads')}>Downloads</Button>
              <Button class="btn--glass" icon={Upload} onClick={async () => { const i = await attempt(() => api.invoke('modpack:import'), 'Import failed'); if (i) { await refreshInstances(); selectInstance(i.id); toast('success', `Imported “${i.name}”`) } }}>Import .mrpack</Button>
              <Button variant="primary" icon={Plus} onClick={openCreateInstance}>New profile</Button>
            </div>
          </div>
          <div class="vtools">
            <div class="vtabs" role="tablist">
              {CATS.map(([c, label]) => <button key={c} type="button" role="tab" class="vtab" aria-selected={cat === c} onClick={() => setCat(c)}>{label}</button>)}
            </div>
            <div class="vtools__right">
              <div class="input-wrap vsearch"><Icon icon={Search} size={16} /><input class="input" placeholder="Search profiles…" aria-label="Search instances" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></div>
              <Dropdown trigger={(t, open) => <Button class="btn--glass" iconOnly icon={ListFilter} title="Sort" label="Sort instances" aria-expanded={open} onClick={t} />}>
                {(close) => (
                  <div style={{ width: '210px' }}>
                    <div class="menu__label">Sort by</div>
                    {SORTS.map(([k, label]) => <button key={k} type="button" class="menu__item" onClick={() => { setSort(k); close() }}><span class="grow">{label}</span>{sort === k && <Icon icon={Check} size={16} />}</button>)}
                  </div>
                )}
              </Dropdown>
              <div class="vview" role="group" aria-label="View">
                <button type="button" aria-pressed={view === 'list'} title="List view" aria-label="List view" onClick={() => setViewMode('list')}><Icon icon={List} size={17} /></button>
                <button type="button" aria-pressed={view === 'grid'} title="Grid view" aria-label="Grid view" onClick={() => setViewMode('grid')}><Icon icon={LayoutGrid} size={17} /></button>
              </div>
            </div>
          </div>
          <div class="versions__scroll">
            {all.length === 0 ? (
              <div class="card"><EmptyState icon={Layers} title="No instances yet" action={<Button variant="primary" icon={Plus} onClick={openCreateInstance}>Create an instance</Button>}>Each instance keeps its own Minecraft version, loader, mods, worlds and settings, so nothing ever gets mixed up.</EmptyState></div>
            ) : list.length === 0 ? (
              <div class="card"><EmptyState icon={Search} title="No matches">{q ? <>Nothing matches “{q}”.</> : 'No instances in this category yet.'}</EmptyState></div>
            ) : view === 'grid' ? (
              <div class="vgrid">{list.map((i) => <VersionCard key={i.id} inst={i} selected={sel?.id === i.id} onDelete={setDel} />)}</div>
            ) : (
              <div class="vlist">{list.map((i) => <VersionRow key={i.id} inst={i} selected={sel?.id === i.id} onDelete={setDel} />)}</div>
            )}
          </div>
        </section>
        {sel && <DetailsPanel inst={sel} origin={origin} />}
      </div>
      {del && <DeleteInstanceModal inst={del} onClose={() => setDel(null)} />}
    </div>
  )
}

export function DeleteInstanceModal({ inst, onClose, after }: { inst: Instance; onClose: () => void; after?: () => void }) {
  return (
    <ConfirmModal
      danger
      title={`Delete “${inst.name}”?`}
      confirmLabel="Move to trash"
      body="The instance folder — including its worlds, mods and settings — is moved to your system trash so you can still recover it."
      onClose={onClose}
      onConfirm={async () => {
        const ok = await attempt(() => api.invoke('instances:delete', inst.id).then(() => true))
        if (ok) {
          await refreshInstances()
          toast('success', `Moved “${inst.name}” to the trash`)
          after?.()
        }
      }}
    />
  )
}

// ---------- detail ----------
type Tab = 'overview' | 'content' | 'settings' | 'logs'

function ClientCard({ inst }: { inst: Instance }) {
  const { data, reload } = useAsync(() => api.invoke('client:info', inst.id), [inst.id])
  const [busy, setBusy] = useState(false)
  if (!data) return null
  return (
    <div class="card card--pad row" style={{ gap: 16 }}>
      <div class="chip-cover"><Icon icon={Layers} /></div>
      <div class="grow">
        <div style={{ fontWeight: 600 }}>Mintis Client <Badge tone={data.installed ? 'success' : 'neutral'}>{data.installed ? 'Installed' : 'Not installed'}</Badge></div>
        <div class="dim" style={{ fontSize: 13 }}>{data.reason ?? 'In-game menu with ClickGUI, HUD editor, keystrokes, CPS, zoom and more. Press Right Shift in-game.'}</div>
      </div>
      <Button variant={data.installed ? 'default' : 'primary'} disabled={!data.available} loading={busy} onClick={async () => {
        setBusy(true)
        const ok = await attempt(() => api.invoke('client:install', inst.id).then(() => true), 'Couldn’t install')
        setBusy(false)
        if (ok) { toast('success', data.installed ? 'Mintis Client reinstalled' : 'Mintis Client installed'); reload() }
      }}>{data.installed ? 'Reinstall' : 'Install'}</Button>
    </div>
  )
}

function Overview({ inst, onDelete }: { inst: Instance; onDelete: () => void }) {
  const [folder, setFolder] = useState('')
  const [notes, setNotes] = useState(inst.notes)
  useEffect(() => { api.invoke('instances:folder', inst.id).then(setFolder).catch(() => {}) }, [inst.id])
  return (
    <div class="stack" style={{ gap: '20px' }}>
      <div class="card kv">
        <span>Minecraft</span><span>{inst.mcVersion}</span>
        <span>Mod loader</span><span>{loaderLabel(inst.loader)}{inst.loaderVersion ? ` ${inst.loaderVersion}` : ''}</span>
        <span>Playtime</span><span>{formatPlayTime(inst.playTimeMs)}</span>
        <span>Last played</span><span>{timeAgo(inst.lastPlayedAt)}</span>
        <span>Folder</span><div class="row"><div class="path-box grow">{folder}</div><Button size="sm" icon={FolderOpen} onClick={() => api.invoke('instances:openFolder', inst.id)}>Open</Button></div>
      </div>
      <ClientCard inst={inst} />
      <Field label="Notes"><textarea class="input" style={{ fontFamily: 'var(--font-ui)', fontSize: '14px' }} value={notes} placeholder="Anything worth remembering about this instance" onInput={(e) => setNotes(e.currentTarget.value)} onBlur={() => notes !== inst.notes && attempt(() => api.invoke('instances:update', inst.id, { notes })).then(refreshInstances)} /></Field>
      <div class="row">
        <Button icon={Copy} onClick={async () => { const c = await attempt(() => api.invoke('instances:duplicate', inst.id)); if (c) { await refreshInstances(); toast('success', `Created “${c.name}”`) } }}>Duplicate</Button>
        <Button icon={Upload} onClick={async () => { const p = await attempt(() => api.invoke('modpack:export', inst.id), 'Export failed'); if (p) toast('success', `Exported to ${p}`) }}>Export .mrpack</Button>
        <Button variant="danger" icon={Trash2} onClick={onDelete}>Delete…</Button>
      </div>
    </div>
  )
}

function SettingsTab({ inst }: { inst: Instance }) {
  const sys = system.value!
  const globals = settings.value!.game
  const maxRam = Math.max(2048, Math.floor(sys.totalMemoryMb / 512) * 512)
  const [useGlobalMem, setUseGlobalMem] = useState(inst.memory === null)
  const [mem, setMem] = useState(inst.memory ?? globals.memory)
  const [useGlobalRes, setUseGlobalRes] = useState(inst.resolution === null)
  const [res, setRes] = useState(inst.resolution ?? globals.resolution)
  const [javaMode, setJavaMode] = useState(inst.java.mode)
  const [javaPath, setJavaPath] = useState(inst.java.path ?? '')
  const [jvm, setJvm] = useState(inst.jvmArgs)
  const [args, setArgs] = useState(inst.gameArgs)
  const [javas, setJavas] = useState<JavaInstall[] | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    if (javaMode === 'custom' && !javaPath) return toast('error', 'Choose a Java executable or switch to automatic.')
    setBusy(true)
    const ok = await attempt(() => api.invoke('instances:update', inst.id, {
      memory: useGlobalMem ? null : mem, resolution: useGlobalRes ? null : res,
      java: { mode: javaMode, path: javaMode === 'custom' ? javaPath : null }, jvmArgs: jvm, gameArgs: args
    }).then(() => true))
    setBusy(false)
    if (ok) { await refreshInstances(); toast('success', 'Instance settings saved') }
  }

  return (
    <div class="stack" style={{ gap: '20px' }}>
      <div class="card">
        <div class="setting-row setting-row--stack">
          <div class="row row--between">
            <div class="setting-row__text"><div class="setting-row__title">Memory</div><div class="setting-row__desc">More memory helps large modpacks, but too much can cause stutter. Allocating over ~8 GB rarely helps.</div></div>
            <Segmented value={useGlobalMem ? 'default' : 'custom'} options={['default', 'custom']} onChange={(v) => setUseGlobalMem(v === 'default')} />
          </div>
          {useGlobalMem ? <span class="dim">Using the global default: {globals.memory.min}–{globals.memory.max} MB</span> : (
            <div class="stack" style={{ gap: '6px' }}>
              <div class="row row--between"><span class="dim">Maximum</span><strong>{(mem.max / 1024).toFixed(1)} GB</strong></div>
              <Slider min={1024} max={maxRam} step={256} value={mem.max} onChange={(v) => setMem({ min: Math.min(mem.min, v), max: v })} />
              <div class="faint" style={{ fontSize: '12px' }}>System memory: {(sys.totalMemoryMb / 1024).toFixed(0)} GB · Starts with {Math.min(mem.min, mem.max)} MB</div>
            </div>
          )}
        </div>
        <div class="setting-row setting-row--stack">
          <div class="row row--between">
            <div class="setting-row__text"><div class="setting-row__title">Java</div><div class="setting-row__desc">Automatic downloads the Java version this Minecraft release needs.</div></div>
            <Segmented value={javaMode} options={['auto', 'custom']} onChange={setJavaMode} />
          </div>
          {javaMode === 'custom' && (
            <div class="stack" style={{ gap: '10px' }}>
              <div class="row">
                <input class="input" placeholder="Path to java executable" value={javaPath} onInput={(e) => setJavaPath(e.currentTarget.value)} />
                <Button onClick={async () => { const p = await api.invoke('app:pickFile', 'Choose Java executable'); if (p) setJavaPath(p) }}>Browse</Button>
                <Button onClick={async () => setJavas(await attempt(() => api.invoke('java:detect')) ?? [])}>Detect</Button>
              </div>
              {javas && (javas.length === 0 ? <span class="faint">No Java installations found.</span> : (
                <Select class="dd--block" ariaLabel="Detected Java installations" placeholder="Select a detected installation…" value={javaPath} onChange={setJavaPath} options={[{ value: '', label: 'Select a detected installation…' }, ...javas.map((j) => ({ value: j.path, label: `Java ${j.major} (${j.version}, ${j.arch})`, hint: j.path }))]} />
              ))}
            </div>
          )}
        </div>
        <div class="setting-row setting-row--stack">
          <div class="row row--between">
            <div class="setting-row__text"><div class="setting-row__title">Window size</div></div>
            <Segmented value={useGlobalRes ? 'default' : 'custom'} options={['default', 'custom']} onChange={(v) => setUseGlobalRes(v === 'default')} />
          </div>
          {useGlobalRes ? <span class="dim">Using the global default: {globals.resolution.width}×{globals.resolution.height}{globals.resolution.fullscreen ? ' fullscreen' : ''}</span> : (
            <div class="row">
              <input class="input" type="number" style={{ width: '110px' }} value={res.width} onInput={(e) => setRes({ ...res, width: Number(e.currentTarget.value) })} /><span class="dim">×</span>
              <input class="input" type="number" style={{ width: '110px' }} value={res.height} onInput={(e) => setRes({ ...res, height: Number(e.currentTarget.value) })} />
              <label class="row dim" style={{ gap: '8px' }}><input type="checkbox" checked={res.fullscreen} onChange={(e) => setRes({ ...res, fullscreen: e.currentTarget.checked })} /> Fullscreen</label>
            </div>
          )}
        </div>
        <div class="setting-row setting-row--stack">
          <Field label="JVM arguments" hint="Added after the global arguments. -Xms/-Xmx are ignored here – use the memory control above."><textarea class="input" value={jvm} placeholder="-XX:+UseG1GC" onInput={(e) => setJvm(e.currentTarget.value)} /></Field>
          <Field label="Game arguments" hint="Advanced. Passed straight to Minecraft."><textarea class="input" value={args} onInput={(e) => setArgs(e.currentTarget.value)} /></Field>
        </div>
      </div>
      <div class="row" style={{ justifyContent: 'flex-end' }}><Button variant="primary" loading={busy} onClick={save}>Save changes</Button></div>
    </div>
  )
}

function LogsTab({ inst }: { inst: Instance }) {
  const [lines, setLines] = useState<LogLine[]>([])
  const [level, setLevel] = useState<'all' | 'warn' | 'error'>('all')
  const [q, setQ] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const stick = useRef(true)

  useEffect(() => {
    let live = true
    api.invoke('game:logs', inst.id).then((l) => live && setLines(l))
    const off = api.on('game:log', (l) => l.instanceId === inst.id && setLines((p) => [...p.slice(-2999), l]))
    const offState = api.on('game:state', (s) => s.instanceId === inst.id && s.phase === 'preparing' && setLines([]))
    return () => { live = false; off(); offState() }
  }, [inst.id])

  const shown = useMemo(() => lines.filter((l) => (level === 'all' || (level === 'warn' ? l.level !== 'info' : l.level === 'error')) && l.text.toLowerCase().includes(q.toLowerCase())), [lines, level, q])
  useEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight }, [shown])
  const g = game.value
  const crashed = g.instanceId === inst.id && g.phase === 'error' && g.exitCode !== null

  return (
    <div class="stack">
      {crashed && (
        <div class="card card--pad row" style={{ borderColor: 'color-mix(in srgb, var(--danger) 35%, transparent)' }}>
          <Badge tone="danger">Crashed</Badge><span class="grow">Minecraft exited with code {g.exitCode}. The log below shows what happened last.</span>
          <Button size="sm" icon={FolderOpen} onClick={() => api.invoke('instances:folder', inst.id).then((f) => api.invoke('app:openPath', `${f}/crash-reports`).catch(() => api.invoke('app:openPath', f)))}>Crash reports</Button>
        </div>
      )}
      <div class="row">
        <Segmented value={level} options={['all', 'warn', 'error']} onChange={setLevel} />
        <div class="input-wrap grow"><Icon icon={Search} size={16} /><input class="input" placeholder="Filter log" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></div>
        <Button icon={Copy} disabled={!shown.length} onClick={() => navigator.clipboard.writeText(shown.map((l) => l.text).join('\n')).then(() => toast('success', 'Log copied'))}>Copy</Button>
        <Button icon={Eraser} disabled={!lines.length} onClick={() => setLines([])}>Clear view</Button>
      </div>
      <div class="log-view" ref={box} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40 }}>
        {shown.length === 0 ? <span class="faint">No output yet. Launch the instance to see Minecraft’s log here.</span> : shown.map((l, i) => (
          <div key={i} class={l.level}><span class="ts">{new Date(l.ts).toLocaleTimeString()}</span>{l.text}</div>
        ))}
      </div>
    </div>
  )
}

function InstanceDetail({ id }: { id: string }) {
  const inst = instances.value.find((i) => i.id === id)
  const [tab, setTab] = useState<Tab>(() => (['overview', 'content', 'settings', 'logs'] as const).find((t) => t === route.value.section) ?? 'overview')
  const [del, setDel] = useState(false)
  if (!inst) return <div class="page"><div class="page__inner"><div class="card"><EmptyState icon={Layers} title="Instance not found"><Button onClick={() => navigate('library')}>Back to versions</Button></EmptyState></div></div></div>
  return (
    <div class="page">
      <div class="page__inner">
        <button class="back" onClick={() => navigate('library')}><Icon icon={ChevronLeft} size={16} /> Versions</button>
        <div class="detail-head" style={{ '--art': artCss(inst) }}>
          <div class="detail-head__art" />
          <div class="detail-head__shade" />
          <div class="detail-head__body">
            <div class="stack" style={{ gap: '10px' }}><h1 class="detail-head__title">{inst.name}</h1><InstanceBadges instance={inst} /></div>
            <PlayButton instance={inst} class="btn--launch" />
          </div>
          <LaunchStatus instanceId={inst.id} />
        </div>
        <div class="tabs" role="tablist">
          {([['overview', 'Overview', Layers], ['content', 'Content', Package], ['settings', 'Settings', Wrench], ['logs', 'Logs', Terminal]] as const).map(([t, label, ic]) => (
            <button key={t} class="tab" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}><Icon icon={ic} size={16} />{label}</button>
          ))}
        </div>
        {tab === 'overview' && <Overview inst={inst} onDelete={() => setDel(true)} />}
        {tab === 'content' && <ContentTab inst={inst} />}
        {tab === 'settings' && <SettingsTab inst={inst} />}
        {tab === 'logs' && <LogsTab inst={inst} />}
      </div>
      {del && <DeleteInstanceModal inst={inst} onClose={() => setDel(false)} after={() => navigate('library')} />}
    </div>
  )
}

export function Library() {
  const r = route.value
  return r.instanceId ? <InstanceDetail id={r.instanceId} key={r.instanceId} /> : <VersionsPage />
}
