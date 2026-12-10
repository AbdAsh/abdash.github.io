/**
 * Every explainer figure on the page, by id.
 *
 * A figure's id is also the id of the entry it explains: a job, a lab or a project
 * in src/data/site.ts. `how` is the pinned scene in chapter 02 and `concierge` the
 * voice agent's figure in chapter 06.
 *
 * This module goes to the browser with the engine, so it imports nothing but the
 * figures. Their order on the page is in order.ts, which only the build reads.
 */
import type { Figure } from './types'

import apex from './data/apex'
import asksheet from './data/asksheet'
import bizplan from './data/bizplan'
import concierge from './data/concierge'
import coursefox from './data/coursefox'
import critiq from './data/critiq'
import cybFe from './data/cyb-fe'
import cybSenior from './data/cyb-senior'
import evoting from './data/evoting'
import generator from './data/generator'
import graphread from './data/graphread'
import how from './data/how'
import library from './data/library'
import megaventory from './data/megaventory'
import optimum from './data/optimum'
import planemode from './data/planemode'
import raglab from './data/raglab'
import recto from './data/recto'
import restaurant from './data/restaurant'

export const figures: Record<string, Figure> = {
  apex,
  asksheet,
  bizplan,
  concierge,
  coursefox,
  critiq,
  'cyb-fe': cybFe,
  'cyb-senior': cybSenior,
  evoting,
  generator,
  graphread,
  how,
  library,
  megaventory,
  optimum,
  planemode,
  raglab,
  recto,
  restaurant,
}
