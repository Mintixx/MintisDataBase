import { describe, expect, it } from 'vitest'
import { orderMailMessages, parseMailFeed } from '../shared/mail-feed'

const message = {
  id: 'welcome-1',
  from: 'Mintis Team',
  subject: 'Welcome',
  body: 'Thanks for using Mintis.',
  sentAt: '2026-11-29T12:00:00Z'
}

describe('launcher mail feed', () => {
  it('parses the simple array format with optional images', () => {
    expect(parseMailFeed([{ id: 'welcome', title: 'Welcome', message: 'Hello!', head: 'Notch', image: 'images/welcome.png', pinned: 'True' }])).toEqual([
      { id: 'welcome', from: 'Mintis Team', subject: 'Welcome', body: 'Hello!', image: 'images/welcome.png', head: 'Notch', pinned: true }
    ])
    expect(parseMailFeed([])).toEqual([])
  })

  it('keeps generated message ids stable when another message is added', () => {
    const first = parseMailFeed([{ title: 'Welcome', message: 'Hello!' }])[0]
    const afterAdding = parseMailFeed([
      { title: 'Update', message: 'New release!' },
      { title: 'Welcome', message: 'Hello!' }
    ])[1]
    expect(afterAdding.id).toBe(first.id)
  })

  it('parses a versioned feed and permits an empty inbox', () => {
    expect(parseMailFeed({ version: 1, messages: [message] })).toEqual([message])
    expect(parseMailFeed({ version: 1, messages: [] })).toEqual([])
  })

  it('rejects invalid message fields, dates, images, and duplicate ids', () => {
    expect(() => parseMailFeed({ version: 1, messages: [{ ...message, body: '' }] })).toThrow(/body/)
    expect(() => parseMailFeed({ version: 1, messages: [{ ...message, sentAt: 'soon' }] })).toThrow(/sentAt/)
    expect(() => parseMailFeed({ version: 1, messages: [message, message] })).toThrow(/duplicate/)
    expect(() => parseMailFeed([{ title: 'Welcome', message: 'Hello', image: 'https://example.com/image.png' }])).toThrow(/raw.githubusercontent.com/)
    expect(() => parseMailFeed([{ title: 'Welcome', message: 'Hello', head: 'invalid username!' }])).toThrow(/head/)
  })

  it('orders JSON-pinned messages first and accepts false values', () => {
    const messages = parseMailFeed([
      { id: 'regular', title: 'Regular', message: 'Hello.', pinned: false },
      { id: 'pinned', title: 'Pinned', message: 'Keep this.', pinned: true }
    ])
    expect(orderMailMessages(messages).map((item) => item.id)).toEqual(['pinned', 'regular'])
  })
})
