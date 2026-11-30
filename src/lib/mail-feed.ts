import { parseMailFeed, type LauncherMessage } from '../../shared/mail-feed'
export { type LauncherMessage } from '../../shared/mail-feed'

import { CONTENT_IMAGE_HOST, MAIL_FEED_URL, MAX_FEED_SIZE } from '../../shared/config'
export { MAIL_FEED_URL }

export function resolveMailImageUrl(image: string): string {
  const url = new URL(image, MAIL_FEED_URL)
  if (url.protocol !== 'https:' || url.hostname !== CONTENT_IMAGE_HOST) {
    throw new Error('Mail images must be hosted on raw.githubusercontent.com.')
  }
  return url.href
}

export async function fetchMailFeed(signal?: AbortSignal): Promise<LauncherMessage[]> {
  const response = await fetch(MAIL_FEED_URL, { cache: 'no-store', signal })
  if (!response.ok) throw new Error(`Mail feed request failed (${response.status}).`)

  const text = await response.text()
  if (text.length > MAX_FEED_SIZE) throw new Error('Mail feed is larger than 256 KB.')
  if (!text.trim()) throw new Error('Mail feed is empty; add a JSON array of messages.')

  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error('Mail feed is not valid JSON.')
  }
  return parseMailFeed(value)
}
