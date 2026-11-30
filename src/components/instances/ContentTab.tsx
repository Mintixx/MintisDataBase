import { useEffect, useMemo, useState } from 'preact/hooks'
import type { ContentKind, ContentUpdate, InstalledContent, Instance } from '../../../shared/types'
import { api } from '../../lib/api'
import { formatBytes } from '../../lib/format'
import { useAsync } from '../../lib/hooks'
import { attempt, contentVersion, discoverTarget, game, isBusy, navigate, openProject, toast } from '../../lib/store'
import { Badge, Button, EmptyState, Skeleton, Toggle } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { ProjectIcon } from '../ui/ProjectIcon'
import { ConfirmModal } from '../ui/overlays'
import { Compass, Eraser, Package, RefreshCw, Search, Trash2, TriangleAlert, ArrowDownToLine } from '../ui/icon-set'

const KINDS: Array<[ContentKind, string]> = [['mod', 'Mods'], ['resourcepack', 'Resource packs'], ['shader', 'Shaders']]

export function ContentTab({ inst }: { inst: Instance }) {
  const [kind, setKind] = useState<ContentKind>('mod')
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [updates, setUpdates] = useState<ContentUpdate[] | null>(null)
  const [checking, setChecking] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [confirm, setConfirm] = useState<string[] | null>(null)
  const locked = isBusy() && game.value.instanceId === inst.id
  const { data, loading, error, reload } = useAsync(() => api.invoke('content:list', inst.id, kind), [inst.id, kind, contentVersion.value])
  useEffect(() => { setSel(new Set()); setQ('') }, [kind])

  const items = useMemo(() => (data ?? []).filter((i) => i.name.toLowerCase().includes(q.toLowerCase()) || i.filename.toLowerCase().includes(q.toLowerCase())), [data, q])
  const updateFor = (f: InstalledContent) => updates?.find((u) => u.filename === f.filename)
  const selected = items.filter((i) => sel.has(i.filename))
  const toggleSel = (f: string) => setSel((p) => { const n = new Set(p); n.has(f) ? n.delete(f) : n.add(f); return n })

  const act = async (fn: () => Promise<unknown>, ok?: string) => { const r = await attempt(fn); if (r !== undefined) { if (ok) toast('success', ok); setSel(new Set()); reload() } }
  const setEnabled = (files: string[], on: boolean) => act(() => api.invoke('content:toggle', inst.id, kind, files, on))

  const check = async () => {
    setChecking(true)
    const u = await attempt(() => api.invoke('content:updates', inst.id), 'Couldn’t check for updates')
    setChecking(false)
    if (u) { setUpdates(u); toast(u.length ? 'info' : 'success', u.length ? `${u.length} update${u.length === 1 ? '' : 's'} available` : 'Everything is up to date') }
  }
  const applyUpdates = async (files: string[]) => {
    setUpdating(true)
    const r = await attempt(() => api.invoke('content:update', inst.id, files), 'Update failed')
    setUpdating(false)
    if (r) { toast('success', `Updated ${r.installed.length} item${r.installed.length === 1 ? '' : 's'}`); setUpdates(null); contentVersion.value++ }
  }

  return (
    <div class="stack">
      <div class="row row--between">
        <div class="segmented">{KINDS.map(([k, l]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div>
        <div class="row">
          <Button icon={RefreshCw} loading={checking} onClick={check}>Check updates</Button>
          <Button variant="primary" icon={Compass} onClick={() => { discoverTarget.value = inst.id; navigate('discover') }}>Add content</Button>
        </div>
      </div>
      {locked && <div class="card card--pad row"><Icon icon={TriangleAlert} /><span>Close Minecraft to change this instance’s content.</span></div>}
      {updates && updates.length > 0 && (
        <div class="card card--pad row"><Badge tone="accent">{updates.length} updates</Badge><span class="grow dim">{updates.map((u) => u.name).slice(0, 4).join(', ')}{updates.length > 4 ? '…' : ''}</span><Button size="sm" variant="primary" loading={updating} disabled={locked} icon={ArrowDownToLine} onClick={() => applyUpdates(updates.map((u) => u.filename))}>Update all</Button></div>
      )}
      <div class="row">
        <div class="input-wrap grow"><Icon icon={Search} size={16} /><input class="input" placeholder="Search installed" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></div>
        {selected.length > 0 && (
          <>
            <span class="dim">{selected.length} selected</span>
            <Button size="sm" disabled={locked} onClick={() => setEnabled(selected.map((s) => s.filename), true)}>Enable</Button>
            <Button size="sm" disabled={locked} onClick={() => setEnabled(selected.map((s) => s.filename), false)}>Disable</Button>
            <Button size="sm" variant="danger" icon={Trash2} disabled={locked} onClick={() => setConfirm(selected.map((s) => s.filename))}>Remove</Button>
          </>
        )}
      </div>

      {loading && !data ? <div class="card"><div class="stack" style={{ padding: '16px' }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={44} />)}</div></div> : error ? (
        <div class="card"><EmptyState icon={TriangleAlert} title="Couldn’t read this folder" action={<Button onClick={reload}>Retry</Button>}>{error}</EmptyState></div>
      ) : items.length === 0 ? (
        <div class="card"><EmptyState icon={Package} title={q ? 'No matches' : `No ${KINDS.find(([k]) => k === kind)![1].toLowerCase()} installed`} action={!q && <Button variant="primary" icon={Compass} onClick={() => { discoverTarget.value = inst.id; navigate('discover') }}>Browse Modrinth</Button>}>
          {q ? `Nothing matches “${q}”.` : inst.loader === 'vanilla' && kind === 'mod' ? 'Vanilla instances can’t load mods. Use a Fabric, Quilt, Forge or NeoForge instance.' : 'Add content from Modrinth, or drop files into the folder.'}
        </EmptyState></div>
      ) : (
        <div class="card">
          <div class="content-head">
            <input type="checkbox" aria-label="Select all" checked={selected.length === items.length} onChange={(e) => setSel(e.currentTarget.checked ? new Set(items.map((i) => i.filename)) : new Set())} />
            <span class="faint">{items.length} item{items.length === 1 ? '' : 's'}</span>
          </div>
          {items.map((f) => {
            const up = updateFor(f)
            return (
              <div key={f.filename} class="content-row" style={{ opacity: f.enabled ? 1 : 0.55 }}>
                <input type="checkbox" aria-label={`Select ${f.name}`} checked={sel.has(f.filename)} onChange={() => toggleSel(f.filename)} />
                <ProjectIcon url={f.iconUrl} size={40} />
                <div class="grow" style={{ cursor: f.projectId ? 'pointer' : 'default' }} onClick={() => f.projectId && openProject(f.projectId)}>
                  <div class="row" style={{ gap: '8px' }}><strong class="content-row__name">{f.name}</strong>{f.version && <span class="faint" style={{ fontSize: '12.5px' }}>{f.version}</span>}</div>
                  <div class="dim content-row__desc">{f.description || f.filename}</div>
                </div>
                <div class="row" style={{ gap: '6px' }}>
                  {f.compatible === false && <Badge tone="danger" >Incompatible</Badge>}
                  {up && <Badge tone="accent">→ {up.newVersionNumber}</Badge>}
                  <Badge tone={f.source === 'modrinth' ? 'success' : 'neutral'}>{f.source === 'modrinth' ? 'Modrinth' : 'Local'}</Badge>
                  <span class="faint" style={{ fontSize: '12px', width: '58px', textAlign: 'right' }}>{formatBytes(f.size)}</span>
                </div>
                {up && <Button size="sm" loading={updating} disabled={locked} onClick={() => applyUpdates([f.filename])}>Update</Button>}
                <Toggle label={`${f.enabled ? 'Disable' : 'Enable'} ${f.name}`} checked={f.enabled} onChange={(on) => !locked && setEnabled([f.filename], on)} />
                <Button size="sm" variant="ghost" iconOnly icon={Eraser} title="Remove" disabled={locked} onClick={() => setConfirm([f.filename])} />
              </div>
            )
          })}
        </div>
      )}
      {confirm && <ConfirmModal danger title={`Remove ${confirm.length} item${confirm.length === 1 ? '' : 's'}?`} confirmLabel="Remove" body="The files are deleted from this instance. You can reinstall them from Modrinth at any time." onClose={() => setConfirm(null)} onConfirm={() => act(() => api.invoke('content:remove', inst.id, kind, confirm), 'Removed')} />}
    </div>
  )
}
