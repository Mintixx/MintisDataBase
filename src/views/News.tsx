import { useState } from 'preact/hooks'
import type { PatchNote } from '../../shared/types'
import type { MintisNewsPost } from '../../shared/news-feed'
import { api } from '../lib/api'
import { dateLabel } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { resolveNewsImageUrl } from '../lib/news-feed'
import { loadNewsFeed } from '../services/content'
import { Button, EmptyState, Skeleton } from '../components/ui/controls'
import { Newspaper, RefreshCw } from '../components/ui/icon-set'
import { NewsPostCard } from '../components/NewsPostCard'
import { Modal } from '../components/ui/overlays'

type Tab = 'all' | 'mintis' | 'minecraft'
const TABS: Array<[Tab, string]> = [['all', 'All'], ['mintis', 'Mintis'], ['minecraft', 'Minecraft']]

function PatchCard({ n }: { n: PatchNote }) {
  return (
    <article class="ncard">
      <div class="ncard__img">{n.imageUrl ? <img src={n.imageUrl} alt="" loading="lazy" draggable={false} /> : <i class="ncard__ph" />}<span class={`ch ncard__tag${n.type === 'snapshot' ? ' ch--n' : ''}`}>{n.type}</span></div>
      <div class="ncard__body">
        <h3>{n.title}</h3>
        <span class="ncard__meta">{n.version} · {dateLabel(n.date)}</span>
        <p>{n.summary}</p>
      </div>
    </article>
  )
}

/** Its own page: repo-managed Mintis announcements and Minecraft patch notes. */
export function News() {
  const [tab, setTab] = useState<Tab>('mintis')
  const [selectedPost, setSelectedPost] = useState<MintisNewsPost | null>(null)
  const mintisNews = useAsync(() => loadNewsFeed(), [])
  const notes = useAsync(() => api.invoke('versions:patchNotes'), [])
  return (
    <div class="page page--news">
      <div class="page-head">
        <div><h1>News</h1><p>What’s new in Mintis and in Minecraft.</p></div>
        <div class="btabs btabs--inline" role="tablist">{TABS.map(([t, label]) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{label}</button>)}</div>
      </div>
      <div class="news-scroll">
        {tab !== 'minecraft' && (
          <section class="nsec">
            <div class="eyebrow">From Mintis</div>
            {mintisNews.loading && !mintisNews.data ? (
              <div class="news-post-grid">{Array.from({ length: 2 }, (_, i) => <Skeleton key={i} h={230} r={16} />)}</div>
            ) : mintisNews.error ? (
              <div class="card"><EmptyState icon={Newspaper} title="Couldn’t load Mintis news" action={<Button icon={RefreshCw} onClick={mintisNews.reload}>Try again</Button>}>{mintisNews.error}</EmptyState></div>
            ) : (mintisNews.data ?? []).length === 0 ? (
              <div class="card"><EmptyState icon={Newspaper} title="No Mintis news yet">Add posts to MintisNews.json in the news repository.</EmptyState></div>
            ) : (
              <div class="news-post-grid">{(mintisNews.data ?? []).map((post) => <NewsPostCard key={post.id} post={post} onOpen={setSelectedPost} />)}</div>
            )}
          </section>
        )}
        {tab !== 'mintis' && (
          <section class="nsec">
            <div class="eyebrow">Minecraft patch notes</div>
            {notes.loading && !notes.data ? (
              <div class="ngrid">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={250} r={16} />)}</div>
            ) : notes.error ? (
              <div class="card"><EmptyState icon={Newspaper} title="Couldn’t load Minecraft news" action={<Button icon={RefreshCw} onClick={notes.reload}>Try again</Button>}>{notes.error}</EmptyState></div>
            ) : (notes.data ?? []).length === 0 ? (
              <div class="card"><EmptyState icon={Newspaper} title="Nothing here yet">No patch notes were returned.</EmptyState></div>
            ) : (
              <div class="ngrid">{(notes.data ?? []).slice(0, 18).map((n) => <PatchCard key={n.id} n={n} />)}</div>
            )}
          </section>
        )}
      </div>
      {selectedPost && (
        <Modal title="Mintis News" onClose={() => setSelectedPost(null)} wide className="modal--news-post">
          <div class="news-post-reader__meta">
            {selectedPost.skinImage && <img src={resolveNewsImageUrl(selectedPost.skinImage)} alt="" />}
            <div class="news-post-reader__heading">
              <span class="ch">{selectedPost.tag}</span>
              <h2>{selectedPost.title}</h2>
            </div>
          </div>
          {selectedPost.image && (
            <img class="news-post-reader__image" src={resolveNewsImageUrl(selectedPost.image)} alt="" />
          )}
          {selectedPost.summary && <p class="news-post-reader__summary">{selectedPost.summary}</p>}
          <section class="news-post-reader__content">
            <h3>What’s new</h3>
            <p class="news-post-reader__message">{selectedPost.message}</p>
          </section>
        </Modal>
      )}
    </div>
  )
}
