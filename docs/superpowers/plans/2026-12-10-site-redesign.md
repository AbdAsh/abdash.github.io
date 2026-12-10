# Site Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Replace the five-tab dashboard with the approved one-page design ("The Mirrored Explainer") at `/` and `/ar/`, fed by one content module that the dossier generator also reads.

**Architecture:** A static Astro page rendered once per language from `src/data/site.ts` and two string tables. Nineteen explainer figures are data modules drawn by a small client engine; their frames are rendered at build time so nothing shifts. The React voice agent is kept and re-skinned. Vue and Svelte are removed.

**Tech Stack:** Astro 5 (static, `i18n`), React 19 (agent only), vanilla CSS and one client module, Fontsource (IBM Plex), `lucide-static`, vitest, `playwright-core` for browser checks.

**Spec:** `docs/superpowers/specs/2026-12-10-site-redesign-design.md`

---

## Global Constraints

- **The prototype is the visual reference.** Its sources are in the session scratchpad under `protos/d11/` (`shell.html`, `kit/`, `figs/`) and the built page is in the gallery artifact. Tasks 3 to 6 bring every source into the repo, after which nothing depends on the scratchpad.
- **Port tasks name a source and a transformation.** They do not repeat code that already exists and was approved. New logic is shown in full.
- `src/components/concierge/voice.ts`, `ask.ts` and their two test files are not edited.
- `src/data/site.ts` uses only erasable TypeScript and imports nothing. `scripts/build-dossier.ts` imports it with the `.ts` extension.
- All page CSS is global. No component-scoped `<style>`: the language switch replaces inner HTML.
- No em dashes in page copy. No `#000` or `#fff`. No side-stripe borders.
- New TypeScript follows the style of `scripts/build-dossier.ts`: single quotes, no semicolons, two spaces.
- The deploy workflow is not changed. Nothing is merged or pushed.
- **Commits:** only when the owner asks. Each task ends at a state where `npm test` and `npm run build` pass, and names the commit it would be.

## File Structure

```
astro.config.mjs               i18n config; React only
package.json                   deps and scripts
vitest.config.ts               include src/**/*.test.ts
scripts/build-dossier.ts       imports src/data/site.ts
scripts/check-figures.mjs      geometry audit of every figure in the built page
scripts/check-site.mjs         behaviour checks of the built page
src/data/site.ts               every fact, in English
src/data/site.test.ts
src/i18n/index.ts              Lang, tables, t(), plain(), dir()
src/i18n/en.ts                 English microcopy and the assembly from site.ts
src/i18n/ar.ts                 Arabic table
src/i18n/i18n.test.ts
src/lib/icons.ts               Lucide lookup at build time, brand marks, which icon stands for what
src/lib/chapters.ts            the eight chapters, in order
src/lib/legacy.ts              old ?tab= values to chapter anchors
src/lib/legacy.test.ts
src/figures/types.ts           Figure, FigNode, FigEdge, FigStep
src/figures/fmt.ts             text markers to HTML; step lists; the figure frame
src/figures/engine.js          the client engine (engine.d.ts types it for the page script)
src/figures/index.ts           registry, by id
src/figures/order.ts           page order and figure numbers (build only)
src/figures/data/<id>.ts       19 figures
src/figures/figures.test.ts
src/components/Icon.astro  T.astro  Figure.astro  Steps.astro  Kicker.astro  Logo.astro
src/assets/logo-336.webp       the logo as the page shows it
src/components/Header.astro  Footer.astro  SitePage.astro
src/components/sections/{Intro,How,Experience,Labs,Projects,Interview,Skills,Contact}.astro
src/components/concierge/      Concierge.tsx, TextFallback.tsx, concierge.css re-skinned; parts.tsx shared pieces
src/layouts/MainLayout.astro   head for one language
src/pages/index.astro  src/pages/ar/index.astro  src/pages/sitemap.xml.ts
src/scripts/site.ts            the client runtime
src/styles/{index,tokens,fonts,base,chrome,sections,motion,figures}.css
```

Deleted: `src/components/{About,Contact,Hero,Navbar,Loader}.astro`, `src/components/islands/`, `src/styles/{global,experience}.css`, `svelte.config.js`.

---

### Task 1: Dependencies and configuration

**Files:** Modify `package.json`, `package-lock.json`, `astro.config.mjs`, `vitest.config.ts`.

- [x] **Step 1: Install**

```bash
npm install @fontsource/ibm-plex-sans @fontsource/ibm-plex-serif @fontsource/ibm-plex-mono @fontsource/ibm-plex-sans-arabic lucide-static
npm install -D playwright-core
```

- [x] **Step 2: Add the two locales to `astro.config.mjs`** (Vue and Svelte stay until Task 9)

```js
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'ar'],
    routing: { prefixDefaultLocale: false },
  },
```

- [x] **Step 3: Widen the vitest glob** in `vitest.config.ts` to `include: ['src/**/*.test.ts']` and rewrite its comment: the suites are pure TypeScript and need no DOM.

- [x] **Step 4: Verify.** `npm test` reports 38 passed. `npm run build` completes.

Commit it would be: `chore(site): add fonts, icons and the Arabic locale for the redesign`

---

### Task 2: The content module

**Files:** Create `src/data/site.ts`, `src/data/site.test.ts`.

- [x] **Step 1: Write the failing test** `src/data/site.test.ts`

