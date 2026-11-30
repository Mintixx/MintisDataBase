import { useEffect, useRef, useState } from 'preact/hooks'
import type { CapeEntry, WardrobeSlot } from '../../../shared/types'
import steveTexture from '../../static/skins/steve.png?inline'
import alexTexture from '../../static/skins/alex.png?inline'
import { api } from '../../lib/api'
import { activeAccount, attempt, toast, wardrobe, wardrobeKey } from '../../lib/store'
import { Button } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { Check, Plus, Trash2, Upload, X } from '../ui/icon-set'
import { Modal } from '../ui/overlays'
import { SkinCanvas, type WardrobePreviewSkin } from './SkinCanvas'
import { invalidateSkin, loadSkin } from '../ui/Avatar'

const MAX_BYTES = 25 * 1024
const DEFAULT_SKINS: Array<{ id: 'steve' | 'alex'; name: string; src: string; variant: 'classic' | 'slim' }> = [
  { id: 'steve', name: 'Steve', src: steveTexture, variant: 'classic' },
  { id: 'alex', name: 'Alex', src: alexTexture, variant: 'slim' }
]

type UploadTarget = { kind: 'add'; slot: number } | { kind: 'edit' }
const previewOf = (slot: WardrobeSlot): WardrobePreviewSkin => ({
  src: slot.dataUrl,
  model: slot.variant === 'slim' ? 'slim' : 'default'
})
const previewOfDefault = (skin: typeof DEFAULT_SKINS[number]): WardrobePreviewSkin => ({
  src: skin.src,
  model: skin.variant === 'slim' ? 'slim' : 'default'
})

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(new Error('Could not read that file.'))
    r.readAsDataURL(file)
  })

async function checkSkin(file: File): Promise<WardrobeSlot> {
  if (file.type !== 'image/png') throw new Error('Skins must be PNG images.')
  if (file.size > MAX_BYTES) throw new Error('That skin is larger than 25 KB.')
  const dataUrl = await readAsDataUrl(file)
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new window.Image()
    i.onload = () => resolve(i)
    i.onerror = () => reject(new Error('That file is not a valid PNG.'))
    i.src = dataUrl
  })
  if (img.naturalWidth !== 64 || img.naturalHeight !== 64) throw new Error(`Skins must be 64 × 64 px (this one is ${img.naturalWidth} × ${img.naturalHeight}).`)
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  const pixels = ctx.getImageData(55, 20, 1, 12).data
  let slim = true
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 0) slim = false
  return { dataUrl, variant: slim ? 'slim' : 'classic' }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : 'Upload failed.'
}

