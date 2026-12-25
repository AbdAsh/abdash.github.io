/**
 * Where each figure sits on the page. Build time only: it reads the content
 * module, which the browser has no need to download.
 */
import { clients, jobs, labs, projects } from '../data/site'
import { figures } from './index'

/**
 * Figure ids in the order they appear on the page. "Fig. N" is a position in
 * this list, so the number the server prints and the number the engine counts
 * in the browser are the same.
 */
export const order: string[] = [
  'how',
  ...[...jobs].reverse().map((j) => j.id),
  ...clients.map((c) => c.id).filter((id) => id in figures),
  ...labs.map((l) => l.id),
  ...projects.map((p) => p.id),
  'concierge',
]

export const figureNo = (id: string) => order.indexOf(id) + 1
