import { useEffect, useMemo, useState } from 'preact/hooks'
import { LOADERS, type Instance, type LoaderType, type LoaderVersionEntry, type McVersionEntry } from '../../../shared/types'
import { api, errorMessage } from '../../lib/api'
import { loaderLabel } from '../../lib/format'
import { attempt, refreshInstances, selectInstance } from '../../lib/store'
import { Button, Field, Segmented, Skeleton } from '../ui/controls'
import { Select } from '../ui/Select'

export function CreateInstanceForm({ onCreated, submitLabel = 'Create instance', initialName = '' }: { onCreated: (i: Instance) => void; submitLabel?: string; initialName?: string }) {
  const [versions, setVersions] = useState<McVersionEntry[] | null>(null)
  const [verError, setVerError] = useState<string | null>(null)
  const [snapshots, setSnapshots] = useState(false)
  const [name, setName] = useState(initialName)
  const [mc, setMc] = useState('')
  const [loader, setLoader] = useState<LoaderType>('fabric')
  const [loaderVersions, setLoaderVersions] = useState<LoaderVersionEntry[] | null>(null)
  const [loaderVersion, setLoaderVersion] = useState('')
  const [loaderError, setLoaderError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = () => {
    setVerError(null)
    setVersions(null)
    api.invoke('versions:minecraft').then(setVersions).catch((e) => setVerError(errorMessage(e)))
  }
  useEffect(load, [])

  const shown = useMemo(() => (versions ?? []).filter((v) => v.type === 'release' || (snapshots && v.type === 'snapshot')), [versions, snapshots])
  useEffect(() => {
    if (shown.length && !shown.some((v) => v.id === mc)) setMc((shown.find((v) => v.type === 'release') ?? shown[0]).id)
  }, [shown])

  useEffect(() => {
    setLoaderVersion('')
    setLoaderError(null)
    if (loader === 'vanilla') return setLoaderVersions([])
    if (!mc) return setLoaderVersions(null)
    let stale = false
    setLoaderVersions(null)
    api
      .invoke('versions:loader', loader, mc)
      .then((l) => {
        if (stale) return
        setLoaderVersions(l)
        setLoaderVersion((l.find((x) => x.stable) ?? l[0])?.version ?? '')
      })
      .catch((e) => !stale && (setLoaderVersions([]), setLoaderError(errorMessage(e))))
    return () => {
      stale = true
    }
  }, [loader, mc])

  const noLoader = loader !== 'vanilla' && loaderVersions !== null && loaderVersions.length === 0
  const canCreate = !!name.trim() && !!mc && (loader === 'vanilla' || !!loaderVersion) && !busy

  const submit = async () => {
    setBusy(true)
    const inst = await attempt(() => api.invoke('instances:create', { name, mcVersion: mc, loader, loaderVersion: loader === 'vanilla' ? null : loaderVersion }))
    setBusy(false)
    if (inst) {
      await refreshInstances()
      selectInstance(inst.id)
      onCreated(inst)
    }
  }

  return (
    <div class="stack" style={{ gap: '16px' }}>
      <Field label="Name">
        <input class="input" value={name} maxLength={48} placeholder="My survival world" autoFocus onInput={(e) => setName(e.currentTarget.value)} />
      </Field>

      <Field label="Mod loader" hint="Vanilla runs plain Minecraft. Other loaders let you install mods.">
        <Segmented value={loader} options={LOADERS} onChange={(l) => setLoader(l)} />
      </Field>

      <div class="row" style={{ alignItems: 'flex-start' }}>
        <div class="grow">
          <Field label="Minecraft version">
            {versions === null && !verError ? (
              <Skeleton h={38} />
            ) : verError ? (
              <div class="row"><span style={{ color: 'var(--danger)', fontSize: '13px' }}>Couldn’t load versions. {verError}</span><Button size="sm" onClick={load}>Retry</Button></div>
            ) : (
              <Select class="dd--block" ariaLabel="Minecraft version" value={mc} onChange={setMc} options={shown.map((v) => ({ value: v.id, label: v.id }))} />
            )}
          </Field>
        </div>
        {loader !== 'vanilla' && (
          <div class="grow">
            <Field label={`${loaderLabel(loader)} version`}>
              {loaderVersions === null ? (
                <Skeleton h={38} />
              ) : (
                <Select class="dd--block" ariaLabel={`${loaderLabel(loader)} version`} value={loaderVersion} disabled={noLoader} onChange={setLoaderVersion} options={loaderVersions.map((v) => ({ value: v.version, label: v.version, hint: v.stable ? undefined : 'unstable' }))} />
              )}
            </Field>
          </div>
        )}
      </div>

      <label class="row" style={{ gap: '8px', fontSize: '13px', color: 'var(--text-dim)' }}>
        <input type="checkbox" checked={snapshots} onChange={(e) => setSnapshots(e.currentTarget.checked)} /> Show snapshots
      </label>

      {(noLoader || loaderError) && (
        <div style={{ color: 'var(--warn)', fontSize: '13px' }}>
          {loaderError ? `Couldn’t load ${loaderLabel(loader)} versions: ${loaderError}` : `${loaderLabel(loader)} isn’t available for Minecraft ${mc}. Choose another version or loader.`}
        </div>
      )}

      <div class="row" style={{ justifyContent: 'flex-end' }}>
        <Button variant="primary" disabled={!canCreate || noLoader} loading={busy} onClick={submit}>{submitLabel}</Button>
      </div>
    </div>
  )
}
