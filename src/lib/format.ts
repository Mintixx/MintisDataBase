export function formatBytes(bytes: number, digits = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const v = bytes / 1024 ** i
  return `${v.toFixed(i === 0 || v >= 100 ? 0 : digits)} ${units[i]}`
}

export function formatSpeed(bytesPerSecond: number): string {
  return `${formatBytes(bytesPerSecond)}/s`
}

export function formatEta(remainingBytes: number, speed: number): string {
  if (speed <= 0 || remainingBytes <= 0) return '–'
  const s = Math.round(remainingBytes / speed)
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

export function formatPlayTime(ms: number): string {
  const m = Math.floor(ms / 60000)
  if (m < 1) return ms > 0 ? '< 1 min' : '–'
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  return h < 100 ? `${h}h ${m % 60}m` : `${h}h`
}

export function timeAgo(ts: number | null, now = Date.now()): string {
  if (!ts) return 'Never played'
  const s = Math.max(0, Math.round((now - ts) / 1000))
  if (s < 60) return 'Just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`
  return new Date(ts).toLocaleDateString()
}

export function loaderLabel(loader: string): string {
  return { vanilla: 'Vanilla', fabric: 'Fabric', quilt: 'Quilt', forge: 'Forge', neoforge: 'NeoForge' }[loader] ?? loader
}

/** Picks black/white-ish text colour for a given accent so buttons stay readable. */
export function inkFor(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#14110a' : '#ffffff'
}

export function formatCount(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}K`
  return String(n)
}

export function timeAgoIso(iso: string): string {
  const t = Date.parse(iso)
  return Number.isNaN(t) ? '' : timeAgo(t)
}

/** “Today”, “Yesterday”, “5 days ago” or a date – for detail panels. */
export function lastPlayedLabel(ts: number | null, now = Date.now()): string {
  if (!ts) return 'Never'
  const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0)
  const days = Math.round((startOfDay(now) - startOfDay(ts)) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 30) return `${days} days ago`
  return new Date(ts).toLocaleDateString()
}

/** "Nov 24, 2026" from an ISO timestamp ("—" when missing/invalid). */
export function dateLabel(iso: string): string {
  const t = Date.parse(iso)
  return Number.isNaN(t) ? '—' : new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}
