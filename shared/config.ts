/**
 * Single place for the launcher's remote locations and network limits.
 * Lives in shared/ (not src/) because both the renderer and the main process import it.
 * Never put tokens here: everything below is public.
 */

/** Public repository that serves news, mail and partner servers. Edit files there, no launcher rebuild needed. */
export const CONTENT_REPO = {
  owner: 'Mintixx',
  name: 'MintisClientMessageMailHeader',
  branch: 'main'
} as const

/** Public repository whose GitHub Releases the auto-updater reads. Must match `build.publish` in package.json. */
export const RELEASE_REPO = {
  owner: 'Mintixx',
  name: 'MintisDataBase'
} as const

export const CONTENT_BASE_URL = `https://raw.githubusercontent.com/${CONTENT_REPO.owner}/${CONTENT_REPO.name}/refs/heads/${CONTENT_REPO.branch}/`

/** The only host remote images may come from. */
export const CONTENT_IMAGE_HOST = 'raw.githubusercontent.com'
export const CONTENT_IMAGE_BASE = `https://${CONTENT_IMAGE_HOST}/`

export const NEWS_FEED_URL = `${CONTENT_BASE_URL}MintisNews.json`
export const MAIL_FEED_URL = `${CONTENT_BASE_URL}MintisMail.json`
export const PARTNER_SERVERS_URL = `${CONTENT_BASE_URL}Patneredserver.json`

export const RELEASES_URL = `https://github.com/${RELEASE_REPO.owner}/${RELEASE_REPO.name}/releases`

/** Feeds larger than this are rejected. */
export const MAX_FEED_SIZE = 256 * 1024
/** A feed request that takes longer than this is abandoned (the last good copy is used instead). */
export const FEED_TIMEOUT_MS = 10_000