export function Wardrobe() {
  const input = useRef<HTMLInputElement>(null)
  const uploadTarget = useRef<UploadTarget | null>(null)
  const [busy, setBusy] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [draft, setDraft] = useState<WardrobeSlot | null>(null)
  const [editorError, setEditorError] = useState<string | null>(null)
  const [capes, setCapes] = useState<CapeEntry[]>([])
  const [selectedCapeId, setSelectedCapeId] = useState<string | null>(null)
  const [capeLoading, setCapeLoading] = useState(false)
  const [capeBusy, setCapeBusy] = useState(false)
  const [capeError, setCapeError] = useState<string | null>(null)
  const account = activeAccount()
  const active = wardrobe.value.active
  const [accountSkin, setAccountSkin] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    if (active !== null || !account) {
      setAccountSkin(null)
      return
    }
    void loadSkin(account.id).then((src) => {
      if (!cancelled) setAccountSkin(src)
    })
    return () => {
      cancelled = true
    }
  }, [active, account?.id])

  useEffect(() => {
    if (editing === null) return
    let cancelled = false
    setCapeError(null)
    setCapes([])
    setSelectedCapeId(null)
    if (!account) {
      setCapeLoading(false)
      setCapeError('Sign in to equip your Minecraft capes.')
      return
    }

    setCapeLoading(true)
    void api.invoke('skins:list')
      .then((library) => {
        if (cancelled) return
        setCapes(library.capes)
        setSelectedCapeId(library.capes.find((cape) => cape.state === 'active')?.id ?? null)
      })
      .catch((error: unknown) => {
        if (!cancelled) setCapeError(error instanceof Error ? error.message : 'Could not load your Minecraft capes.')
      })
      .finally(() => {
        if (!cancelled) setCapeLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [editing, account?.id])

  const activateSlot = async (index: number, manageBusy = true): Promise<boolean> => {
    if (manageBusy) setBusy(true)
    try {
      const state = await attempt(() => api.invoke('wardrobe:activate', wardrobeKey(), index))
      if (!state) return false
      wardrobe.value = state
      const slot = state.slots[index]
      const account = activeAccount()
      if (slot && account) {
        const applied = await attempt(() => api.invoke('skins:apply', slot.dataUrl, slot.variant), 'Couldn’t update your account skin')
        if (applied) {
          invalidateSkin(account.id)
          toast('success', 'Skin applied – it shows in-game after you rejoin a world')
        }
      }
      return true
    } finally {
      if (manageBusy) setBusy(false)
    }
  }

  const addSkin = () => {
    const slot = wardrobe.value.slots.findIndex((saved) => !saved)
    if (slot < 0) {
      toast('info', 'All three saved skin slots are full. Remove one before adding another.')
      return
    }
    setAddError(null)
    uploadTarget.current = { kind: 'add', slot }
    input.current?.click()
  }

  const editSkin = (index: number) => {
    const slot = wardrobe.value.slots[index]
    if (!slot) return
    setDraft({ ...slot })
    setEditorError(null)
    setEditing(index)
  }

  const replaceTexture = () => {
    setEditorError(null)
    uploadTarget.current = { kind: 'edit' }
    input.current?.click()
  }

  const closeEditor = () => {
    setEditing(null)
    setDraft(null)
    setEditorError(null)
  }

  const onFile = async (event: Event) => {
    const element = event.currentTarget as HTMLInputElement
    const file = element.files?.[0]
    element.value = ''
    const target = uploadTarget.current
    uploadTarget.current = null
    if (!file || !target) return

    setBusy(true)
    try {
      const slot = await checkSkin(file)
      if (target.kind === 'edit') {
        setDraft(slot)
        return
      }
      const saved = await attempt(() => api.invoke('wardrobe:set', wardrobeKey(), target.slot, slot.dataUrl, slot.variant), 'Could not save skin')
      if (!saved) return
      wardrobe.value = saved
      await activateSlot(target.slot, false)
    } catch (error) {
      if (target.kind === 'edit') setEditorError(messageOf(error))
      else setAddError(messageOf(error))
    } finally {
      setBusy(false)
    }
  }

  const saveEdit = async () => {
    if (editing === null || !draft) return
    setBusy(true)
    try {
      const saved = await attempt(() => api.invoke('wardrobe:set', wardrobeKey(), editing, draft.dataUrl, draft.variant), 'Could not save skin')
      if (!saved) return
      wardrobe.value = saved
      if (await activateSlot(editing, false)) closeEditor()
    } finally {
      setBusy(false)
    }
  }

  const equipCape = async () => {
    if (!account) {
      setCapeError('Sign in to equip your Minecraft capes.')
      return
    }
    setCapeBusy(true)
    try {
      const library = await attempt(() => api.invoke('skins:cape', selectedCapeId), 'Could not update your Minecraft cape')
      if (!library) return
      setCapes(library.capes)
      setSelectedCapeId(library.capes.find((cape) => cape.state === 'active')?.id ?? null)
      toast('success', selectedCapeId ? 'Minecraft cape equipped.' : 'Minecraft cape hidden.')
    } finally {
      setCapeBusy(false)
    }
  }

  const removeSkin = async (index: number) => {
    setBusy(true)
    try {
      const state = await attempt(() => api.invoke('wardrobe:remove', wardrobeKey(), index), 'Could not remove skin')
      if (state) wardrobe.value = state
    } finally {
      setBusy(false)
    }
  }

  const currentDraft = draft ? previewOf(draft) : undefined
  const capePreview = capes.find((cape) => cape.id === selectedCapeId)?.url ?? null
  const currentPreview = (() => {
    if (typeof active === 'number') {
      const slot = wardrobe.value.slots[active]
      if (slot) return previewOf(slot)
    }
    if (active === 'steve' || active === 'alex') {
      const skin = DEFAULT_SKINS.find((item) => item.id === active)
      if (skin) return previewOfDefault(skin)
    }
    return accountSkin
      ? { src: accountSkin, model: 'auto-detect' as const }
      : previewOfDefault(DEFAULT_SKINS[0])
  })()
  return (
    <div class="page page--wardrobe">
      <header class="wd-page__head">
        <div>
          <h1>Skin selector</h1>
          <p>Choose a saved skin or preview your current skin.</p>
        </div>
      </header>
      <div class="wd-page__layout">
        <section class="wd-preview card" aria-label="Live skin preview">
          <div class="wd-preview__name">{account?.name ?? 'Your skin'}</div>
          <SkinCanvas class="wd-preview__viewer" skin={currentPreview} zoom={0.78} label="Minecraft skin preview. Drag to rotate." />
          <span class="wd-preview__live">LIVE PREVIEW</span>
        </section>

        <div class="wd-library">
          <section class="wd-library__section">
            <header class="wd-library__head">
              <div><h2>Saved skins</h2><p>Choose one to preview or edit.</p></div>
              <span>{wardrobe.value.slots.filter(Boolean).length} / 3</span>
            </header>
            <div class="wd-skin-grid">
              {wardrobe.value.slots.map((slot, index) => slot && (
                <article class={`wd-skin-card${wardrobe.value.active === index ? ' wd-skin-card--active' : ''}`} key={index}>
                  <button type="button" class="wd-skin-card__select" aria-label={`Select saved skin ${index + 1}`} aria-pressed={wardrobe.value.active === index} disabled={busy} onClick={() => void activateSlot(index)}>
                    <div class="wd-skin-card__preview"><SkinCanvas class="wd-skin-card__viewer" skin={previewOf(slot)} zoom={0.68} label={`Saved skin ${index + 1}. Drag to rotate.`} /></div>
                    <span class="wd-skin-card__title">Skin {index + 1}</span>
                    {wardrobe.value.active === index && <span class="wd-skin-card__check"><Icon icon={Check} size={12} /></span>}
                  </button>
                  <div class="wd-skin-card__actions">
                    <button type="button" class="wd-skin-card__edit" disabled={busy} onClick={() => editSkin(index)}>Edit skin</button>
                    <button type="button" class="wd-skin-card__remove" aria-label={`Remove skin ${index + 1}`} disabled={busy} onClick={() => void removeSkin(index)}><Icon icon={Trash2} size={14} /></button>
                  </div>
                </article>
              ))}
              <button type="button" class="wd-add-card" disabled={busy} onClick={addSkin}>
                <span class="wd-add-card__plus"><Icon icon={Plus} size={22} /></span>
                <b>Add skin</b>
                <small>PNG · 64 × 64</small>
              </button>
            </div>
            {addError && <p class="wd-error" role="alert">{addError}</p>}
          </section>

        </div>
      </div>

      <input ref={input} type="file" accept="image/png" hidden onChange={onFile} />
      {editing !== null && draft && (
        <Modal
          title="Editing skin"
          onClose={closeEditor}
          className="wd-editor-modal"
          footer={<><Button variant="ghost" disabled={busy} onClick={closeEditor}><Icon icon={X} size={14} /> Cancel</Button><Button variant="primary" loading={busy} onClick={() => void saveEdit()}>Save skin</Button></>}
        >
          <div class="wd-editor">
            <div class="wd-editor__preview">
              {currentDraft && <SkinCanvas class="wd-editor__viewer" skin={currentDraft} cape={capePreview} zoom={0.82} label="Editing Minecraft skin preview. Drag to rotate." />}
              <span>LIVE PREVIEW</span>
            </div>
            <div class="wd-editor__controls">
              <div>
                <span class="wd-editor__label">Texture</span>
                <Button icon={Upload} disabled={busy} onClick={replaceTexture}>Replace texture</Button>
              </div>
              <div>
                <span class="wd-editor__label">Arm style</span>
                <div class="wd-editor__arms">
                  <button type="button" aria-pressed={draft.variant === 'classic'} onClick={() => setDraft({ ...draft, variant: 'classic' })}>Wide</button>
                  <button type="button" aria-pressed={draft.variant === 'slim'} onClick={() => setDraft({ ...draft, variant: 'slim' })}>Slim</button>
                </div>
              </div>
              <div class="wd-editor__cape-picker">
                <span class="wd-editor__label">Minecraft cape</span>
                {!account ? (
                  <p>Sign in to equip your Minecraft capes.</p>
                ) : capeLoading ? (
                  <p>Loading your capes…</p>
                ) : (
                  <>
                    <div class="wd-cape-grid" role="group" aria-label="Choose a Minecraft cape">
                      <button
                        type="button"
                        class={`wd-cape-option${selectedCapeId === null ? ' wd-cape-option--selected' : ''}`}
                        aria-label="No cape"
                        aria-pressed={selectedCapeId === null}
                        disabled={capeBusy}
                        onClick={() => setSelectedCapeId(null)}
                      >
                        <span class="wd-cape-option__image"><Icon icon={X} size={16} /></span>
                        <span class="wd-cape-option__name">None</span>
                      </button>
                      {capes.map((cape) => (
                        <button
                          type="button"
                          class={`wd-cape-option${selectedCapeId === cape.id ? ' wd-cape-option--selected' : ''}`}
                          aria-label={`Select cape ${cape.alias || 'Minecraft cape'}`}
                          aria-pressed={selectedCapeId === cape.id}
                          disabled={capeBusy}
                          key={cape.id}
                          onClick={() => setSelectedCapeId(cape.id)}
                        >
                          <span class="wd-cape-option__image"><img src={cape.url} alt="" /></span>
                          <span class="wd-cape-option__name">{cape.alias || 'Minecraft cape'}</span>
                        </button>
                      ))}
                    </div>
                    <Button variant="default" disabled={capeBusy} loading={capeBusy} onClick={() => void equipCape()}>
                      {selectedCapeId ? 'Equip cape' : 'Hide cape'}
                    </Button>
                  </>
                )}
                {capeError && <span class="wd-error" role="alert">{capeError}</span>}
                {account && !capeLoading && !capeError && capes.length === 0 && <p>No capes found for this account.</p>}
              </div>
              <p>Skin textures must be a 64 × 64 PNG no larger than 25 KB.</p>
              {editorError && <span class="wd-error" role="alert">{editorError}</span>}
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
