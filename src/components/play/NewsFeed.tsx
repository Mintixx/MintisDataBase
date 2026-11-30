import type { PatchNote } from '../../../shared/types'
import { api } from '../../lib/api'
import { dateLabel } from '../../lib/format'
import { useAsync } from '../../lib/hooks'
import { loadNewsFeed } from '../../services/content'
import { attempt, navigate } from '../../lib/store'
import { Button, Skeleton } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { ChevronRight, RefreshCw } from '../ui/icon-set'
import { NewsPostCard } from '../NewsPostCard'

interface Tile { id: string; tag: string; title: string; meta: string; img: string | null; url: string }

/** minecraft.net article slug, e.g. "Minecraft Java Edition 1.21.4" -> minecraft-java-edition-1-21-4 */
export const articleUrl = (n: PatchNote): string => `https://www.minecraft.net/en-us/article/${n.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`

const fromPatch = (n: PatchNote): Tile => ({ id: n.id, tag: n.type === 'snapshot' ? 'Snapshot' : 'Release', title: n.title, meta: `${n.version} · ${dateLabel(n.date)}`, img: n.imageUrl, url: articleUrl(n) })

function NewsTile({ t }: { t: Tile }) {
  return (
    <button type="button" class="ntile2" onClick={() => void attempt(() => api.invoke('app:openExternal', t.url))}>
      {t.img ? <img src={t.img} alt="" loading="lazy" decoding="async" draggable={false} /> : <i class="ntile2__ph" />}
      <span class="ch ch--n">{t.tag}</span>
      <span class="ntile2__bar"><b>{t.title}</b><small>{t.meta}</small></span>
    </button>
  )
}

/** The lower-left Home panel: Mintis posts first, then Minecraft patch notes. Scrolls on its own, so the wheel works while the cursor is over it (like Lunar). */
export function NewsFeed() {
  const mintisNews = useAsync(() => loadNewsFeed(), [])
  const notes = useAsync(() => api.invoke('versions:patchNotes'), [])
  const tiles = (notes.data ?? []).slice(0, 12).map(fromPatch)
  return (
    <section class="newsfeed" aria-label="Latest news">
      <header class="newsfeed__head">
        <h3>Latest news</h3>
        <button type="button" class="linkbtn" onClick={() => navigate('news')}>View all<Icon icon={ChevronRight} size={14} stroke={2.25} /></button>
      </header>
      <div class="newsfeed__scroll">
        <div class="newsfeed__grid">
          {(mintisNews.data ?? []).map((post) => <NewsPostCard key={post.id} post={post} compact onOpen={() => navigate('news')} />)}
          {tiles.map((t) => <NewsTile key={t.id} t={t} />)}
          {mintisNews.loading && !mintisNews.data && Array.from({ length: 2 }, (_, i) => <Skeleton key={`mintis-${i}`} h={150} r={16} />)}
          {notes.loading && !notes.data && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} h={150} r={16} />)}
        </div>
        {mintisNews.error && !mintisNews.data && (
          <div class="newsfeed__err"><span>Mintis news couldn’t be loaded.</span><Button size="sm" icon={RefreshCw} onClick={mintisNews.reload}>Retry</Button></div>
        )}
        {notes.error && !notes.data && (
          <div class="newsfeed__err"><span>Minecraft news couldn’t be loaded.</span><Button size="sm" icon={RefreshCw} onClick={notes.reload}>Retry</Button></div>
        )}
      </div>
    </section>
  )
}
