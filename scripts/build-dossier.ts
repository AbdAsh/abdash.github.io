/**
 * Compiles the concierge's knowledge base into a single markdown dossier.
 *
 * Run:  node --experimental-strip-types scripts/build-dossier.ts
 *
 * The dossier is generated rather than pasted, and committed rather than built
 * at deploy time, for two reasons:
 *
 *   - Regenerating after a site edit is one command, so the agent's facts and
 *     the site's facts cannot quietly drift apart.
 *   - Because the output is in git, any change to what the agent will say about
 *     a real person shows up in a diff and gets reviewed, instead of appearing
 *     silently in production.
 *
 * The facts come from src/data/site.ts, the same module the page renders, and
 * the project descriptions from the lab specs. Nothing is scraped from markup.
 *
 * What can still go wrong fails loudly. A spec that lost its heading or its
 * one-liner, a job with no start date, a timeline with no current role: each
 * throws rather than emitting a section that looks complete and is not. A
 * dossier with a missing Experience block would not look broken, it would look
 * like someone with no job history.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
// The `.ts` extension is required: Node's type stripping does not resolve without it.
import { identity, about, highlights, stats, jobs, clients, projects, skills } from '../src/data/site.ts'
import type { Job } from '../src/data/site.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'src/data/dossier.md')

/**
 * The Edge Function cannot read the site repo at deploy time, so the dossier is
 * also emitted as a TypeScript module into the labs repo. Both copies are
 * written by this one command, because a concierge answering from a stale
 * dossier is the exact failure this script exists to prevent.
 *
 * Override with `--edge <path>`, or skip with `--no-edge`.
 */
const EDGE_DEFAULT = join(
  ROOT,
  '../abdash-labs/supabase/functions/concierge-turn/dossier.ts',
)

const SOURCES = {
  site: 'src/data/site.ts',
  specs: 'docs/superpowers/specs',
} as const

/** The seven AI projects, in lineup order, with their spec slugs. */
const AI_PROJECTS = [
  'recto',
  'concierge',
  'asksheet',
  'critiq',
  'raglab',
  'graphread',
  'planemode',
] as const

/* ── failure ────────────────────────────────────────────────────────────── */

class ExtractionError extends Error {
  constructor(what: string, file: string) {
    super(
      `build-dossier: could not find ${what} in ${file}.\n` +
        `Fix the source, not src/data/dossier.md: that file is overwritten on every run.`,
    )
    this.name = 'ExtractionError'
  }
}

function must<T>(value: T | null | undefined, what: string, file: string): T {
  if (value === null || value === undefined) throw new ExtractionError(what, file)
  return value
}

function read(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8')
}

/* ── derived facts ──────────────────────────────────────────────────────── */

/**
 * Career start, taken from the earliest job on the timeline.
 *
 * Derived rather than copied, because the site's years figure is a hand
 * written string that ages badly, while the timeline's dates do not.
 */
function careerStart(jobs: Job[]): { month: number; year: number } {
  const starts = jobs.map((j) => {
    const m = must(j.period.match(/^(\d{2})\/(\d{4})/), `a start date in "${j.period}"`, SOURCES.site)
    return { month: Number(m[1]), year: Number(m[2]) }
  })
  starts.sort((a, b) => a.year - b.year || a.month - b.month)
  return starts[0]
}

function yearsSince(start: { month: number; year: number }, now: Date): number {
  const months = (now.getFullYear() - start.year) * 12 + (now.getMonth() + 1 - start.month)
  return Math.floor(months / 12)
}

/* ── specs ──────────────────────────────────────────────────────────────── */