```ts
import { describe, it, expect } from 'vitest'
import { identity, about, highlights, stats, jobs, projects, skills, labs, suggestions } from './site'

describe('site data', () => {
  it('keeps the headline figures equal to what the lists say', () => {
    const by = Object.fromEntries(stats.map((s) => [s.id, s.value]))
    expect(by.roles).toBe(String(jobs.length))
    expect(by.employers).toBe(String(new Set(jobs.map((j) => j.company)).size))
    expect(by.languages).toBe(String(identity.languages.length))
    expect(by.labs).toBe(String(labs.length))
  })

  it('puts the years figure first, because the dossier quotes the first one', () => {
    expect(stats[0].id).toBe('years')
  })

  it('dates every job as MM/YYYY and has exactly one current job', () => {
    for (const j of jobs) expect(j.period).toMatch(/^\d{2}\/\d{4} – (\d{2}\/\d{4}|Present)$/)
    expect(jobs.filter((j) => /Present/.test(j.period))).toHaveLength(1)
  })

  it('gives every entry a unique id', () => {
    const ids = [...jobs, ...projects, ...labs].map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('has no em dash and no ampersand shorthand in page copy', () => {
    const copy = JSON.stringify({ about, highlights, jobs, projects, labs, suggestions })
    expect(copy).not.toContain('—')
    expect(copy).not.toMatch(/ & /)
  })

  it('lists six labs on labs.abdash.net and 24 skills in six groups', () => {
    expect(labs).toHaveLength(6)
    for (const l of labs) expect(l.url).toBe(`https://labs.abdash.net/${l.id}/`)
    expect(skills).toHaveLength(24)
    expect(new Set(skills.map((s) => s.category)).size).toBe(6)
  })
})
```

- [x] **Step 2: Run it.** `npx vitest run src/data/site.test.ts` fails: cannot find `./site`.

- [x] **Step 3: Write `src/data/site.ts`.** Shapes:

```ts
export interface Job {
  id: string            // also the figure id and the anchor: #x-<id>
  role: string
  company: string
  short?: string        // name used in the year index when the company name is long
  place: 'istanbul' | 'athens' | 'lusail'
  location: string
  period: string        // 'MM/YYYY – MM/YYYY' or 'MM/YYYY – Present'
  promoted?: boolean
  highlights: string[]
  tags: string[]
}
export interface Project {
  id: string            // figure id; anchor #p-<id>
  title: string
  description: string
  tech: string[]
  category: 'AI' | 'Frontend' | 'Fullstack'
  feature?: boolean     // drawn wide, beside its figure
}
export interface Skill { name: string; category: string }
export interface Lab {
  id: string            // figure id; anchor #l-<id>; path on labs.abdash.net
  name: string
  url: string
  line: string
  tags: string[]
  rgb: [number, number, number]
}
```

Exports: `identity` (`name`, `title`, `email`, `github`, `linkedin`, `website`, `availability`, `languages`), `arabic` (`{ reviewed: false }`), `about` (two paragraphs), `highlights` (four `{ label, value }`), `stats` (five `{ id, value, label }`, ids `years roles employers languages labs`), `jobs` (newest first), `projects`, `skills`, `labs`, `suggestions` (three).

Sources, copied exactly and then changed only as listed:

| Export | From | Changes |
|---|---|---|
| `jobs` | `ExperienceTimeline.tsx:71-126` | add `id` (`apex cyb-senior cyb-fe megaventory optimum`), `place`, `tags` from the prototype's tag lists, `short: 'OptimumTek'` on the first role |
| `projects` | `ProjectsShowcase.svelte:15-58` | add `id`; order `bizplan coursefox library generator evoting restaurant`; first two `feature: true`; `CourseFox — AI…` becomes `CourseFox: AI…`; `Lerna & Nx` becomes `Lerna and Nx`; drop `icon` |
| `skills` | `SkillsGrid.vue:63-88` | `name` and `category` only |
| `labs` | `index.astro:351-457` | em dashes replaced as in the prototype |
| `about`, `highlights`, identity | `index.astro:25-28, 80-83, 200-250` | em dash in the first paragraph becomes a comma |
| `stats` | the prototype's hero | |
| `suggestions` | the prototype's prepared questions | |

- [x] **Step 4: Run the test.** All pass (8 as built: two were added, for job order and the featured lab).

Commit it would be: `feat(site): one content module for the page and the dossier`

---

### Task 3: The dossier reads the content module

**Files:** Modify `scripts/build-dossier.ts`, `src/components/concierge/dossier.test.ts`, `docs/superpowers/specs/2026-08-01-concierge-design.md` (one-liner). Regenerate `src/data/dossier.md`.

- [x] **Step 1: Keep the old output for comparison.** `cp src/data/dossier.md <scratch>/dossier.before.md`

- [x] **Step 2: Update the tests first** in `dossier.test.ts`:
  - "records how it was generated": expect `src/data/site.ts` in place of the timeline path.
  - "carries every employer and role": import `jobs` from `../../data/site` and assert each `role` and `company` is in the dossier; keep the `>= 4` guard.
  - add:

```ts
  it('contains no template remnants', () => {
    // The committed dossier has never contained these characters. An unevaluated
    // expression such as {site.name} or ${email} always does.
    expect(dossier).not.toMatch(/[{}$]/)
  })
