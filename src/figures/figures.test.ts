import { describe, it, expect } from 'vitest'
import { figures } from './index'
import { order, figureNo } from './order'
import { fmt, plain, stepsHtml, stepHtml, frameHtml, KIND_ICON } from './fmt'
import type { Text } from './types'
import { icon, figureIcons, CHAPTER_ICON, LAB_ICON, CATEGORY_ICON, SKILL_ICON, STAT_ICON } from '../lib/icons'
import { clients, jobs, labs, projects, skills, stats } from '../data/site'

const inBothLanguages = (v: Text | undefined) =>
  typeof v === 'string' ? v.length > 0 : !!v && v.en.length > 0 && v.ar.length > 0

/**
 * Guards on the figure data.
 *
 * The engine draws whatever it is given and fails quietly: a wire to a node
 * that does not exist is simply not drawn, and a step that names a node by the
 * wrong id renders the words in the plain tone. These tests are for the
 * mistakes that would not show up as an error anywhere else.
 */
describe('figures', () => {
  it('has the 19 figures the page mounts, and no others', () => {
    expect(Object.keys(figures).sort()).toEqual([...order].sort())
    expect(order).toHaveLength(19)
  })

  it('numbers them in page order: how first, the voice agent last', () => {
    expect(figureNo('how')).toBe(1)
    expect(figureNo(jobs[jobs.length - 1].id)).toBe(2)
    expect(figureNo('concierge')).toBe(19)
  })

  it('numbers the figure of a client project before those of the labs', () => {
    expect(figureNo('coursefox')).toBe(jobs.length + 2)
    expect(figureNo(labs[0].id)).toBe(jobs.length + 3)
  })

  it('has a figure for every job, lab and project', () => {
    for (const x of [...jobs, ...labs, ...projects]) expect(figures[x.id], x.id).toBeDefined()
  })

  for (const [id, fig] of Object.entries(figures)) {
    describe(id, () => {
      const boxes = [...fig.nodes, ...(fig.groups ?? [])]
      const ids = new Set(boxes.map((n) => n.id))
      const wires = new Set((fig.edges ?? []).map((e) => e.id).filter(Boolean))

      it('has a caption, a description and two to five steps, each in both languages', () => {
        expect(inBothLanguages(fig.title)).toBe(true)
        expect(inBothLanguages(fig.alt)).toBe(true)
        expect(fig.steps.length).toBeGreaterThanOrEqual(2)
        expect(fig.steps.length).toBeLessThanOrEqual(5)
        for (const s of fig.steps) {
          expect(inBothLanguages(s.title)).toBe(true)
          expect(inBothLanguages(s.body)).toBe(true)
        }
      })

      it('gives every box a unique id', () => {
        expect(ids.size).toBe(boxes.length)
      })

      it('wires only things that exist', () => {
        for (const e of fig.edges ?? []) {
          for (const end of [e.from, e.to]) {
            if (end.startsWith('~')) expect(wires.has(end.slice(1)), end).toBe(true)
            else expect(ids.has(end), end).toBe(true)
          }
        }
      })

      it('shows nothing after the last step', () => {
        for (const x of [...boxes, ...(fig.edges ?? [])]) {
          if (x.s != null) expect(x.s).toBeLessThanOrEqual(fig.steps.length)
          if (x.u != null) expect(x.u).toBeLessThanOrEqual(fig.steps.length)
        }
      })

      it('names, in its steps, only terms that are drawn', () => {
        for (const m of JSON.stringify(fig.steps).matchAll(/\{\{([A-Za-z0-9_-]+)\|/g)) {
          expect(ids.has(m[1]), m[1]).toBe(true)
        }
      })

      it('uses icons that exist', () => {
        for (const n of fig.nodes) {
          const name = n.icon === false ? '' : n.icon || KIND_ICON[n.kind ?? 'box'] || ''
          if (name) expect(() => icon(name), name).not.toThrow()
        }
      })

      it('fits its grid in both layouts', () => {
        for (const n of boxes) {
          expect(n.at[0] + n.at[2] - 1, `${n.id} columns`).toBeLessThanOrEqual(fig.grid.cols)
          expect(n.at[1] + n.at[3] - 1, `${n.id} rows`).toBeLessThanOrEqual(fig.grid.rows)
          if (n.n && fig.narrow) {
            expect(n.n[0] + n.n[2] - 1, `${n.id} narrow columns`).toBeLessThanOrEqual(fig.narrow.cols)
            expect(n.n[1] + n.n[3] - 1, `${n.id} narrow rows`).toBeLessThanOrEqual(fig.narrow.rows)
          }
        }
      })

      it('has no em dash', () => {
        expect(JSON.stringify(fig)).not.toContain('—')
      })
    })
  }
})

describe('formatter', () => {
  it('escapes, then applies the two markers', () => {
    expect(fmt('a < b [[n8n]] {{x|term}}', 'en', { x: 'ink' })).toBe(
      'a &lt; b <bdi dir="ltr">n8n</bdi> <b class="xf-k t-ink">term</b>',
    )
  })

  it('picks the language, and falls back to English', () => {
    expect(fmt({ en: 'one', ar: 'واحد' }, 'ar')).toBe('واحد')
    expect(fmt('same', 'ar')).toBe('same')
  })

  it('keeps in-page links only in rich mode', () => {
    const text = 'See <a href="#p-library">the [[NPM]] library</a>.'
    expect(fmt(text, 'en', {}, true)).toBe('See <a href="#p-library">the <bdi dir="ltr">NPM</bdi> library</a>.')
    expect(fmt(text, 'en')).not.toContain('<a ')
  })

  it('strips every marker for text that is read aloud', () => {
    expect(plain('The {{llm|model}} runs on [[WebGPU]]', 'en')).toBe('The model runs on WebGPU')
  })

  it('numbers the steps of a list', () => {
    const html = stepsHtml(figures.apex, 'ar')
    expect(html.match(/<li data-s=/g)).toHaveLength(figures.apex.steps.length)
  })

  it('writes one step of a pinned scene with its position', () => {
    expect(stepHtml(figures.how, 2, 'en')).toContain('Step <bdi dir="ltr">2</bdi> of <bdi dir="ltr">4</bdi>')
    expect(stepHtml(figures.how, 9, 'en')).toBe('')
  })

  it('gives the frame its grid size, its number and a stepper that matches the step', () => {
    const html = frameHtml(figures.apex, { lang: 'en', no: 6, step: 4, glyph: () => '' })
    expect(html).toContain('--cols:12;--rows:11;--ncols:7;--nrows:14')
    expect(html).toContain('Fig. <bdi dir="ltr">6</bdi>')
    expect(html.match(/<i class="on"><\/i>/g)).toHaveLength(4)
    expect(html).toMatch(/xf-next"[^>]*disabled/)
    expect(html).not.toMatch(/xf-prev"[^>]*disabled/)
  })
})

describe('icons', () => {
  it('has an icon for every chapter, lab, project category, skill group and headline figure', () => {
    for (const l of labs) expect(LAB_ICON[l.id], l.id).toBeDefined()
    for (const p of [...clients, ...projects]) expect(CATEGORY_ICON[p.category], p.category).toBeDefined()
    for (const s of skills) expect(SKILL_ICON[s.category], s.category).toBeDefined()
    for (const s of stats) expect(STAT_ICON[s.id], s.id).toBeDefined()
    for (const map of [CHAPTER_ICON, LAB_ICON, CATEGORY_ICON, SKILL_ICON, STAT_ICON]) {
      for (const name of Object.values(map)) expect(() => icon(name), name).not.toThrow()
    }
  })

  it('refuses a name that does not exist, instead of drawing nothing', () => {
    expect(() => icon('no-such-icon')).toThrow(/no-such-icon/)
  })

  it('gives the engine every icon the figures use', () => {
    const map = figureIcons()
    expect(map['chevron-left']).toContain('<path')
    for (const fig of Object.values(figures)) {
      for (const n of fig.nodes) if (typeof n.icon === 'string') expect(map[n.icon], n.icon).toBeTruthy()
    }
  })
})
