/**
 * The eight chapters of the page, in order. The header, the footer and the
 * "where you are" indicator all read this list; a chapter's number is its
 * position in it.
 */
export const CHAPTERS = [
  { id: 'top', label: 'nav.top' },
  { id: 'how', label: 'nav.how' },
  { id: 'experience', label: 'nav.exp' },
  { id: 'labs', label: 'nav.labs' },
  { id: 'projects', label: 'nav.proj' },
  { id: 'interview', label: 'nav.iv' },
  { id: 'skills', label: 'nav.skills' },
  { id: 'contact', label: 'nav.contact' },
] as const

export type ChapterId = (typeof CHAPTERS)[number]['id']

/** "03" for the third chapter. */
export const chapterNo = (id: ChapterId) => String(CHAPTERS.findIndex((c) => c.id === id) + 1).padStart(2, '0')
