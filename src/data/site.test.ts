import { describe, it, expect } from 'vitest'
import {
  identity,
  about,
  highlights,
  stats,
  jobs,
  projects,
  skills,
  labs,
  featuredLab,
  suggestions,
  clients,
} from './site'

/**
 * Guards on the content module.
 *
 * Everything the page shows and everything the voice agent says about a real
 * person comes from this one file, so the checks here are about the facts
 * agreeing with each other, not about formatting.
 */
describe('site data', () => {
  it('keeps the headline figures equal to what the lists say', () => {
    const by = Object.fromEntries(stats.map((s) => [s.id, s.value]))
    expect(by.roles).toBe(String(jobs.length))
    expect(by.employers).toBe(String(new Set(jobs.map((j) => j.company)).size))
    expect(by.languages).toBe(String(identity.languages.length))
    expect(by.labs).toBe(String(labs.length))
  })

  it('puts the years figure first, because the dossier quotes the first one', () => {
    expect(stats[0].id).toBe('years')
  })

  it('dates every job as MM/YYYY and has exactly one current job', () => {
    for (const j of jobs) expect(j.period).toMatch(/^\d{2}\/\d{4} – (\d{2}\/\d{4}|Present)$/)
    expect(jobs.filter((j) => /Present/.test(j.period))).toHaveLength(1)
  })

  it('lists the jobs newest first', () => {
    const start = (period: string) => {
      const [month, year] = period.slice(0, 7).split('/').map(Number)
      return year * 12 + month
    }
    const starts = jobs.map((j) => start(j.period))
    expect(starts).toEqual([...starts].sort((a, b) => b - a))
  })

  it('gives every entry a unique id', () => {
    const ids = [...jobs, ...clients, ...labs, ...projects].map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('has no em dash and no ampersand shorthand in page copy', () => {
    const copy = JSON.stringify({ about, highlights, jobs, clients, labs, projects, suggestions })
    expect(copy).not.toContain('—')
    expect(copy).not.toMatch(/ & /)
  })

  it('lists six labs on labs.abdash.net, one of them featured', () => {
    expect(labs).toHaveLength(6)
    for (const l of labs) expect(l.url).toBe(`https://labs.abdash.net/${l.id}/`)
    expect(labs.map((l) => l.id)).toContain(featuredLab)
  })

  it('gives every client project the secure address of its live website', () => {
    expect(clients.length).toBeGreaterThan(0)
    for (const c of clients) expect(c.site?.url, c.id).toMatch(new RegExp(`^https://${c.site?.name}/`))
  })

  it('keeps client work apart from the other projects', () => {
    expect(projects.filter((p) => p.site || p.category === 'Website')).toEqual([])
  })

  it('lists 24 skills in six groups', () => {
    expect(skills).toHaveLength(24)
    expect(new Set(skills.map((s) => s.category)).size).toBe(6)
  })
})
