import { api } from '../lib/api'
import { formatBytes, formatEta, formatSpeed } from '../lib/format'
import { downloads, game } from '../lib/store'
import { Badge, Button, EmptyState, Progress } from '../components/ui/controls'
import { Icon } from '../components/ui/Icon'
import { Package, Download, Eraser, X } from '../components/ui/icon-set'
import type { DownloadTask } from '../../shared/types'

const TONE = { queued: 'neutral', active: 'accent', done: 'success', failed: 'danger', cancelled: 'neutral' } as const
const LABEL = { queued: 'Queued', active: 'Downloading', done: 'Complete', failed: 'Failed', cancelled: 'Cancelled' } as const

function Row({ t }: { t: DownloadTask }) {
  const pct = t.bytesTotal > 0 ? t.bytesDone / t.bytesTotal : null
  const cancellable = t.status === 'active' && t.kind === 'game' && game.value.phase === 'downloading'
  return (
    <div class="dl-row">
      <div class="chip-cover"><Icon icon={Package} size={18} /></div>
      <div style={{ minWidth: '0px' }}>
        <div style={{ fontWeight: 600 }}>{t.title}</div>
        <div class="faint" style={{ fontSize: '12.5px' }}>{t.subtitle}</div>
        {t.error && <div style={{ color: 'var(--danger)', fontSize: '12.5px', marginTop: '4px' }}>{t.error}</div>}
      </div>
      <div>
        {t.status === 'active' ? (
          <>
            <Progress value={pct} />
            <div class="dl-meta">
              <span>{formatBytes(t.bytesDone)} / {t.bytesTotal ? formatBytes(t.bytesTotal) : '…'}</span>
              <span>{formatSpeed(t.speed)}</span>
              <span>ETA {formatEta(t.bytesTotal - t.bytesDone, t.speed)}</span>
            </div>
          </>
        ) : t.status === 'done' ? <span class="faint" style={{ fontSize: '12.5px' }}>{formatBytes(t.bytesTotal)}</span> : null}
      </div>
      <div class="row">
        <Badge tone={TONE[t.status]}>{LABEL[t.status]}</Badge>
        {cancellable && <Button size="sm" variant="ghost" iconOnly icon={X} title="Cancel" onClick={() => api.invoke('game:cancel')} />}
      </div>
    </div>
  )
}

export function Downloads() {
  const list = downloads.value
  const finished = list.some((t) => t.status !== 'active' && t.status !== 'queued')
  return (
    <div class="page">
      <div class="page__inner">
        <div class="page-head">
          <div><h1>Downloads</h1><p>Game files and content being installed.</p></div>
          <Button icon={Eraser} disabled={!finished} onClick={() => api.invoke('downloads:clearFinished')}>Clear finished</Button>
        </div>
        <div class="card">
          {list.length === 0 ? <EmptyState icon={Download} title="No downloads">When you launch an instance for the first time, its game files appear here with live progress.</EmptyState> : list.map((t) => <Row key={t.id} t={t} />)}
        </div>
      </div>
    </div>
  )
}
