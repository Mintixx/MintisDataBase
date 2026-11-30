import { useEffect, useState } from 'preact/hooks'
import type { JavaInstall, QuickPlayServer, SecurityStatus } from '../../shared/types'
import { isJoinableHost, MAX_QUICK_PLAY_SERVERS } from '../../shared/partners'
import { api } from '../lib/api'
import { accounts, activeAccount, attempt, settings, settingsSection, system, toast, updateSettings, updater } from '../lib/store'
import { BACKGROUNDS, prettyBackgroundName } from '../lib/backgrounds'
import { THEMES } from '../lib/themes'
import { signIn } from '../components/layout/TitleBar'
import { Avatar } from '../components/ui/Avatar'
import { Badge, Button, Segmented, Slider, Toggle } from '../components/ui/controls'
import { Icon } from '../components/ui/Icon'
import { Select } from '../components/ui/Select'
import { SettingRow } from '../components/ui/SettingRow'
import { Bell, Check, ChevronDown, Coffee, Download, FolderOpen, HardDrive, Info, Palette, Plus, Rocket, ShieldCheck, Users, Wrench, Zap, type IconFunction } from '../components/ui/icon-set'

const ACCENTS = ['#D97A2B', '#3DDC97', '#2DD4BF', '#38BDF8', '#5B8CFF', '#A78BFA', '#E85D8A', '#F2784B', '#F2B544']
const PAGE_LABEL: Record<string, string> = { home: 'Play', library: 'Profiles', partners: 'Partners', discover: 'Browse', news: 'News', downloads: 'Downloads' }
type Section = 'general' | 'quickplay' | 'appearance' | 'game' | 'storage' | 'accounts' | 'notifications' | 'updates' | 'advanced'
const SECTION_HINT: Partial<Record<string, string>> = { general: 'Start page and what happens when the game launches.', quickplay: 'Choose which servers appear in the title bar and the order they appear in.', appearance: 'Make Mintis yours.', game: 'Memory, Java and window options.', storage: 'Where Mintis keeps your files.', accounts: 'Microsoft accounts and skins.', notifications: 'What Mintis tells you about.', updates: 'Keep Mintis up to date.', advanced: 'For tinkerers.' }
const SECTIONS: Array<[Section, string, IconFunction]> = [
  ['general', 'General', Rocket], ['quickplay', 'Quick Play', Zap], ['appearance', 'Appearance', Palette], ['game', 'Game defaults', Coffee], ['storage', 'Storage', HardDrive],
  ['accounts', 'Accounts', Users], ['notifications', 'Notifications', Bell], ['updates', 'Updates', Download], ['advanced', 'Advanced', Wrench]
]

function General() {
  const s = settings.value!
  return (
    <div class="card">
      <SettingRow title="Start page" desc="The page shown when Mintis opens."><Select class="dd--160" ariaLabel="Start page" value={s.launcher.startPage} onChange={(v) => updateSettings({ launcher: { startPage: v as never } })} options={Object.entries(PAGE_LABEL).map(([p, label]) => ({ value: p, label }))} /></SettingRow>
      <SettingRow title="When the game launches" desc="Minimizing keeps the launcher out of the way and restores it when Minecraft closes."><Segmented value={s.launcher.onGameLaunch} options={['keep', 'minimize']} onChange={(v) => updateSettings({ launcher: { onGameLaunch: v } })} /></SettingRow>
    </div>
  )
}

