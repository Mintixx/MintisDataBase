import { CONTENT_IMAGE_BASE, CONTENT_IMAGE_HOST } from './config'

export interface LauncherMessage {
  id: string
  from: string
  subject: string
  body: string
  sentAt?: string
  image?: string
  head?: string
  pinned?: boolean
}

const MAX_MESSAGES = 100

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requiredText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > maxLength) {
    throw new Error(`Mail message has an invalid "${field}" field.`)
  }
  return value.trim()
}

function optionalImage(value: unknown, index: number): string | undefined {
  if (value === undefined) return undefined
  const image = requiredText(value, 'image', 2048)
  let url: URL
  try {
    url = new URL(image, CONTENT_IMAGE_BASE)
  } catch {
    throw new Error(`Mail message ${index + 1} has an invalid "image" URL.`)
  }
  if (url.protocol !== 'https:' || url.hostname !== CONTENT_IMAGE_HOST) {
    throw new Error(`Mail message ${index + 1} images must be hosted on raw.githubusercontent.com.`)
  }
  return image
}

function optionalHead(value: unknown): string | undefined {
  if (value === undefined) return undefined
  const head = requiredText(value, 'head', 64)
  const uuid = /^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i
  if (head.toLowerCase() !== 'active' && !uuid.test(head) && !/^[a-z0-9_]{3,16}$/i.test(head)) {
    throw new Error('Mail message has an invalid "head" field; use a Minecraft username, UUID, or "active".')
  }
  return head.toLowerCase() === 'active' ? 'active' : head
}

function optionalPinned(value: unknown, index: number): boolean {
  if (value === undefined) return false
  if (typeof value === 'boolean') return value
  if (typeof value === 'string' && /^(true|false)$/i.test(value.trim())) return value.trim().toLowerCase() === 'true'
  throw new Error(`Mail message ${index + 1} has an invalid "pinned" field; use true or false.`)
}

function generatedId(parts: string[]): string {
  let hash = 2166136261
  for (const char of parts.join('\0')) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  }
  return `auto-${(hash >>> 0).toString(16)}`
}

export function parseMailFeed(value: unknown): LauncherMessage[] {
  const entries = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.messages) && (value.version === undefined || value.version === 1)
      ? value.messages
      : null
  if (!entries) throw new Error('Mail feed must be a JSON array of messages.')
  if (entries.length > MAX_MESSAGES) throw new Error(`Mail feed cannot contain more than ${MAX_MESSAGES} messages.`)

  const ids = new Set<string>()
  return entries.map((entry, index) => {
    if (!isRecord(entry)) throw new Error(`Mail message ${index + 1} must be an object.`)

    const titleField = entry.title === undefined ? 'subject' : 'title'
    const bodyField = entry.message === undefined ? 'body' : 'message'
    const subject = requiredText(entry[titleField], titleField, 160)
    const body = requiredText(entry[bodyField], bodyField, 6000)
    const from = entry.from === undefined ? 'Mintis Team' : requiredText(entry.from, 'from', 80)
    const sentAt = entry.sentAt === undefined ? undefined : requiredText(entry.sentAt, 'sentAt', 40)
    if (sentAt && Number.isNaN(Date.parse(sentAt))) {
      throw new Error(`Mail message ${index + 1} has an invalid "sentAt" date.`)
    }
    const image = optionalImage(entry.image, index)
    const head = optionalHead(entry.head)
    const pinned = optionalPinned(entry.pinned, index)
    const id = entry.id === undefined
      ? generatedId([subject, body, from, sentAt ?? '', image ?? '', head ?? ''])
      : requiredText(entry.id, 'id', 100)
    if (ids.has(id)) throw new Error(`Mail feed contains duplicate message id "${id}".`)
    ids.add(id)

    return {
      id,
      from,
      subject,
      body,
      ...(sentAt ? { sentAt } : {}),
      ...(image ? { image } : {}),
      ...(head ? { head } : {}),
      ...(pinned ? { pinned: true } : {})
    }
  })
}

export function orderMailMessages(messages: LauncherMessage[]): LauncherMessage[] {
  return [...messages.filter((message) => message.pinned), ...messages.filter((message) => !message.pinned)]
}