function spec(slug: string): { name: string; subtitle: string; oneLiner: string; file: string } {
  const rel = `${SOURCES.specs}/2026-08-01-${slug}-design.md`
  const md = read(rel)

  const heading = must(md.match(/^#\s+(.+?)\s*$/m)?.[1], 'the spec title', rel)
    .replace(/\s*—\s*Design\s*$/, '')
  const [name, ...rest] = heading.split(/\s*—\s*/)

  const oneLiner = must(md.match(/\*\*One-liner:\*\*\s*([\s\S]*?)\n\s*\n/)?.[1], 'the one-liner', rel)

  return {
    name: name.trim(),
    subtitle: rest.join(' — ').trim(),
    oneLiner: oneLiner.replace(/\s+/g, ' ').trim(),
    file: rel,
  }
}

/* ── document ───────────────────────────────────────────────────────────── */

function build(): string {
  const now = new Date()

  const who = identity
  const cards = highlights
  if (jobs.length === 0) throw new ExtractionError('any jobs', SOURCES.site)

  const start = careerStart(jobs)
  const years = yearsSince(start, now)
  // By the dated entry, not by array position.
  const current = must(
    jobs.find((j) => /present/i.test(j.period)),
    'a current role (no entry has an open-ended period)',
    SOURCES.site,
  )
  const companies = [...new Set(jobs.map((j) => j.company))]

  const specs = AI_PROJECTS.map(spec)
  const platform = spec('platform')

  const byCategory = new Map<string, string[]>()
  for (const s of skills) {
    if (!byCategory.has(s.category)) byCategory.set(s.category, [])
    byCategory.get(s.category)!.push(s.name)
  }

  const sourceList = [SOURCES.site, ...specs.map((s) => s.file), platform.file]

  const out: string[] = []
  const w = (line = '') => out.push(line)

  /* header */
  w('<!-- generated by build-dossier -->')
  w('<!-- Do not edit by hand. Regenerate: node --experimental-strip-types scripts/build-dossier.ts -->')
  w(`<!-- Generated: ${now.toISOString().slice(0, 10)} -->`)
  w('<!-- Sources:')
  for (const s of sourceList) w(`     ${s}`)
  w('-->')
  w()

  w(`# Dossier — ${who.name}`)
  w()
  w(
    'This is the complete knowledge base for the site concierge. The assistant answers only from ' +
      'this document. Anything not written here is something it does not know.',
  )
  w()

  /* identity */
  w('## Who he is')
  w()
  w(`- **Name:** ${who.name}`)
  w(`- **Title:** ${who.title}`)
  w(`- **Based in:** ${current.location}`)
  w(`- **Currently:** ${current.role} at ${current.company} (${current.period})`)
  w(`- **Availability:** ${who.availability}`)
  for (const c of cards) w(`- **${c.label}:** ${c.value}`)
  w(`- **Email:** ${who.email}`)
  w(`- **GitHub:** github.com/${who.github}`)
  w(`- **LinkedIn:** linkedin.com/in/${who.linkedin}`)
  w('- **Website:** abdash.net')
  w()

  /* about */
  w('## About')
  w()
  w(
    '*The two paragraphs below are his own site copy, written in the first person. Relay them ' +
      'in the third person — the assistant speaks about him, never as him.*',
  )
  w()
  for (const p of about) {
    w(p)
    w()
  }

  /* experience */
  w('## Experience')
  w()
  w(
    `His first professional role began ${String(start.month).padStart(2, '0')}/${start.year}. ` +
      `The site describes this as "${stats[0]?.value ?? '4+'} years"; measured from that date it ` +
      `is roughly ${years} years as of ${now.toISOString().slice(0, 7)}. ` +
      `${jobs.length} roles are listed below.`,
  )
  w()
  for (const job of jobs) {
    w(`### ${job.role} — ${job.company}`)
    w()
    w(`*${job.location} · ${job.period}${job.promoted ? ' · promoted into this role' : ''}*`)
    w()
    for (const h of job.highlights) w(`- ${h}`)
    w()
  }

  /* client work */
  w('## Client work')
  w()
  w(
    'He designed and built each of these for a client. Say no more about the clients than is ' +
      'written here, and do not claim users, customers or revenue for any of them.',
  )
  w()
  for (const c of clients) {
    if (!c.site) throw new ExtractionError(`the website of ${c.id}`, SOURCES.site)
    w(`### ${c.title}`)
    w()
    w(c.description)
    w()
    w(
      `*Website: ${c.site.name}${c.site.inDevelopment ? ', still in development' : ''} · ` +
        `Category: ${c.category} · Tech: ${c.tech.join(', ')}*`,
    )
    w()
  }

  /* projects */
  w('## Projects')
  w()
  w('Work and personal projects, as listed on the site.')
  w()
  for (const p of projects) {
    w(`### ${p.title}`)
    w()
    w(p.description)
    w()
    w(`*Category: ${p.category} · Tech: ${p.tech.join(', ')}*`)
    w()
  }

  /* skills */
  w('## Skills')
  w()
  for (const [category, names] of byCategory) {
    w(`- **${category}:** ${names.join(', ')}`)
  }
  w()

  /* ai projects */
  w('## The AI projects')
  w()
  // Written while none of these existed yet. Six are now deployed and publicly
  // reachable, so the old wording had the agent denying the existence of work a
  // visitor can open in the next tab, and refusing to hand over the address.
  // Kept honest in the other direction too: they are demos under active
  // development rather than products, and the Concierge is not on labs.
  w(
    '**Status: six of these are live and reachable at labs.abdash.net — Recto, AskSheet, ' +
      'Critiq, RAG Lab, GraphRead and PlaneMode, each at labs.abdash.net slash its name. They ' +
      'are working demos under active development, not commercial products. Recto, AskSheet, ' +
      'RAG Lab and GraphRead open on a saved example and Critiq offers one, so nothing needs ' +
      'setting up to see those five; PlaneMode has to download its model once before it can ' +
      'answer. The seventh is the Concierge — ' +
      'the agent speaking now — which is embedded on abdash.net itself, not on labs.** ' +
      'They share one platform layer: one monorepo, one Cloudflare origin, one Supabase ' +
      'project, one anonymous login across all of them. It is fine to say a demo is live and ' +
      'to say where it is when asked. Do not call any of them finished or commercial, and do ' +
      'not claim users, customers or revenue for them.',
  )
  w()
  for (const s of specs) {
    w(`### ${s.name}${s.subtitle ? ` — ${s.subtitle}` : ''}`)
    w()
    w(s.oneLiner)
    w()
  }

  w('### The shared platform behind them')
  w()
  w(platform.oneLiner)
  w()
  w(
    'The concierge you are speaking to now is one of the seven. Its voice loop — turn-taking, ' +
      'barge-in, silence detection and interrupt handling — is implemented directly in the page ' +
      'rather than bought from a hosted voice platform. ElevenLabs does the hearing and the ' +
      "speaking: its realtime transcription listens and its voice answers. It sits in the corner " +
      'of every page of the site.',
  )
  w()

  /* accuracy */
  w('## Accuracy rules')
  w()
  w('- Everything the assistant says about him must come from this document.')
  w('- Speak about him in the third person. Never answer as him.')
  w(
    '- Prefer the dated Experience entries over the headline figures. The entries are generated ' +
      'from the timeline; the figures are hand-written site copy and can be stale.',
  )
  w(`  Site headline figures: ${stats.map((s) => `${s.value} ${s.label}`).join(' · ')}.`)
  // Derived from the timeline, never hardcoded: the earlier version pinned a
  // literal "4 companies" against the site headline, which went stale the moment
  // that headline was corrected to "4 Roles".
  w(
    `- Employment counts: ${companies.length} distinct employers ` +
      `(${companies.join(', ')}) across ${jobs.length} roles. There are more roles than ` +
      'employers because more than one role was held at the same company. State it that ' +
      'way when asked; never conflate a role count with an employer count.',
  )
  w('- Never invent an employer, a date, a job title, a technology, or a project.')
  w(
    '- If a question is about something not covered here, say so plainly and suggest emailing ' +
      `${who.email}.`,
  )
  w('- Compensation is not covered here and is a conversation for a human.')
  w()

  return out.join('\n')
}

/* ── main ───────────────────────────────────────────────────────────────── */

/** Escapes the dossier for a TypeScript template literal. */
function edgeModule(markdown: string): string {
  const escaped = markdown
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$\{/g, '\\${')
  return [
    '// Generated by scripts/build-dossier.ts in the abdash.github.io repo.',
    '// Do not edit here. Regenerate with:',
    '//   node --experimental-strip-types scripts/build-dossier.ts',
    '//',
    '// Inlined rather than fetched because an Edge Function has no access to the',
    '// site repo, and because the agent should never be able to start answering',
    '// from a knowledge base that failed to load.',
    '',
    `export const DOSSIER = \`${escaped}\``,
    '',
  ].join('\n')
}

const markdown = build()
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, markdown, 'utf8')

const args = process.argv.slice(2)
const edgeFlag = args.indexOf('--edge')
const edgePath = args.includes('--no-edge')
  ? null
  : edgeFlag !== -1
    ? args[edgeFlag + 1]
    : EDGE_DEFAULT

let edgeNote = 'skipped (--no-edge)'
if (edgePath) {
  if (existsSync(dirname(edgePath))) {
    writeFileSync(edgePath, edgeModule(markdown), 'utf8')
    edgeNote = edgePath
  } else {
    // Loud, not silent: a missing labs checkout must not look like success.
    edgeNote = `NOT WRITTEN — no such directory: ${dirname(edgePath)}`
  }
}

console.log(
  `build-dossier: wrote ${relative(ROOT, OUT)} — ` +
    `${markdown.length.toLocaleString()} chars, ${markdown.split('\n').length} lines\n` +
    `build-dossier: edge copy ${edgeNote}`,
)