function QuickPlay() {
  const saved = settings.value!.quickPlay.servers
  const [servers, setServers] = useState<QuickPlayServer[]>(() => saved.map((server) => ({ ...server })))
  useEffect(() => setServers(saved.map((server) => ({ ...server }))), [saved])

  const edit = (index: number, patch: Partial<QuickPlayServer>) => {
    setServers((current) => current.map((server, i) => (i === index ? { ...server, ...patch } : server)))
  }
  const move = (index: number, offset: number) => {
    setServers((current) => {
      const target = index + offset
      if (target < 0 || target >= current.length) return current
      const next = [...current]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }
  const save = async () => {
    const next = servers.map(({ name, host }) => ({ name: name.trim(), host: host.trim() }))
    const invalid = next.find((server) => !server.name || server.name.length > 32 || !isJoinableHost(server.host))
    if (invalid) {
      toast('error', 'Enter a server name and a valid host or IP address (port 1–65535).')
      return
    }
    if (new Set(next.map((server) => server.host.toLowerCase())).size !== next.length) {
      toast('error', 'Each Quick Play server must use a different address.')
      return
    }
    await attempt(() => updateSettings({ quickPlay: { servers: next } }), 'Could not save Quick Play servers')
  }

  return (
    <div class="card qp-settings">
      <div class="qp-settings__count">{servers.length} / {MAX_QUICK_PLAY_SERVERS} servers</div>
      <div class="qp-settings__list">
        {servers.map((server, index) => (
          <div class="qp-settings__row" key={index}>
            <input class="input" aria-label={`Server ${index + 1} name`} placeholder="Server name" maxLength={32} value={server.name} onInput={(e) => edit(index, { name: e.currentTarget.value })} />
            <input class="input" aria-label={`Server ${index + 1} address`} placeholder="Server IP or address, optional :port" maxLength={255} value={server.host} onInput={(e) => edit(index, { host: e.currentTarget.value })} />
            <div class="qp-settings__actions">
              <button type="button" class="qp-settings__move" aria-label={`Move ${server.name || `server ${index + 1}`} up`} disabled={index === 0} onClick={() => move(index, -1)}><Icon icon={ChevronDown} size={15} class="qp-settings__up" /></button>
              <button type="button" class="qp-settings__move" aria-label={`Move ${server.name || `server ${index + 1}`} down`} disabled={index === servers.length - 1} onClick={() => move(index, 1)}><Icon icon={ChevronDown} size={15} /></button>
              <button type="button" class="qp-settings__remove" aria-label={`Remove ${server.name || `server ${index + 1}`} from Quick Play`} onClick={() => setServers((current) => current.filter((_, i) => i !== index))}>Remove</button>
            </div>
          </div>
        ))}
        {servers.length === 0 && <p class="qp-settings__empty">No Quick Play servers yet. Add a name and IP address to get started.</p>}
      </div>
      <div class="qp-settings__footer">
        <Button icon={Plus} disabled={servers.length >= MAX_QUICK_PLAY_SERVERS} onClick={() => setServers((current) => [...current, { name: '', host: '' }])}>Add server</Button>
        <Button variant="primary" onClick={() => void save()}>Save servers</Button>
      </div>
    </div>
  )
}

function Appearance() {
  const s = settings.value!
  const [hex, setHex] = useState(s.appearance.accent)
  useEffect(() => setHex(s.appearance.accent), [s.appearance.accent])
  return (
    <div class="card">
      <SettingRow stack title="Theme" desc="Swaps the whole palette: surfaces, accent, launch button. Your accent can still be tweaked below.">
        <div class="themes" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button key={t.id} type="button" class="theme" role="radio" aria-checked={s.appearance.theme === t.id} onClick={() => updateSettings({ appearance: { theme: t.id, accent: t.accent } })}>
              <span class="theme__prev" style={{ background: t.preview[0] }}><i style={{ background: t.preview[1] }} /><b style={{ background: t.preview[2] }} /></span>
              <span class="theme__name">{t.name}</span><small>{t.blurb}</small>
            </button>
          ))}
        </div>
      </SettingRow>
      <SettingRow stack title="Accent colour" desc="Used for buttons, highlights and progress bars.">
        <div class="row" style={{ flexWrap: 'wrap' }}>
          <div class="swatches">{ACCENTS.map((c) => <button key={c} class="swatch" style={{ background: c }} aria-label={c} aria-pressed={s.appearance.accent.toLowerCase() === c.toLowerCase()} onClick={() => updateSettings({ appearance: { accent: c } })} />)}</div>
          <input class="input" style={{ width: '110px' }} value={hex} maxLength={7} onInput={(e) => { setHex(e.currentTarget.value); if (/^#[0-9a-f]{6}$/i.test(e.currentTarget.value)) updateSettings({ appearance: { accent: e.currentTarget.value } }) }} />
        </div>
      </SettingRow>
      <SettingRow title="Hero background" desc="The Minecraft scene behind your player on the Play screen. Add more in src/static/backgrounds.">
        <Select class="dd--200" ariaLabel="Hero background" value={s.appearance.background} onChange={(v) => updateSettings({ appearance: { background: v } })} options={[{ value: 'rotate', label: 'Rotate on start' }, ...BACKGROUNDS.map((b) => ({ value: b.id, label: prettyBackgroundName(b.id) }))]} />
      </SettingRow>
      <SettingRow title="Reduce motion" desc="Turns off transitions and animations."><Toggle label="Reduce motion" checked={s.appearance.reduceMotion} onChange={(v) => updateSettings({ appearance: { reduceMotion: v } })} /></SettingRow>
    </div>
  )
}

function GameDefaults() {
  const s = settings.value!
  const sys = system.value!
  const maxRam = Math.max(2048, Math.floor(sys.totalMemoryMb / 512) * 512)
  const [max, setMax] = useState(s.game.memory.max)
  const [jvm, setJvm] = useState(s.game.jvmArgs)
  const [javas, setJavas] = useState<JavaInstall[] | null>(null)
  const r = s.game.resolution
  return (
    <div class="card">
      <SettingRow stack title="Default memory" desc={`Maximum RAM per instance. This computer has ${(sys.totalMemoryMb / 1024).toFixed(0)} GB.`}>
        <div class="row"><div class="grow"><Slider min={1024} max={maxRam} step={256} value={max} onChange={setMax} onCommit={(v) => updateSettings({ game: { memory: { max: v } } })} /></div><strong style={{ width: '64px', textAlign: 'right' }}>{(max / 1024).toFixed(1)} GB</strong></div>
      </SettingRow>
      <SettingRow stack title="Java" desc="Leave empty to let Mintis download the right Java version for each Minecraft release.">
        <div class="row"><input class="input" placeholder="Automatic" value={s.game.javaPath ?? ''} onInput={(e) => updateSettings({ game: { javaPath: e.currentTarget.value || null } })} />
          <Button onClick={async () => { const p = await api.invoke('app:pickFile', 'Choose Java executable'); if (p) updateSettings({ game: { javaPath: p } }) }}>Browse</Button>
          <Button onClick={async () => setJavas(await attempt(() => api.invoke('java:detect')) ?? [])}>Detect</Button></div>
        {javas && (javas.length === 0 ? <span class="faint">No Java installations found.</span> : <Select class="dd--block" ariaLabel="Detected Java installations" value={s.game.javaPath ?? ''} onChange={(v) => updateSettings({ game: { javaPath: v || null } })} options={[{ value: '', label: 'Automatic' }, ...javas.map((j) => ({ value: j.path, label: `Java ${j.major} (${j.version})`, hint: j.path }))]} />)}
      </SettingRow>
      <SettingRow title="Window size" desc="Default for all instances. 854 × 480 is Minecraft’s own default size (what Modrinth’s launcher opens).">
        <input class="input" type="number" style={{ width: '90px' }} value={r.width} onChange={(e) => updateSettings({ game: { resolutionCustom: true, resolution: { width: Number(e.currentTarget.value) } } })} /><span class="dim">×</span>
        <input class="input" type="number" style={{ width: '90px' }} value={r.height} onChange={(e) => updateSettings({ game: { resolutionCustom: true, resolution: { height: Number(e.currentTarget.value) } } })} />
        <label class="row dim" style={{ gap: '6px' }}><input type="checkbox" checked={r.fullscreen} onChange={(e) => updateSettings({ game: { resolutionCustom: true, resolution: { fullscreen: e.currentTarget.checked } } })} />Fullscreen</label>
      </SettingRow>
      <SettingRow stack title="JVM arguments" desc="Applied to every instance, before the instance’s own arguments."><textarea class="input" value={jvm} placeholder="-XX:+UseG1GC" onInput={(e) => setJvm(e.currentTarget.value)} onBlur={() => jvm !== s.game.jvmArgs && updateSettings({ game: { jvmArgs: jvm } })} /></SettingRow>
    </div>
  )
}

function Storage() {
  const s = settings.value!
  const sys = system.value!
  return (
    <div class="card">
      <SettingRow stack title="Data folder" desc="Mintis keeps game files, Java runtimes and all instances in a “mintis” folder inside this location.">
        <div class="path-box">{sys.gameRoot}</div>
        <div class="row">
          <Button icon={FolderOpen} onClick={() => api.invoke('app:openPath', sys.gameRoot)}>Open</Button>
          <Button onClick={async () => {
            const dir = await api.invoke('app:pickFolder', 'Choose where Mintis stores game data')
            if (!dir) return
            await updateSettings({ gameDir: dir })
            system.value = await api.invoke('app:system')
            toast('info', 'Using the new folder. Existing instances stay where they were and are not moved or deleted.', 8000)
            location.reload()
          }}>Change…</Button>
          {s.gameDir && <Button variant="ghost" onClick={async () => { await updateSettings({ gameDir: null }); location.reload() }}>Reset to default</Button>}
        </div>
      </SettingRow>
      <SettingRow title="On uninstall" desc="Uninstalling Mintis never removes your instances, worlds or settings."><Badge tone="success">Data preserved</Badge></SettingRow>
    </div>
  )
}

function Accounts() {
  const [sec, setSec] = useState<SecurityStatus | null>(null)
  useEffect(() => { api.invoke('accounts:security').then(setSec) }, [])
  const act = activeAccount()
  return (
    <div class="stack">
      {act && (
        <div class="card profile">
          <Avatar uuid={act.id} size={72} />
          <div class="grow">
            <div class="profile__name">{act.name}</div>
            <div class="faint">{act.persisted ? 'Microsoft account · signed in' : 'Session only – you’ll sign in again next launch'}</div>
          </div>
          <Badge tone="accent">Active</Badge>
        </div>
      )}
      <div class="card">
        {accounts.value.length === 0 && <SettingRow title="No accounts" desc="Sign in to play online and manage your skin."><Button variant="primary" onClick={signIn}>Sign in</Button></SettingRow>}
        {accounts.value.map((a) => (
          <div key={a.id} class="setting-row">
            <div class="row"><Avatar uuid={a.id} size={36} /><div><div class="setting-row__title">{a.name}</div><div class="setting-row__desc">{a.active ? 'Active account' : 'Signed in'}</div></div></div>
            <div class="setting-row__control">
              {!a.active && <Button size="sm" onClick={async () => { const l = await attempt(() => api.invoke('accounts:switch', a.id)); if (l) accounts.value = l }}>Use</Button>}
              <Button size="sm" variant="danger" onClick={async () => { const l = await attempt(() => api.invoke('accounts:remove', a.id)); if (l) accounts.value = l }}>Remove</Button>
            </div>
          </div>
        ))}
        {accounts.value.length > 0 && <SettingRow title="Add another account"><Button onClick={signIn}>Add account</Button></SettingRow>}
      </div>
      <div class="card"><SettingRow title="Token storage" desc={sec?.encryptionAvailable ? `Sign-in tokens are encrypted with your operating system’s secure storage (${sec.backend}). Passwords are never seen or stored by Mintis.` : 'Secure storage isn’t available on this system, so accounts are kept in memory only and you’ll sign in again next time. Mintis never writes tokens to disk unencrypted.'}>{sec && <Badge tone={sec.encryptionAvailable ? 'success' : 'warn'}><Icon icon={ShieldCheck} size={13} />{sec.encryptionAvailable ? 'Encrypted' : 'Session only'}</Badge>}</SettingRow></div>
    </div>
  )
}

function Notifications() {
  const n = settings.value!.notifications
  return (
    <div class="card">
      <SettingRow title="Game crashes" desc="Notify me if Minecraft closes unexpectedly."><Toggle label="Game crashes" checked={n.gameCrash} onChange={(v) => updateSettings({ notifications: { gameCrash: v } })} /></SettingRow>
      <SettingRow title="Downloads finished" desc="Only when Mintis isn’t the focused window."><Toggle label="Downloads finished" checked={n.downloadComplete} onChange={(v) => updateSettings({ notifications: { downloadComplete: v } })} /></SettingRow>
    </div>
  )
}

function Updates() {
  const u = updater.value
  const [busy, setBusy] = useState(false)
  return (
    <div class="card">
      <SettingRow title={`Mintis ${system.value?.appVersion ?? ''}`} desc={u.message || 'Check whether a newer version is available.'}>
        {u.state === 'unavailable' ? <Badge>Installed builds only</Badge> : u.state === 'available' ? <Button variant="primary" onClick={() => api.invoke('updater:download')}>Download {u.version}</Button>
          : u.state === 'ready' ? <Button variant="primary" onClick={() => api.invoke('updater:install')}>Restart & install</Button>
          : <Button loading={busy || u.state === 'checking' || u.state === 'downloading'} onClick={async () => { setBusy(true); updater.value = await api.invoke('updater:check'); setBusy(false) }}>Check for updates</Button>}
      </SettingRow>
    </div>
  )
}

function Advanced() {
  const s = settings.value!
  const [id, setId] = useState(s.advanced.msaClientId ?? '')
  return (
    <div class="stack">
      <div class="card"><SettingRow stack title="Microsoft sign-in client ID" desc="Optional. Mintis signs in through Microsoft’s official OAuth flow. If you registered your own Azure application, enter its client ID here; leave empty to use the default."><input class="input" placeholder="Default" value={id} onInput={(e) => setId(e.currentTarget.value)} onBlur={() => updateSettings({ advanced: { msaClientId: id.trim() || null } })} /></SettingRow></div>
      <div class="card"><SettingRow title="Telemetry" desc="Mintis does not collect analytics or usage data."><Badge tone="success"><Icon icon={Zap} size={13} />None</Badge></SettingRow><SettingRow title="About"><span class="dim row" style={{ gap: '6px' }}><Icon icon={Info} size={15} />Built on the EML Template (MIT) and eml-lib.</span></SettingRow></div>
    </div>
  )
}

const BODY: Record<Section, () => preact.JSX.Element> = { general: General, quickplay: QuickPlay, appearance: Appearance, game: GameDefaults, storage: Storage, accounts: Accounts, notifications: Notifications, updates: Updates, advanced: Advanced }

export function SettingsPage() {
  const [section, setSection] = useState<Section>(() => SECTIONS.find(([k]) => k === settingsSection.value)?.[0] ?? 'general')
  const Body = BODY[section]
  return (
    <div class="page page--settings">
      <div class="settings-layout">
        <nav class="settings-nav" aria-label="Settings">
          <div class="settings-nav__title">SETTINGS</div>
          {SECTIONS.map(([k, label, ic]) => <button key={k} aria-current={section === k} onClick={() => { settingsSection.value = k; setSection(k) }}><Icon icon={ic} size={18} stroke={1.5} />{label}</button>)}
          <div class="settings-nav__spacer" />
          <div class="settings-nav__foot"><Icon icon={Check} size={13} />Saved automatically</div>
          <div class="settings-nav__foot">v{system.value?.appVersion ?? ''}</div>
        </nav>
        <div class="settings-body">
          <div class="settings-body__head"><h1>{(SECTIONS.find(([k]) => k === section)?.[1] ?? '').toUpperCase()}</h1><p>{SECTION_HINT[section] ?? ''}</p></div>
          <Body key={section} />
        </div>
      </div>
    </div>
  )
}
