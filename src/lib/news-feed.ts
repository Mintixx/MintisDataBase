import { parseNewsFeed, type MintisNewsPost } from '../../shared/news-feed'
export { type MintisNewsPost } from '../../shared/news-feed'

export const NEWS_FEED_URL =
  'https://raw.githubusercontent.com/Mintixx/MintisClientMessageMailHeader/refs/heads/main/MintisNews.json'

const MAX_FEED_SIZE = 256 * 1024

export function resolveNewsImageUrl(image: string): string {
  const url = new URL(image, NEWS_FEED_URL)
  if (url.protocol !== 'https:' || url.hostname !== 'raw.githubusercontent.com') {
    throw new Error('News images must be hosted on raw.githubusercontent.com.')
  }
  return url.href
}

export async function fetchNewsFeed(signal?: AbortSignal): Promise<MintisNewsPost[]> {
  const response = await fetch(NEWS_FEED_URL, { cache: 'no-store', signal })
  if (!response.ok) throw new Error(`News feed request failed (${response.status}).`)

  const text = await response.text()
  if (text.length > MAX_FEED_SIZE) throw new Error('News feed is larger than 256 KB.')
  if (!text.trim()) return []

  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error('News feed is not valid JSON.')
  }
  return parseNewsFeed(value)
}
