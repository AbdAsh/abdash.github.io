/**
 * The page comes in two versions. /work/ and /ar/work/ are the page without the
 * voice agent and the contact chapter, for places where contact details don't
 * belong. They also show live websites among the projects. Nothing links to them,
 * and search engines are asked to leave them out.
 *
 * A component asks which version it is in by passing Astro.url.
 */
import { PATHS, type Lang } from '../i18n'

export const isWork = (url: URL) => /\/work\/?$/.test(url.pathname)

/** Where each language of this version lives. */
export const pathsOf = (url: URL): Record<Lang, string> => (isWork(url) ? { en: '/work/', ar: '/ar/work/' } : PATHS)