```

- [x] **Step 3: Run.** `npx vitest run src/components/concierge/dossier.test.ts` fails on the source-path assertion.

- [x] **Step 4: Change the generator.**
  - `import { identity, about, highlights, stats, jobs, projects, skills } from '../src/data/site.ts'`
  - Delete `panel`, `matchBracket`, `arrayLiteral`, `identity()`, `aboutParagraphs`, `highlights()`, `headlineStats`, the local `Job`/`Project`/`Skill` interfaces, the `ENTITIES`/`text` helpers and the `node:vm` import.
  - `SOURCES` becomes `{ site: 'src/data/site.ts', specs: 'docs/superpowers/specs' }`; the header lists `SOURCES.site` then the eight specs.
  - In `build()`: `who = identity`, the four cards come from `highlights`, stats from `stats` (the years figure is `stats[0]`), and `careerStart` errors name `SOURCES.site`.
  - Heading `## The AI tab projects` becomes `## The AI projects`; the comment above `AI_PROJECTS` says "the seven AI projects".
  - Rewrite the file's top comment: extraction no longer exists; what fails loudly now is a missing spec heading or one-liner, an undated job, or no current job.

- [x] **Step 5: Edit the concierge spec's one-liner:** "on the AI tab" becomes "on abdash.net".

- [x] **Step 6: Regenerate and compare.**

```bash
npm run dossier -- --no-edge
diff <scratch>/dossier.before.md src/data/dossier.md
```

Expected differences, and no others: the generated date and the "as of" month; the source list; the About paragraph's comma; the project order and the two project strings; the headline figures line; the "AI projects" heading; the concierge one-liner.

- [x] **Step 7: Run all tests.** 47 passed (38, plus 8 from Task 2, plus 1 new).

Commit it would be: `refactor(dossier): generate from the content module instead of page markup`

---

### Task 4: String tables

**Files:** Create `src/i18n/index.ts`, `src/i18n/en.ts`, `src/i18n/ar.ts`, `src/i18n/i18n.test.ts`.

- [x] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest'
import { tables, t, plain, dir } from './index'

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

  it('wraps Latin islands in Arabic text', () => {
    expect(t('ar', 'hero.role')).toContain('<bdi dir="ltr">Fullstack</bdi>')
  })

  it('throws on a key that does not exist', () => {
    expect(() => t('en', 'no.such.key')).toThrow(/no\.such\.key/)
  })

  it('strips markup for attribute values', () => {
    expect(plain('ar', 'hero.role')).not.toMatch(/[<>]/)
  })

  it('knows which way each language reads', () => {
    expect(dir('en')).toBe('ltr')
    expect(dir('ar')).toBe('rtl')
  })

  it('has no em dash in either language', () => {
    expect(JSON.stringify(tables)).not.toContain('—')
  })
})
```

- [x] **Step 2: Run it.** Fails: cannot find `./index`.

- [x] **Step 3: Write `index.ts`**

```ts
import { en } from './en'
import { ar } from './ar'

export type Lang = 'en' | 'ar'
export const LANGS: readonly Lang[] = ['en', 'ar']
export const NAMES: Record<Lang, string> = { en: 'English', ar: 'العربية' }
export const dir = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr')
export const other = (lang: Lang): Lang => (lang === 'ar' ? 'en' : 'ar')

/** `[[Latin]]` marks a left-to-right island inside right-to-left text. */
const islands = (s: string) => s.replace(/\[\[(.+?)\]\]/g, '<bdi dir="ltr">$1</bdi>')
const ready = (table: Record<string, string>) =>
  Object.fromEntries(Object.entries(table).map(([k, v]) => [k, islands(v)]))

/** Every string on the page, as HTML, per language. */
export const tables: Record<Lang, Record<string, string>> = { en: ready(en), ar: ready(ar) }

export function t(lang: Lang, key: string): string {
  const value = tables[lang][key]
  if (value === undefined) throw new Error(`i18n: no "${key}" in the ${lang} table`)
  return value
}

/** The same string with its markup removed, for attributes and the title. */
export function plain(lang: Lang, key: string): string {
  return t(lang, key).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')
}
```

- [x] **Step 4: Write `en.ts`.** Microcopy comes from the prototype (`shell.html`): every `data-i18n` element's inner HTML, every `data-i18n-a` attribute value, and the `T.en` object. Facts are assembled from `site.ts`, escaped with `&`, `<`, `>` to entities. Keys:

| Prototype key | New key | English from |
|---|---|---|
| `hero.name`, `hero.role`, `hero.avail` | same | `identity` |
| `hero.loc`, `loc.ist`, `loc.ath` | `place.lusail`, `place.istanbul`, `place.athens` | `jobs[].location` |
| `about.p1`, `about.p2` | same | `about` |
| `num.1` … `num.5` | `num.<stat id>` | `stats[].label` |
| `x1.t` … `x5.t` | `job.<id>.role` | `jobs[].role` |
| `x3.more`, `x4.more` | `job.cyb-fe.more`, `job.cyb-senior.more` | microcopy |
| `x4.note`, `x5.now` | `job.promoted`, `job.current` | microcopy |
| `l1.s` … `l6.s` | `lab.<id>.line` | `labs[].line` |
| `pj1.n`, `pj1.d` … | `project.<id>.title`, `project.<id>.description` | `projects` |
| `cat.ai`, `cat.fe`, `cat.fs` | `cat.AI`, `cat.Frontend`, `cat.Fullstack` | microcopy |
| `sg.fe` … `sg.mobile` | `skill.<category>` | microcopy (`AI/ML` shows as `AI / ML`) |
| `iv.q1` … `iv.a3`, `iv.fallback`, `iv.tag`, `iv.note`, `iv.replay`, `iv.play`, `iv.prepared`, `iv.type`, `iv.ph`, `iv.send`, `iv.you`, `iv.agent`, `iv.log`, `st.*` | dropped | the mock is replaced by the real agent |
| everything else | unchanged | microcopy |

New keys: `description` (the page description), `iv.english` (shown only in Arabic; English value is the same sentence), `mail.aria`.

- [x] **Step 5: Write `ar.ts`** from the prototype's `T.ar`, with the same renames, keeping `[[ ]]` markers. Write `description` and `iv.english` (`المساعد يتحدث الإنجليزية حاليًا.`) fresh.

- [x] **Step 6: Run the test.** 7 passed.

Commit it would be: `feat(i18n): English and Arabic string tables with a parity test`

---

### Task 5: Figures as data

**Files:** Create `src/figures/types.ts`, `fmt.ts`, `index.ts`, `data/*.ts` (19), `figures.test.ts`; `src/lib/icons.ts`.

- [x] **Step 1: Convert the data.** For each `protos/d11/figs/<id>.js`, evaluate it and write `src/figures/data/<id>.ts` as

```ts
import type { Figure } from '../types'

/* <the file's leading comment, unchanged> */
const figure: Figure = { …the same object, one node, group, edge and step per line… }

