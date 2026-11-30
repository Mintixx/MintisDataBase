import type { IconFunction } from 'reicon'

/** Renders a filled ReIcon glyph locally; no CDN request is needed. */
export function Icon({ icon, size = 18, stroke = 1.75, class: cls = '' }: { icon: IconFunction; size?: number; stroke?: number; class?: string }) {
  const html = icon.toSvg({ size, weight: 'Filled', strokeWidth: stroke })
  return <span class={`icon ${cls}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />
}
