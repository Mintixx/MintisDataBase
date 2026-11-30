import { describe, expect, it } from 'vitest'
import { DownloadRegistry } from '../electron/services/downloads'

describe('DownloadRegistry', () => {
  it('tracks lifecycle and ignores late progress after completion', () => {
    const r = new DownloadRegistry()
    const id = r.create({ title: 'a', subtitle: '', kind: 'mod' })
    r.progress(id, 5, 10, 2)
    r.complete(id)
    r.progress(id, 1, 10, 9)
    expect(r.list()[0]).toMatchObject({ status: 'done', bytesDone: 10, speed: 0 })
  })

  it('cannot fail or cancel a finished task; clearFinished keeps active ones', () => {
    const r = new DownloadRegistry()
    const a = r.create({ title: 'a', subtitle: '', kind: 'mod' })
    const b = r.create({ title: 'b', subtitle: '', kind: 'mod' })
    r.complete(a)
    r.fail(a, 'x')
    expect(r.list().find((t) => t.id === a)?.status).toBe('done')
    r.clearFinished()
    expect(r.list().map((t) => t.id)).toEqual([b])
  })
})