export default figure
```

- [x] **Step 2: Write `types.ts`.** `Text = string | { en: string; ar: string }`; `Cell = [number, number, number, number]`; `FigNode`, `FigGroup`, `FigEdge`, `FigStep`, `Figure`. The `kind`, `tone`, `r`, `ends`, `lp` unions are exactly the values the 19 files use, collected by script, not guessed.

- [x] **Step 3: Write `fmt.ts`**, a typed port of `kit/xf-fmt.js` with the same exports (`pick`, `esc`, `fmt`, `plain`, `tonesOf`, `UI`, `stepsHtml`, `stepHtml`) plus two new ones:

```ts
export const KIND_ICON: Record<string, string> = {
  doc: 'file-text', db: 'database', win: 'app-window', phone: 'smartphone',
  stack: 'layers', gate: 'shield-check', check: 'check',
}
/** Icons the engine itself draws, whatever the figures use. */
export const ENGINE_ICONS = ['chevron-left', 'chevron-right', 'rotate-ccw', 'check']

/**
 * A figure's frame: the stage at its final size, the caption and the stepper.
 * The server renders it so the page has its final height before any script runs;
 * the engine renders the same markup and then fills the stage.
 */
export function frameHtml(
  fig: Figure,
  o: { lang: Lang; no: number; step: number; glyph: (name: string) => string },
): string
```

`frameHtml` returns exactly what the prototype's `build()` and `texts()` produce for the frame: `div.xf-frame` holding `div.xf-stage[role=img][aria-label][style="--cols;--rows;--ncols;--nrows"]` and `div.xf-bar` (caption `p.xf-cap` with `span.xf-num` and `span.xf-capt`; `div.xf-ctl[role=group][aria-label]` with previous, dots, count, next, replay), then `p.xf-live[aria-live=polite]`.

- [x] **Step 4: Write `index.ts`**

```ts
import { jobs, labs, projects } from '../data/site'
// one import per figure …
export const figures: Record<string, Figure> = { how, optimum, … }

/** Figure ids in the order they appear on the page. "Fig. N" is a position in this list. */
export const order: string[] = [
  'how',
  ...[...jobs].reverse().map((j) => j.id),
  ...labs.map((l) => l.id),
  ...projects.map((p) => p.id),
  'concierge',
]
export const figureNo = (id: string) => order.indexOf(id) + 1
```

- [x] **Step 5: Write `src/lib/icons.ts`** (build time only): `icon(name)` returns the inner markup of a Lucide icon read from `lucide-static/icons/<file>.svg`, through the alias map from the prototype's `tools/icons-d11.mjs`; `github` and `linkedin` return the two path marks taken from the current `index.astro`; an unknown name throws. `figureIcons()` returns `{ name: markup }` for every icon the figures and the engine use.

- [x] **Step 6: Write `figures.test.ts`**

```ts
import { describe, it, expect } from 'vitest'
import { figures, order } from './index'
import { fmt, stepsHtml, frameHtml, KIND_ICON } from './fmt'
import { icon } from '../lib/icons'

const text = (v: unknown) => typeof v === 'string' || (!!v && typeof (v as any).en === 'string' && typeof (v as any).ar === 'string')

