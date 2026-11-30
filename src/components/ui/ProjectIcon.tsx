import { Package } from './icon-set'
import { Icon } from './Icon'

export function ProjectIcon({ url, size = 48 }: { url: string | null; size?: number }) {
  return url ? (
    <img src={url} width={size} height={size} alt="" loading="lazy" style={{ borderRadius: size > 40 ? '12px' : '8px', background: 'var(--surface-3)', flex: 'none', objectFit: 'cover' }} />
  ) : (
    <div class="chip-cover" style={{ width: `${size}px`, height: `${size}px`, borderRadius: size > 40 ? '12px' : '8px' }}><Icon icon={Package} size={Math.round(size * 0.45)} /></div>
  )
}
