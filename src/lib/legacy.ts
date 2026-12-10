/**
 * Where the old dashboard's tabs went.
 *
 * `?tab=` values were public addresses, and labs.abdash.net still sends its
 * visitors to `?tab=ai`. Each maps to a chapter of the one-page site; an empty
 * string is the top of the page. The page rewrites the address and scrolls.
 */
export const TAB_TO_HASH: Record<string, string> = {
  about: '',
  experience: '#experience',
  projects: '#projects',
  skills: '#skills',
  ai: '#labs',
}
