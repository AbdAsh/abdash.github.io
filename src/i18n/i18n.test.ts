import { existsSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { tables, t, plain, dir, other } from './index'
import { jobs, labs, projects, websites } from '../data/site'

describe('string tables', () => {
  it('has the same keys in both languages', () => {
    const en = Object.keys(tables.en).sort()
    const ar = Object.keys(tables.ar).sort()
    expect(ar.filter((k) => !en.includes(k))).toEqual([])
    expect(en.filter((k) => !ar.includes(k))).toEqual([])
  })

  it('has no empty string and no unconverted marker', () => {
    for (const lang of ['en', 'ar'] as const) {
      for (const [k, v] of Object.entries(tables[lang])) {
        expect(v.trim(), `${lang}:${k}`).not.toBe('')
        expect(v, `${lang}:${k}`).not.toMatch(/\[\[|\]\]/)
      }
    }
  })

  it('keeps the search-result description short enough to be shown whole', () => {
    // Search engines cut a description at roughly 160 characters. The first
    // version of this page ran to 223, and it was the labs' own SEO reviewer
    // (Critiq) that said so.
    for (const lang of ['en', 'ar'] as const) {
      expect(plain(lang, 'description').length, lang).toBeLessThanOrEqual(160)
      expect(plain(lang, 'description').length, lang).toBeGreaterThanOrEqual(70)
    }
  })

  it('wraps Latin islands in Arabic text', () => {
    expect(t('ar', 'hero.role')).toContain('<bdi dir="ltr">Fullstack</bdi>')
  })

  it('actually translates: no Arabic string is a copy of the English one', () => {
    // A few are legitimately the same: the websites that have one address for
    // every language, and the picture of the one that is only in English. If a
    // key is added whose Arabic is meant to equal the English, list it here on
    // purpose.
    const same = Object.keys(tables.en).filter((k) => tables.en[k] === tables.ar[k])
    expect(same.sort()).toEqual(['site.coursefox.img', 'site.coursefox.url', 'site.desilla.url', 'site.ruya.url'])
  })

  it('throws on a key that does not exist', () => {
    expect(() => t('en', 'no.such.key')).toThrow(/no\.such\.key/)
  })

  it('strips markup for attribute values', () => {
    expect(plain('ar', 'hero.role')).not.toMatch(/[<>]/)
    expect(plain('en', 'copy')).toBe('Copy the email address')
  })

  it('knows which way each language reads, and its opposite', () => {
    expect(dir('en')).toBe('ltr')
    expect(dir('ar')).toBe('rtl')
    expect(other('en')).toBe('ar')
    expect(other('ar')).toBe('en')
  })

  it('has no em dash in either language', () => {
    expect(JSON.stringify(tables)).not.toContain('—')
  })

  it('keeps the counts written in headings equal to the lists', () => {
    // These headings spell a number out. Arabic cannot be checked the same way,
    // so a failure here is the reminder to update both.
    const words = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
    expect(tables.en['exp.h']).toContain(`${words[jobs.length]} roles`)
    expect(tables.en['labs.h']).toContain(`${words[labs.length]} live labs`)
    expect(tables.en['proj.h']).toContain(`${words[projects.length]} projects`)
    expect(tables.en['proj.work']).toContain(`${words[projects.length + websites.length]} projects`)
  })

  it('has a picture of every website, in each language', () => {
    const sites = [...websites, ...projects].filter((p) => p.site)
    expect(sites).toHaveLength(5)
    for (const { id } of sites) {
      for (const lang of ['en', 'ar'] as const) expect(existsSync('public' + t(lang, `site.${id}.img`)), `${id} ${lang}`).toBe(true)
    }
  })

  it('has a role, a line or a title for every entry in the content module', () => {
    for (const j of jobs) expect(tables.ar[`job.${j.id}.role`], j.id).toBeTruthy()
    for (const l of labs) expect(tables.ar[`lab.${l.id}.line`], l.id).toBeTruthy()
    for (const p of [...websites, ...projects]) {
      expect(tables.ar[`project.${p.id}.title`], p.id).toBeTruthy()
      expect(tables.ar[`project.${p.id}.description`], p.id).toBeTruthy()
    }
  })
})
