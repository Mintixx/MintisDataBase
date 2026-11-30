import DOMPurify from 'dompurify'
import { marked } from 'marked'

const IMG_HOSTS = new Set(['cdn.modrinth.com'])

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'IMG') {
    try {
      if (!IMG_HOSTS.has(new URL(node.getAttribute('src') ?? '').hostname)) node.remove() // CSP only allows Modrinth's CDN
    } catch {
      node.remove()
    }
  }
  if (node.tagName === 'A') {
    node.removeAttribute('target')
    const href = node.getAttribute('href') ?? ''
    if (!/^https:\/\//.test(href)) node.removeAttribute('href')
  }
})

/** Modrinth descriptions are Markdown with raw HTML mixed in – always sanitize before rendering. */
export function renderMarkdown(body: string): string {
  const html = marked.parse(body, { async: false, gfm: true }) as string
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true }, FORBID_TAGS: ['style', 'iframe', 'form', 'input'], FORBID_ATTR: ['style'] })
}
