import { describe, expect, it } from 'vitest'
import { parseNewsFeed } from '../shared/news-feed'

describe('Mintis news feed', () => {
  it('parses posts with configurable card content and images', () => {
    expect(parseNewsFeed([{
      id: 'welcome',
      title: 'Welcome to Mintis',
      tag: 'FEATURES',
      summary: 'A short card preview.',
      message: 'First line.\nSecond line.',
      image: 'images/scene.png',
      skinImage: 'images/skin.png',
      background: '#123456'
    }])).toEqual([{
      id: 'welcome',
      title: 'Welcome to Mintis',
      tag: 'FEATURES',
      summary: 'A short card preview.',
      message: 'First line.\nSecond line.',
      image: 'images/scene.png',
      skinImage: 'images/skin.png',
      background: '#123456'
    }])
  })

  it('accepts an empty feed and creates stable ids when omitted', () => {
    expect(parseNewsFeed([])).toEqual([])
    const [post] = parseNewsFeed([{ title: 'Update', tag: 'NEWS', message: 'A post.' }])
    expect(parseNewsFeed([{ title: 'Update', tag: 'NEWS', message: 'A post.' }])[0].id).toBe(post.id)
  })

  it('joins numbered lines in numeric order and preserves explicit blank lines', () => {
    const [post] = parseNewsFeed([{
      title: 'Update',
      tag: 'NEWS',
      line_2: 'Second line.',
      line_1: 'First line.',
      line_3: '',
      line_4: 'Last line.'
    }])
    expect(post.message).toBe('First line.\nSecond line.\n\nLast line.')
  })

  it('rejects invalid post fields and image hosts', () => {
    expect(() => parseNewsFeed([{ title: 'Update', tag: 'NEWS', message: '' }])).toThrow(/message/)
    expect(() => parseNewsFeed([{ title: 'Update', tag: 'NEWS', line_1: 42 }])).toThrow(/line_1/)
    expect(() => parseNewsFeed([{ title: 'Update', tag: 'NEWS', message: 'One', line_1: 'Two' }])).toThrow(/either/)
    expect(() => parseNewsFeed([{ title: 'Update', tag: 'NEWS', message: 'A post.', background: 'red' }])).toThrow(/background/)
    expect(() => parseNewsFeed([{ title: 'Update', tag: 'NEWS', message: 'A post.', skinImage: 'https://example.com/skin.png' }])).toThrow(/raw.githubusercontent.com/)
  })
})
