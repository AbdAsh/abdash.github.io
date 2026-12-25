import { isWork } from './work'

/**
 * The nine chapters of the page, in order. The header, the footer and the
 * "where you are" indicator all read this list; a chapter's number is its
 * position in it.
 */
export const CHAPTERS = [
  { id: 'top', label: 'nav.top' },
  { id: 'how', label: 'nav.how' },
  { id: 'experience', label: 'nav.exp' },
  { id: 'clients', label: 'nav.clients' },
  { id: 'labs', label: 'nav.labs' },
  { id: 'projects', label: 'nav.proj' },
  { id: 'interview', label: 'nav.iv' },
  { id: 'skills', label: 'nav.skills' },
  { id: 'contact', label: 'nav.contact' },
] as const

export type ChapterId = (typeof CHAPTERS)[number]['id']

/** The chapters of the page at this address: the work page leaves out two. */
export const chaptersOf = (url: URL) =>
  isWork(url) ? CHAPTERS.filter((c) => c.id !== 'interview' && c.id !== 'contact') : CHAPTERS

/** "03" for the third chapter. */
export const chapterNo = (id: ChapterId, url: URL) =>
  String(chaptersOf(url).findIndex((c) => c.id === id) + 1).padStart(2, '0')

/** Every second chapter has a tinted background, so that neighbours stand apart. This is its class. */
export const band = (id: ChapterId, url: URL) => (Number(chapterNo(id, url)) % 2 === 0 ? 'sec--band' : undefined)
