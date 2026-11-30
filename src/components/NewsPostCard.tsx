import type { MintisNewsPost } from '../../shared/news-feed'
import { resolveNewsImageUrl } from '../lib/news-feed'

export function NewsPostCard({ post, compact = false, onOpen }: { post: MintisNewsPost; compact?: boolean; onOpen?: (post: MintisNewsPost) => void }) {
  const image = post.image ? resolveNewsImageUrl(post.image) : undefined
  const skinImage = post.skinImage ? resolveNewsImageUrl(post.skinImage) : undefined

  const content = (
    <>
      {image ? <img class="news-post-card__image" src={image} alt="" loading="lazy" decoding="async" draggable={false} /> : <span class="news-post-card__image news-post-card__image--empty" />}
      <span class="ch news-post-card__tag">{post.tag}</span>
      <span class="news-post-card__bar">
        {skinImage && <img class="news-post-card__skin" src={skinImage} alt="" loading="lazy" draggable={false} />}
        <span class="news-post-card__copy">
          <b>{post.title}</b>
          {post.summary && <small>{post.summary}</small>}
        </span>
      </span>
    </>
  )

  const className = `news-post-card${compact ? ' news-post-card--compact' : ''}`
  return onOpen ? (
    <button type="button" class={className} style={{ backgroundColor: post.background }} aria-label={`Open news page: ${post.title}`} onClick={() => onOpen(post)}>
      {content}
    </button>
  ) : (
    <article class={className} style={{ backgroundColor: post.background }}>
      {content}
    </article>
  )
}
