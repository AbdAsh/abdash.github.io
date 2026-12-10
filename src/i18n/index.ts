/**
 * The page's strings, per language.
 *
 * The server renders one language into the HTML. Both tables are also embedded
 * in the page as JSON, which is what lets the language switch mirror the page
 * in place instead of loading another document.
 */
import { en } from './en'
import { ar } from './ar'

export type Lang = 'en' | 'ar'

export const LANGS: readonly Lang[] = ['en', 'ar']
export const NAMES: Record<Lang, string> = { en: 'English', ar: 'العربية' }
/** Where each language lives. The switch rewrites the address to match. */
export const PATHS: Record<Lang, string> = { en: '/', ar: '/ar/' }

export const dir = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr')
export const other = (lang: Lang): Lang => (lang === 'ar' ? 'en' : 'ar')

/** `[[Latin]]` marks a left-to-right island inside right-to-left text. */
const islands = (s: string) => s.replace(/\[\[(.+?)\]\]/g, '<bdi dir="ltr">$1</bdi>')

const ready = (table: Record<string, string>) =>
  Object.fromEntries(Object.entries(table).map(([k, v]) => [k, islands(v)]))

/** Every string on the page, as HTML. */
export const tables: Record<Lang, Record<string, string>> = { en: ready(en), ar: ready(ar) }

/** A missing key stops the build. A page that renders "undefined" would not. */
export function t(lang: Lang, key: string): string {
  const value = tables[lang][key]
  if (value === undefined) throw new Error(`i18n: no "${key}" in the ${lang} table`)
  return value
}

export const has = (key: string) => key in tables.en

/** The same string with its markup removed, for attributes and the document title. */
export function plain(lang: Lang, key: string): string {
  return t(lang, key)
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}
