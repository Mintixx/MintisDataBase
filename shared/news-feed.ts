import { CONTENT_IMAGE_BASE, CONTENT_IMAGE_HOST } from './config'

export interface MintisNewsPost {
  id: string
  title: string
  tag: string
  message: string
  summary?: string
  image?: string
  skinImage?: string
  background?: string
}

const MAX_POSTS = 100

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requiredText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > maxLength) {
    throw new Error(`News post has an invalid "${field}" field.`)
  }
  return value.trim()
}

function optionalImage(value: unknown, field: string, index: number): string | undefined {
  if (value === undefined) return undefined
  const image = requiredText(value, field, 2048)
  let url: URL
  try {
    url = new URL(image, CONTENT_IMAGE_BASE)
  } catch {
    throw new Error(`News post ${index + 1} has an invalid "${field}" URL.`)
  }
  if (url.protocol !== 'https:' || url.hostname !== CONTENT_IMAGE_HOST) {
    throw new Error(`News post ${index + 1} images must be hosted on raw.githubusercontent.com.`)
  }
  return image
}

function optionalBackground(value: unknown, index: number): string | undefined {
  if (value === undefined) return undefined
  const background = requiredText(value, 'background', 9)
  if (!/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(background)) {
    throw new Error(`News post ${index + 1} has an invalid "background"; use a hex color such as "#123456".`)
  }
  return background
}

function postMessage(entry: Record<string, unknown>): string {
  const lineFields = Object.keys(entry)
    .map((key) => ({ key, match: /^line_(\d+)$/.exec(key) }))
    .filter((item): item is { key: string; match: RegExpExecArray } => item.match !== null)
    .map(({ key, match }) => ({ key, number: Number(match[1]) }))
    .sort((a, b) => a.number - b.number)

  if (entry.message !== undefined && lineFields.length > 0) {
    throw new Error('Use either "message" or numbered "line_1", "line_2" fields, not both.')
  }
  if (entry.message !== undefined) return requiredText(entry.message, 'message', 12000)
  if (lineFields.length === 0) throw new Error('News post requires "message" or at least one "line_1" field.')
  if (lineFields.length > 100 || lineFields.some(({ number }) => number < 1 || number > 100)) {
    throw new Error('News post line fields must be numbered from "line_1" to "line_100".')
  }

  const message = lineFields.map(({ key }) => {
    const line = entry[key]
    if (typeof line !== 'string' || line.length > 12000) {
      throw new Error(`News post has an invalid "${key}" field.`)
    }
    return line.trim()
  }).join('\n')
  return requiredText(message, 'line_1', 12000)
}

function generatedId(parts: string[]): string {
  let hash = 2166136261
  for (const char of parts.join('\0')) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  }
  return `auto-${(hash >>> 0).toString(16)}`
}

export function parseNewsFeed(value: unknown): MintisNewsPost[] {
  if (!Array.isArray(value)) throw new Error('News feed must be a JSON array of posts.')
  if (value.length > MAX_POSTS) throw new Error(`News feed cannot contain more than ${MAX_POSTS} posts.`)

  const ids = new Set<string>()
  return value.map((entry, index) => {
    if (!isRecord(entry)) throw new Error(`News post ${index + 1} must be an object.`)

    const title = requiredText(entry.title, 'title', 160)
    const tag = requiredText(entry.tag, 'tag', 32)
    const message = postMessage(entry)
    const summary = entry.summary === undefined ? undefined : requiredText(entry.summary, 'summary', 240)
    const image = optionalImage(entry.image, 'image', index)
    const skinImage = optionalImage(entry.skinImage, 'skinImage', index)
    const background = optionalBackground(entry.background, index)
    const id = entry.id === undefined
      ? generatedId([title, tag, message, image ?? '', skinImage ?? ''])
      : requiredText(entry.id, 'id', 100)
    if (ids.has(id)) throw new Error(`News feed contains duplicate post id "${id}".`)
    ids.add(id)

    return {
      id,
      title,
      tag,
      message,
      ...(summary ? { summary } : {}),
      ...(image ? { image } : {}),
      ...(skinImage ? { skinImage } : {}),
      ...(background ? { background } : {})
    }
  })
}
