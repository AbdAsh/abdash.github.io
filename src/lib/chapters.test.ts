import { describe, it, expect } from 'vitest'
import { band, chapterNo, chaptersOf } from './chapters'

const PAGES = ['/', '/ar/', '/work/', '/ar/work/'].map((path) => new URL(path, 'https://abdash.net'))

describe('chapters', () => {
  it('puts the client work right before the labs, on every page', () => {
    for (const url of PAGES) {
      const ids = chaptersOf(url).map((c) => c.id)
      expect(ids.indexOf('clients'), url.pathname).toBeGreaterThan(ids.indexOf('experience'))
      expect(ids[ids.indexOf('clients') + 1], url.pathname).toBe('labs')
      expect(chapterNo('clients', url), url.pathname).toBe('04')
    }
  })

  it('tints every second chapter, so no two neighbours look the same', () => {
    for (const url of PAGES) {
      const tinted = chaptersOf(url).map((c) => band(c.id, url) !== undefined)
      expect(tinted, url.pathname).toEqual(tinted.map((_, i) => i % 2 === 1))
    }
  })
})
