/**
 * Icons, read at build time. Never import this from code that runs in the browser:
 * it reads files.
 *
 * One family is used everywhere, Lucide (ISC licence, lucide.dev), taken from the
 * lucide-static package so that only the icons the page uses reach the HTML. The
 * GitHub and LinkedIn marks are not in Lucide and are kept from the previous site.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { figures } from '../figures'
import { ENGINE_ICONS, KIND_ICON } from '../figures/fmt'

const LUCIDE = join(process.cwd(), 'node_modules', 'lucide-static', 'icons')

const BRAND: Record<string, string> = {
  github:
    '<path fill="currentColor" stroke="none" d="M12 2.247a10 10 0 0 0-3.162 19.487c.5.088.687-.212.687-.475 0-.237-.012-1.025-.012-1.862-2.513.462-3.163-.613-3.363-1.175a3.636 3.636 0 0 0-1.025-1.413c-.35-.187-.85-.65-.013-.662a2.001 2.001 0 0 1 1.538 1.025 2.137 2.137 0 0 0 2.912.825 2.104 2.104 0 0 1 .638-1.338c-2.225-.25-4.55-1.112-4.55-4.937a3.892 3.892 0 0 1 1.025-2.688 3.594 3.594 0 0 1 .1-2.65s.837-.262 2.75 1.025a9.427 9.427 0 0 1 5 0c1.912-1.3 2.75-1.025 2.75-1.025a3.593 3.593 0 0 1 .1 2.65 3.869 3.869 0 0 1 1.025 2.688c0 3.837-2.338 4.687-4.563 4.937a2.368 2.368 0 0 1 .675 1.85c0 1.338-.012 2.413-.012 2.75 0 .263.187.575.687.475A10.005 10.005 0 0 0 12 2.247z"/>',
  linkedin:
    '<path fill="currentColor" stroke="none" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>',
}

const cache = new Map<string, string>()

/** The inner markup of an icon, to put inside an <svg viewBox="0 0 24 24">. Throws on a name that does not exist. */
export function icon(name: string): string {
  const hit = cache.get(name)
  if (hit !== undefined) return hit
  let markup = BRAND[name]
  if (markup === undefined) {
    const file = join(LUCIDE, name + '.svg')
    if (!existsSync(file)) throw new Error(`icons: there is no Lucide icon called "${name}"`)
    const svg = readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '')
    const inner = svg.match(/<svg[^>]*>([\s\S]*?)<\/svg>/)
    if (!inner) throw new Error(`icons: could not read "${name}"`)
    markup = inner[1].replace(/\s*\n\s*/g, '').replace(/\s+\/>/g, '/>').trim()
  }
  cache.set(name, markup)
  return markup
}

/** A whole icon, for markup that is built as a string. */
export const glyph = (name: string) => '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + icon(name) + '</svg>'

/** Which icon stands for each chapter, lab, project category and skill group. */
export const CHAPTER_ICON: Record<string, string> = {
  top: 'user-round',
  how: 'workflow',
  experience: 'briefcase',
  clients: 'handshake',
  labs: 'flask-conical',
  projects: 'blocks',
  interview: 'audio-lines',
  skills: 'wrench',
  contact: 'mail',
}
export const STAT_ICON: Record<string, string> = {
  years: 'calendar-range',
  roles: 'briefcase',
  employers: 'building-2',
  languages: 'languages',
  labs: 'flask-conical',
}
export const LAB_ICON: Record<string, string> = {
  recto: 'book-open',
  asksheet: 'table-2',
  critiq: 'scan-search',
  raglab: 'gauge',
  graphread: 'waypoints',
  planemode: 'plane',
}
export const CATEGORY_ICON: Record<string, string> = {
  AI: 'bot',
  Frontend: 'layout-template',
  Fullstack: 'layers',
  Website: 'globe',
}
export const SKILL_ICON: Record<string, string> = {
  Frontend: 'layout-template',
  Languages: 'braces',
  'AI/ML': 'brain-circuit',
  DevOps: 'container',
  Backend: 'database',
  Mobile: 'smartphone',
}

/** Every icon the figures and their engine draw, by name: the map the engine gets in the browser. */
export function figureIcons(): Record<string, string> {
  const names = new Set<string>([...ENGINE_ICONS, ...Object.values(KIND_ICON)])
  for (const fig of Object.values(figures)) {
    for (const n of fig.nodes) if (typeof n.icon === 'string') names.add(n.icon)
  }
  return Object.fromEntries([...names].sort().map((name) => [name, icon(name)]))
}
