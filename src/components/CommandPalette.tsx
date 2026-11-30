import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { IconFunction } from './ui/icon-set'
import { api } from '../lib/api'
import { LINKS, toHttps } from '../lib/links'
import { THEMES } from '../lib/themes'
import { attempt, instances, navigate, openCreateInstance, openWardrobe, paletteOpen, partnerServers, play, playOnServer, settings, updateSettings } from '../lib/store'
import { loaderLabel } from '../lib/format'
import { Icon } from './ui/Icon'
import { Box, Discord, Gamepad2, Globe, LayoutGrid, Newspaper, Palette, Play, Plus, Search, Settings, Shirt } from './ui/icon-set'

interface Cmd { id: string; group: string; label: string; hint?: string; icon: IconFunction; run: () => void }

/** Ctrl/⌘ + K: jump anywhere, launch a profile, join a server or switch theme without touching the mouse. */
export function CommandPalette() {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const close = () => (paletteOpen.value = false)

  const all = useMemo<Cmd[]>(() => {
    const go = (page: Parameters<typeof navigate>[0]) => () => navigate(page)
    const list: Cmd[] = [
      { id: 'p-home', group: 'Go to', label: 'Play', icon: Gamepad2, run: go('home') },
      { id: 'p-library', group: 'Go to', label: 'Profiles', icon: LayoutGrid, run: go('library') },
      { id: 'p-discover', group: 'Go to', label: 'Browse mods', hint: 'Modrinth', icon: Box, run: go('discover') },
      { id: 'p-news', group: 'Go to', label: 'News', icon: Newspaper, run: go('news') },
      { id: 'p-servers', group: 'Go to', label: 'Servers', icon: Globe, run: go('partners') },
      { id: 'p-wardrobe', group: 'Go to', label: 'Wardrobe', hint: 'Skins', icon: Shirt, run: openWardrobe },
      { id: 'p-settings', group: 'Go to', label: 'Settings', icon: Settings, run: go('settings') },
      { id: 'a-new', group: 'Actions', label: 'New profile', icon: Plus, run: openCreateInstance },
      { id: 'a-discord', group: 'Actions', label: 'Open Discord', icon: Discord, run: () => void attempt(() => api.invoke('app:openExternal', toHttps(LINKS.discord))) }
    ]
    for (const i of instances.value) list.push({ id: `i-${i.id}`, group: 'Launch', label: `Launch ${i.name}`, hint: `${i.mcVersion} · ${loaderLabel(i.loader)}`, icon: Play, run: () => void play(i.id) })
    for (const s of partnerServers.value) list.push({ id: `s-${s.host}`, group: 'Join a server', label: `Join ${s.name}`, hint: s.host, icon: Globe, run: () => void playOnServer(s.host) })
    for (const t of THEMES) list.push({ id: `t-${t.id}`, group: 'Theme', label: `Theme: ${t.name}`, hint: t.blurb, icon: Palette, run: () => void updateSettings({ appearance: { theme: t.id, accent: t.accent } }) })
    return list
  }, [instances.value, partnerServers.value, settings.value?.appearance.theme])

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return all.filter((c) => c.group === 'Go to' || c.group === 'Actions').concat(all.filter((c) => c.group === 'Launch').slice(0, 3))
    return all.filter((c) => words.every((w) => `${c.group} ${c.label} ${c.hint ?? ''}`.toLowerCase().includes(w))).slice(0, 12)
  }, [all, q])

  useEffect(() => { input.current?.focus() }, [])
  useEffect(() => setSel(0), [q])
  useEffect(() => { document.getElementById(`cmd-${shown[sel]?.id}`)?.scrollIntoView({ block: 'nearest' }) }, [sel, shown])

  const runAt = (i: number) => { const c = shown[i]; if (c) { close(); c.run() } }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); close() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(shown.length - 1, s + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); runAt(sel) }
  }

  let lastGroup = ''
  return (
    <div class="overlay cmdk" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div class="cmdk__box" role="dialog" aria-modal="true" aria-label="Command palette" onKeyDown={onKey}>
        <label class="cmdk__in"><Icon icon={Search} size={18} /><input ref={input} placeholder="Search pages, profiles, servers, themes…" value={q} onInput={(e) => setQ(e.currentTarget.value)} /><kbd class="kbd">Esc</kbd></label>
        <div class="cmdk__list" role="listbox">
          {shown.length === 0 && <div class="cmdk__none">Nothing matches “{q}”.</div>}
          {shown.map((c, i) => {
            const head = c.group !== lastGroup
            lastGroup = c.group
            return (
              <div key={c.id}>
                {head && <div class="cmdk__group">{c.group}</div>}
                <button id={`cmd-${c.id}`} type="button" role="option" aria-selected={i === sel} class="cmdk__item" onMouseMove={() => setSel(i)} onClick={() => runAt(i)}>
                  <Icon icon={c.icon} size={17} /><span class="cmdk__label">{c.label}</span>{c.hint && <small>{c.hint}</small>}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
