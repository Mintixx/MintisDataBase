import { useEffect, useState } from 'preact/hooks'
import { activeAccount } from '../../lib/store'
import { resolveMailImageUrl, type LauncherMessage } from '../../lib/mail-feed'
import { loadMailFeed } from '../../services/content'
import { orderMailMessages } from '../../../shared/mail-feed'
import { Avatar } from '../ui/Avatar'
import { Icon } from '../ui/Icon'
import { Dropdown } from '../ui/overlays'
import { ChevronLeft, Mail, RefreshCw, Star } from '../ui/icon-set'

function dateLabel(value: string): string {
  return new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function MailInbox({ onCount }: { onCount: (count: number) => void }) {
  const [messages, setMessages] = useState<LauncherMessage[]>([])
  const [selected, setSelected] = useState<LauncherMessage | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const account = activeAccount()
  const selectedHead = selected?.head === 'active' ? account?.id : selected?.head ?? account?.id

  const refresh = async () => {
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      const next = await loadMailFeed()
      setMessages(orderMailMessages(next))
      setSelected(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void refresh() }, [])
  useEffect(() => onCount(messages.length), [messages.length, onCount])

  return (
    <div class="mail-menu" role="region" aria-label="Launcher messages">
      <div class="mail-menu__head">
        {selected ? (
          <button type="button" class="mail-menu__back" aria-label="Back to messages" onClick={() => setSelected(null)}>
            <Icon icon={ChevronLeft} size={16} />
          </button>
        ) : (
          <Icon icon={Mail} size={16} />
        )}
        <b>{selected ? 'Message' : 'Inbox'}</b>
        <span class="grow" />
        <button type="button" class="mail-menu__refresh" aria-label="Refresh messages" disabled={loading} onClick={() => void refresh()}>
          <Icon icon={RefreshCw} size={15} class={loading ? 'spin' : ''} />
        </button>
      </div>
      {error && (
        <div class="mail-menu__error" role="alert">
          <b>Couldn’t load messages</b>
          <span>{error}</span>
          <small>Feed format: a JSON array with a title and message for each item.</small>
          <button type="button" class="mail-menu__retry" disabled={loading} onClick={() => void refresh()}>Try again</button>
        </div>
      )}
      {!error && loading && <div class="mail-menu__state">Loading messages…</div>}
      {!error && !loading && selected && (
        <article class="mail-message">
          <div class="mail-message__identity">
            {selectedHead && <Avatar uuid={selectedHead} size={34} />}
            <div class="mail-message__sender">
              <b>{selected.from}</b>
              {selected.sentAt && <time dateTime={selected.sentAt}>{dateLabel(selected.sentAt)}</time>}
            </div>
            {selected.pinned && <span class="mail-pinned"><Icon icon={Star} size={15} class="mail-pinned__icon" />Pinned</span>}
          </div>
          <h3>{selected.subject}</h3>
          <p>{selected.body}</p>
          {selected.image && <img class="mail-message__image" src={resolveMailImageUrl(selected.image)} alt={`${selected.subject} attachment`} />}
        </article>
      )}
      {!error && !loading && messages.length === 0 && (
        <div class="mail-menu__state">No messages yet.</div>
      )}
      {!error && !loading && !selected && messages.length > 0 && (
        <div class="mail-list">
          {messages.map((message) => {
            const head = message.head === 'active' ? account?.id : message.head ?? account?.id
            return (
              <button key={message.id} type="button" class="mail-row" onClick={() => setSelected(message)}>
                {head && <Avatar uuid={head} size={34} />}
                <span class="mail-row__content">
                  <span class="mail-row__top">
                    <b>{message.subject}</b>
                    {message.sentAt && <time dateTime={message.sentAt}>{dateLabel(message.sentAt)}</time>}
                    {message.pinned && <Icon icon={Star} size={14} class="mail-row__pinned" />}
                  </span>
                  <span class="mail-row__from">{message.from}</span>
                  <span class="mail-row__preview">{message.body}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function MailMenu() {
  const [count, setCount] = useState(0)
  const signedIn = !!activeAccount()

  return (
    <Dropdown
      align="right"
      trigger={(toggle, open) => (
        <button
          type="button"
          class="mail-btn"
          aria-label={!signedIn ? 'Log in to access messages' : count ? `Open launcher messages, ${count} messages` : 'Open launcher messages'}
          aria-expanded={open}
          disabled={!signedIn}
          onClick={toggle}
        >
          <Icon icon={Mail} size={17} />
          {count > 0 && <span class="mail-btn__count">{count > 99 ? '99+' : count}</span>}
        </button>
      )}
    >
      {() => <MailInbox onCount={setCount} />}
    </Dropdown>
  )
}
