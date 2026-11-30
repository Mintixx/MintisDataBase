import { FEED_TIMEOUT_MS } from '../../../shared/config'
import { loadWithFallback, type FeedStore } from '../../../shared/feed-fallback'
import { parseMailFeed } from '../../../shared/mail-feed'
import { parseNewsFeed } from '../../../shared/news-feed'
import { fetchMailFeed, type LauncherMessage } from '../../lib/mail-feed'
import { fetchNewsFeed, type MintisNewsPost } from '../../lib/news-feed'

/**
 * Remote content (news and mail) read from the content repository.
 * Each load has a timeout, the response is validated against the shared parsers, and the last good
 * copy is kept so the launcher still shows content offline. If there is no cached copy yet,
 * the original error is thrown and the UI shows the same state it always did.
 */

const store: FeedStore = {
  get: (key) => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(key, value)
    } catch {
      /* storage unavailable: no offline copy */
    }
  }
}

export const loadNewsFeed = (signal?: AbortSignal): Promise<MintisNewsPost[]> =>
  loadWithFallback({ key: 'mintis.feed.news', load: fetchNewsFeed, validate: parseNewsFeed, store, timeoutMs: FEED_TIMEOUT_MS, signal })

export const loadMailFeed = (signal?: AbortSignal): Promise<LauncherMessage[]> =>
  loadWithFallback({ key: 'mintis.feed.mail', load: fetchMailFeed, validate: parseMailFeed, store, timeoutMs: FEED_TIMEOUT_MS, signal })
