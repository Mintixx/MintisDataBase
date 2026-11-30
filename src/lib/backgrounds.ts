/**
 * Hero backgrounds. Every image in src/static/backgrounds/ is picked up automatically (name = id shown in Settings).
 * Only real in-game Minecraft screenshots belong here - see the README next to the images.
 */
const found = import.meta.glob('../static/backgrounds/*.{webp,jpg,jpeg,png,avif}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

export const BACKGROUNDS: Array<{ id: string; url: string }> = Object.entries(found)
  .map(([path, url]) => ({ id: path.split('/').pop()!.replace(/\.[^.]+$/, ''), url }))
  .sort((a, b) => a.id.localeCompare(b.id))

const sessionPick = Math.random()

/** `choice` is the setting value: a background id, or `rotate` (a different one each time Mintis starts). */
export function backgroundUrl(choice: string): string | null {
  if (BACKGROUNDS.length === 0) return null
  const exact = BACKGROUNDS.find((b) => b.id === choice)
  return (exact ?? BACKGROUNDS[Math.floor(sessionPick * BACKGROUNDS.length)]).url
}

export const prettyBackgroundName = (id: string): string => id.replace(/[-_]+/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())