describe('figures', () => {
  it('has the 19 figures the page mounts, and no others', () => {
    expect(Object.keys(figures).sort()).toEqual([...order].sort())
    expect(order).toHaveLength(19)
  })

  for (const [id, fig] of Object.entries(figures)) {
    describe(id, () => {
      const ids = new Set([...fig.nodes, ...(fig.groups ?? [])].map((n) => n.id))
      const wires = new Set((fig.edges ?? []).map((e) => e.id).filter(Boolean))

      it('has two to five steps, each in both languages', () => {
        expect(fig.steps.length).toBeGreaterThanOrEqual(2)
        expect(fig.steps.length).toBeLessThanOrEqual(5)
        for (const s of fig.steps) { expect(text(s.title)).toBe(true); expect(text(s.body)).toBe(true) }
      })

      it('wires only things that exist', () => {
        for (const e of fig.edges ?? []) {
          for (const end of [e.from, e.to]) {
            if (end.startsWith('~')) expect(wires.has(end.slice(1)), `${end}`).toBe(true)
            else expect(ids.has(end), `${end}`).toBe(true)
          }
        }
      })

      it('shows nothing before step 1 or after the last step', () => {
        for (const x of [...fig.nodes, ...(fig.groups ?? []), ...(fig.edges ?? [])]) {
          if (x.s != null) expect(x.s).toBeLessThanOrEqual(fig.steps.length)
          if (x.u != null) expect(x.u).toBeLessThanOrEqual(fig.steps.length)
        }
      })

      it('names only terms that are drawn', () => {
        const all = JSON.stringify(fig.steps)
        for (const m of all.matchAll(/\{\{([A-Za-z0-9_-]+)\|/g)) expect(ids.has(m[1]), m[1]).toBe(true)
      })

      it('uses icons that exist', () => {
        for (const n of fig.nodes) {
          const name = n.icon === false ? '' : n.icon || KIND_ICON[n.kind ?? 'box'] || ''
          if (name) expect(() => icon(name)).not.toThrow()
        }
      })

      it('fits its grid in both layouts', () => {
        for (const n of [...fig.nodes, ...(fig.groups ?? [])]) {
          expect(n.at[0] + n.at[2] - 1).toBeLessThanOrEqual(fig.grid.cols)
          expect(n.at[1] + n.at[3] - 1).toBeLessThanOrEqual(fig.grid.rows)
          if (n.n && fig.narrow) {
            expect(n.n[0] + n.n[2] - 1).toBeLessThanOrEqual(fig.narrow.cols)
            expect(n.n[1] + n.n[3] - 1).toBeLessThanOrEqual(fig.narrow.rows)
          }
        }
      })
    })
  }
})

describe('formatter', () => {
  it('escapes, then applies the two markers', () => {
    expect(fmt('a < b [[n8n]] {{x|term}}', 'en', { x: 'ink' })).toBe('a &lt; b <bdi dir="ltr">n8n</bdi> <b class="xf-k t-ink">term</b>')
  })
  it('numbers the steps of a list', () => {
    const html = stepsHtml(figures.apex, 'ar')
    expect(html.match(/<li data-s=/g)).toHaveLength(figures.apex.steps.length)
  })
  it('gives the frame its grid size and its number', () => {
    const html = frameHtml(figures.apex, { lang: 'en', no: 6, step: 4, glyph: () => '' })
    expect(html).toContain('--rows:11')
    expect(html).toContain('Fig. <bdi dir="ltr">6</bdi>')
  })
})
```

- [x] **Step 7: Run.** `npx vitest run src/figures` passes. (As built the suite has 165 tests: it gained checks for unique ids, em dashes, page order and the icon maps.)

Commit it would be: `feat(figures): 19 explainer figures as typed data, with integrity tests`

---

### Task 6: Styles and fonts

**Files:** Create `src/styles/{index,tokens,fonts,base,chrome,sections,motion,figures}.css`.

- [x] **Step 1: `tokens.css`** is `kit/tokens.css` plus the `:root` block and the two `[lang]` blocks at the top of the shell's stylesheet (`--fs-*`, `--bar`, `--pad`, `--gap`, `--lh-h`, `--trk`, `--case`, `--f-meta`).

- [x] **Step 2: `figures.css`** is `kit/xf.css`, plus one rule: `html:not(.js) figure.xf { display: none; }`.

- [x] **Step 3: Merge the shell's two CSS passes.** A one-off script parses the shell's stylesheet with `postcss`, and for every declaration checks whether a later rule with the same selector in the same at-rule context sets the same property; if so the earlier declaration is deleted. Empty rules are removed. This cannot change rendering: the later rule matches the same elements with the same specificity. The remaining "v2" rules are then moved beside the block they restyle, and the result is split by the comment headings into `base.css` (base, type, buttons, logo tile), `chrome.css` (bar, footer), `sections.css` (sections through contact, and the two-sided block, which stays last) and `motion.css`.

- [x] **Step 4: Rename and drop.** `.mock*`, `.chat`, `.msg*`, `.chip*`, `.wave`, `.when-*` rules move to `src/components/concierge/concierge.css` in Task 8 and leave `sections.css`. Add `.mail__a a { color: inherit; text-decoration: none; }`.

- [x] **Step 5: `fonts.css`** imports one stylesheet per weight in use (Sans and Serif 400, 500, 600; Mono 400, 500; Sans Arabic 400, 500, 600):

```css
@import '@fontsource/ibm-plex-sans/400.css';
```

  The per-weight files declare every script with its `unicode-range`, so a visitor downloads only the subsets their page uses. The per-subset files (`latin-400.css`) were the first choice and were dropped: they carry no `unicode-range`, so two of them for one family would both be fetched.

- [x] **Step 6: `index.css`** imports, in order: `fonts`, `tokens`, `figures`, `base`, `chrome`, `sections`, `motion`. Figures come before the page's own styles, as in the prototype: a chapter adjusts the figure it holds and must win.

- [x] **Step 7: Format** the seven files once with `npx prettier --write`.

Verified in Task 8 by comparing against the prototype.

Commit it would be: `feat(styles): the new design system, merged into one layer`

---

### Task 7: The page

**Files:** Rewrite `src/layouts/MainLayout.astro`, `src/pages/index.astro`. Create `src/pages/ar/index.astro`, `src/pages/sitemap.xml.ts`, `src/lib/legacy.ts`, `src/lib/legacy.test.ts`, the components and the eight sections. Replace `src/components/Footer.astro`.

- [x] **Step 1: Legacy links, test first**

```ts
import { describe, it, expect } from 'vitest'
import { TAB_TO_HASH } from './legacy'

describe('old ?tab= links', () => {
  it('sends each of the five old tabs to a chapter', () => {
    expect(TAB_TO_HASH).toEqual({ about: '', experience: '#experience', projects: '#projects', skills: '#skills', ai: '#labs' })
  })
})
```

```ts
/** The dashboard's tabs were public addresses. labs.abdash.net still links to ?tab=ai. */
export const TAB_TO_HASH: Record<string, string> = {
  about: '',
  experience: '#experience',
  projects: '#projects',
  skills: '#skills',
  ai: '#labs',
}
```

- [x] **Step 2: Leaf components**

`T.astro` renders one translated element:

```astro
---
import { t, type Lang } from '../i18n'
interface Props { k: string; as?: string; [attr: string]: unknown }
const { k, as: Tag = 'span', ...rest } = Astro.props
const lang = (Astro.currentLocale ?? 'en') as Lang
---
<Tag {...rest} data-i18n={k} set:html={t(lang, k)} />
```

`Icon.astro` renders `<svg class="ic …" viewBox="0 0 24 24" aria-hidden="true">` with `icon(name)` inside.

`Figure.astro` (`id`, `size?`, `mode?`, `fixed?`, `class?`) renders `<figure class="xf xf--<size>" data-fig data-size data-mode data-fixed>` with `frameHtml(figures[id], { lang, no: figureNo(id), step, glyph })` inside; `step` is the fixed step, 1 for the pinned figure, otherwise the last.

`Steps.astro` (`id`, `small?`) renders `<ol class="xf-steps" data-xf-steps={id}>` with `stepsHtml`.

- [x] **Step 3: `MainLayout.astro`** takes `lang`. Head, in order: the boot script, charset, viewport, title, description, author, canonical, three `hreflang` alternates, Open Graph (`og:locale` `en_US` or `ar_AR`, `og:image` `/logo.png`), `twitter:card` `summary`, `theme-color` for each theme, favicon, the stylesheet import, JSON-LD from `site.ts`. The boot script:

```html
<script is:inline>
  (function () {
    var d = document.documentElement, s = null
    try { s = window.localStorage } catch (e) {}
    d.setAttribute('data-theme', s && s.getItem('abdash:theme') === 'dark' ? 'dark' : 'light')
    var m = s && s.getItem('abdash:motion')
    if (m === 'reduced' || (m !== 'full' && window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) d.setAttribute('data-motion', 'reduced')
    d.classList.add('js')
  })()
</script>
```

- [x] **Step 4: Port the markup.** `shell.html` lines 549 to 999, split by its `<!-- NN -->` comments into `Header.astro`, the eight sections and `Footer.astro`. Rules:
  - `<svg class="ic X"><use href="#i-NAME"/></svg>` becomes `<Icon name="NAME" class="X" />`.
  - An element with `data-i18n="k"` becomes `<T as="tag" k="k" … />` with the key renamed per Task 4.
  - `data-i18n-a="attr:k"` stays, and the attribute value is `plain(lang, k)`.
  - `data-echo` elements render the other language: `set:html={t(other(lang), k)}`.
  - Experience, labs, projects and skills are loops over `site.ts`; nothing about a role, lab, project or skill is written in markup.
  - The language switch is two links (`/` and `/ar/`) styled as the prototype's buttons, with `aria-current` on the page's own; the compact switch and the hero's button are links to the other language.
  - The logo is `/logo.png`.
  - The email address is a `mailto:` link inside `.mail__a`.
  - The footer's draft line renders only while `arabic.reviewed` is `false`.
  - `Interview.astro` keeps the prototype's left column and puts `<Concierge client:visible />` in a `div.agent[lang=en][dir=ltr]` on the right, under `<T as="p" class="agent__note" k="iv.english" />`, which CSS shows only when the page is Arabic.

- [x] **Step 5: `SitePage.astro`** assembles header, `main`, footer and the live region, then embeds the data the client needs and the legacy script:

```astro
<script type="application/json" id="i18n" set:html={JSON.stringify(tables)} />
<script type="application/json" id="xf-icons" set:html={JSON.stringify(figureIcons())} />
<script is:inline define:vars={{ map: TAB_TO_HASH }}>
  (function () {
    var q = new URLSearchParams(location.search), tab = q.get('tab')
    if (tab === null) return
    var hash = Object.prototype.hasOwnProperty.call(map, tab) ? map[tab] : ''
    q.delete('tab')
    var rest = q.toString()
    try { history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + (hash || location.hash)) } catch (e) {}
    var el = hash && document.getElementById(hash.slice(1))
    if (el) el.scrollIntoView({ block: 'start', behavior: 'instant' })
  })()
</script>
<script>
  import '../scripts/site.ts'
</script>
```

- [x] **Step 6: Pages.** `index.astro` and `ar/index.astro` are each `<MainLayout lang="…"><SitePage /></MainLayout>`. `sitemap.xml.ts` returns the two URLs with `xhtml:link` alternates.

- [x] **Step 7: Build.** `npm run build` writes `dist/index.html`, `dist/ar/index.html`, `dist/sitemap.xml`. `grep -c 'data-i18n' dist/index.html` is above 100; `dist/ar/index.html` starts `<html lang="ar" dir="rtl"`.

Commit it would be: `feat(site): the one-page layout in English and Arabic`

---

### Task 8: The client runtime, then the comparison

**Files:** Create `src/figures/engine.js`, `src/scripts/site.ts`.

- [x] **Step 1: Port the engine.** `kit/xf.js` becomes an ES module exporting `startFigures(figs, icons)`. Changes, and no others:
  - `F` is `import * as F from './fmt'`; `XF.figs` and `XFI` are the two arguments; `KIND_ICON` is imported.
  - `build()` sets `I.root.innerHTML = F.frameHtml(…)`, then finds the stage, bar and controls in it and appends groups, nodes, wires and wire labels as before.
  - `window.XF = XF` is kept, for the checks in Task 11.
  - Format with `npx prettier --write`.

- [x] **Step 2: Port the page script** (`shell.html` lines 1002 to 1395) to `src/scripts/site.ts`. Changes:
  - Tables come from `#i18n`; nothing is harvested from the DOM.
  - `applyLang` also sets `document.title` from `title`, flips `aria-current` on the language links, and calls `history.replaceState` to `/` or `/ar/`, keeping the hash.
  - Language links call `preventDefault` and `switchLang`; without the script they navigate.
  - Theme and motion write `abdash:theme` and `abdash:motion` to `localStorage`.
  - The mock agent's code is dropped.
  - It ends with `startFigures(figures, icons)`.

- [x] **Step 3: Build and compare with the prototype.** A scratch script serves `dist/`, opens the prototype and the build side by side with motion reduced, scrolls each to the same anchors (`#top`, `#how`, each `#x-`, `#l-`, `#p-` entry, `#skills`, `#contact`, the footer) and reports the share of differing pixels per crop, at 1280 wide in English, in Arabic and in dark, and at 390 wide in English and Arabic. Expected: under 1% everywhere except `#interview`, the email row and the footer notes. Every crop above that is opened and explained or fixed.

- [x] **Step 4: Run** `npm test` and `npm run build`.

Commit it would be: `feat(site): figure engine and page runtime`

---

### Task 9: The voice agent in the new design

**Files:** Modify `src/components/concierge/Concierge.tsx`, `TextFallback.tsx`, `concierge.css`.

- [x] **Step 1: Re-skin, keeping state and effects.** One panel for all three screens:

```
div.cg
  div.cg-top       p.cg-title (mic icon, "Interview my AI")   p.cg-state[data-state] (wave, label)
  div.cg-alert[role=alert]            when there is an error
  div.cg-log[aria-live=polite]        bubbles: div.cg-msg.cg-msg-user | .cg-msg-assistant, each with span.cg-who
                                      idle: one intro paragraph and the start button
  div.cg-ask                          "Prepared questions": three button.cg-chip
  form.cg-ask                         "Or type a question": input.cg-input, button.btn "Send"
  div.cg-foot                         privacy note; on voice: timer, "Type instead", "End call"; on typed: "Switch to voice", "End"
```

  - Idle: the start button (`btn`, mic icon, "Start talking") shows when speech is supported. A chip starts voice with that question, or the typed screen when speech is not supported. Submitting the form from idle sets `pending` and opens the typed screen.
  - `End` and `End call` also clear `pending`.
  - Copy loses its em dashes. `SUGGESTIONS` is imported from `site.ts`.
  - `TextFallback` takes the same markup for its log and form; its "Ask" button becomes "Send".

- [x] **Step 2: Rewrite `concierge.css`** on the new tokens from the prototype's `.mock` rules, light and dark, with `:focus-visible` rings and the reduced-motion rule kept.

- [x] **Step 3: Check by hand with the network stubbed** (Task 11 automates it): typed question, streamed answer, a 429, and the three voice states driven by a fake `SpeechRecognition`.

- [x] **Step 4: Run** `npm test`: the 30 voice and transport tests still pass untouched.

Commit it would be: `feat(concierge): the agent's panel in the new design`

---

### Task 10: Remove the old site

**Files:** Delete the files listed under File Structure. Modify `astro.config.mjs`, `package.json`.

- [x] **Step 1:** `git rm` the five orphan components, `Loader.astro`, `src/components/islands/`, `src/styles/global.css`, `src/styles/experience.css`, `svelte.config.js`.
- [x] **Step 2:** `npm uninstall @astrojs/vue vue @astrojs/svelte svelte`; remove both integrations from `astro.config.mjs`.
- [x] **Step 3:** `grep -rn "vue\|svelte\|Loader\|starfield\|glass-" src astro.config.mjs` returns nothing but skill names in `site.ts`.
- [x] **Step 4:** `npm test` and `npm run build` pass. `ls dist/_astro` shows no Vue or Svelte chunk.

Commit it would be: `chore(site): remove the dashboard, the loader and two framework runtimes`

---

### Task 11: Browser checks

**Files:** Create `scripts/check-figures.mjs`, `scripts/check-site.mjs`, a shared `scripts/lib/serve.mjs`. Modify `package.json` scripts.

- [x] **Step 1: `serve.mjs`** serves `dist/` on a free local port and finds Chrome (`CHROME_PATH`, then the usual Linux, macOS and Windows locations).

- [x] **Step 2: `check-figures.mjs`** is the prototype's `tools/xf-audit.mjs` in page mode: for desktop and phone, in both languages, with motion reduced, it measures every figure in place and reports any arrow end off the middle of its box, wire through a box, overlapping boxes, clipped or shrunk label, label hiding its wire, box under 36px, or region cutting a box. Exit 1 on any finding.

- [x] **Step 3: `check-site.mjs`** asserts, and exits 1 on the first failure:
  - no console error and no failed request on `/` and `/ar/`, at 1280 and 390 wide;
  - no horizontal overflow; exactly one `h1`; `header`, `main`, `footer` present;
  - `/ar/` is served with `lang="ar" dir="rtl"`;
  - 23 figure instances, 19 distinct, all with wires drawn;
  - no figure frame changes height when the engine starts (the server-rendered frame is the final size);
  - the language switch flips `lang` and `dir`, changes the URL to `/ar/`, and the anchored element moves less than 2px;
  - theme and motion survive a reload;
  - `/?tab=ai` ends at `/#labs` with the Labs heading under the header; `/?tab=about` ends at `/`;
  - with JavaScript disabled, `h1`, all step lists and the email address are visible and no figure frame is;
  - a typed question to the agent, with `**/concierge-turn` fulfilled by a canned event stream, shows the streamed answer; a 429 shows the friendly message.

- [x] **Step 4:** `package.json` scripts: `"check:figures": "node scripts/check-figures.mjs"`, `"check:site": "node scripts/check-site.mjs"`, `"check": "npm run build && npm run check:figures && npm run check:site"`.

- [x] **Step 5: Run** `npm run check`. Both report no findings.

Commit it would be: `test(site): browser checks for figure geometry and page behaviour`

---

### Task 12: README and the last pass

**Files:** Rewrite `README.md`.

- [x] **Step 1: README**: what the site is; `npm run dev`, `build`, `test`, `check`; where content lives (`src/data/site.ts`, `src/i18n/`); how to add or change a figure and re-run the audit; the dossier chain (edit, `npm run dossier`, review the diff, redeploy `concierge-turn` from `abdash-labs`); the Arabic review flag.
- [x] **Step 2: Type check once:** `npx -y @astrojs/check` reports no errors in files this plan created.
- [x] **Step 3: Full run:** `npm test`, `npm run check`.
- [x] **Step 4: Look at it.** Screenshots of every chapter in English, Arabic, phone and dark, read by eye, including the agent's three screens.

Commit it would be: `docs: README for the redesigned site`

---

## What changed during the build

Recorded here so the plan matches what is in the repo.

- **Figures are drawn on demand.** Measured at load, drawing all 23 at once blocked the main thread for about 0.4s on a desktop and over 2s on a 4x-throttled phone. The engine now draws each figure when it comes within a screen of the viewport (`draw`, `XF.all` in `src/figures/engine.js`); the server-rendered frame holds its place until then. Blocking after first paint is now 23 to 150ms on the same throttled phone.
- **Figure order moved to `src/figures/order.ts`**, a build-only module, so the browser bundle no longer carries the content module.
- **Fonts are preloaded** per language (heading face and text face) in `MainLayout.astro`. The Arabic page's layout shift went from 0.12 to under 0.01.
- **The logo is served as a 336px lossless WebP** (`src/assets/logo-336.webp`, 28 KB instead of 73 KB), pixel-identical to a resize of the original. `public/logo.png` is unchanged.
- **`@types/node` added** as a dev dependency: the project's own scripts and tests could not be type-checked without it.
- **The geometry audit gained two views** for the pinned figure of chapter 02, which the motion-off views never see.
- **Small fixes found on the way:** wrapped button labels are centred for links as well as buttons; the category label on the two wide project cards matches the four small ones; three sub-labels were shortened and the pinned scene's check pills got 2px less padding so no label is set smaller than its neighbours; the agent keeps a half-spoken answer when switching to typing, and no longer adds an answer to a conversation that was ended while it streamed.
- **The agent's repo.** `abdash-labs` was not on the machine; it is cloned beside the site's main checkout, on a branch `site-redesign`. Committed there: the regenerated dossier (byte-equal to `src/data/dossier.md`), one sentence in the agent's prompt (it answers in English, as the Arabic page says), the labs' links to the portfolio (`/#labs` in place of `/?tab=ai`), and the docs that describe the agent. Nothing is deployed.
- **The labs' look.** The six labs wore a deliberate copy of the old dark site, and their own theme file says a mismatch with the portfolio is a bug. At the owner's request they are now on this design system: the same tokens under the same names, light by default with the dark switch in their banner, IBM Plex served from their own origin, and one accent per lab with a light and a dark value, each solved for the contrast of this site's teal. Their charts and the graph canvas follow the theme. Two defects found on the way were fixed in their own commits (a graph fitted to the wrong box under reduced motion; a bar across the notebook title on phones). Its lint, type check and 1,062 tests pass, and a contrast audit of 36 screens in both themes found nothing.
- **The owner set `arabic.reviewed` to `true`**, so the footer no longer carries the draft line.
- **Commits:** made on 2026-12-10 when the owner asked: on this branch, and five on `site-redesign` in `abdash-labs`. Nothing is pushed, merged or deployed.

## Definition of done

- `npm test` and `npm run check` pass.
- The comparison with the prototype shows no unexplained difference.
- The dossier differs from the committed one only as listed in Task 3.
- `git status` shows no file outside the lists above.
- The owner has the list of what is theirs: Arabic review, the `concierge-turn` redeploy, the live check of the agent.
