# Site Redesign — The Mirrored Explainer — Design

**Date:** 2026-12-10
**Replaces:** the five-tab dashboard in `src/pages/index.astro` (deployed at commit `a7f7163`)
**Approved prototype:** direction 11 in the design gallery, <https://claude.ai/artifact/KCqamKTzijRYVbewyR1ibi>
**One-liner:** One scrolling page in English and Arabic that mirrors on a single switch, with a
step-by-step explainer figure for every role, lab and project, built from one content file that
the page and the voice agent's dossier both read.

## Why

The owner's brief, in his words: the current design is "very childish, trying to be too
futuristic", "not showing professionalism, not user friendly". The replacement should be
animation-led storytelling that shows UX ability, "a lot more professional, smooth, mature",
white-themed with an optional dark theme, inclusive, easy to navigate, "everything in one page,
nothing too obscure for the user to reach". The logo stays as it is.

Ten directions were prototyped. The owner chose a mix of two (the Explainer and the Mirror) and
refined it over three review rounds. This spec is the build of that approved prototype into the
Astro site. Where this document and the prototype disagree about how something looks, the
prototype wins.

## Goals

1. The approved page, at `/` in English and `/ar/` in Arabic, visually the same as the prototype.
2. The language switch mirrors the page in place, keeps the reading position, and leaves a URL
   that reloads into the same language.
3. Every fact on the page comes from one data module, which the dossier generator also reads, so
   the page and the voice agent cannot drift apart.
4. The real voice agent sits in the Interview chapter, re-skinned to the new design, with its
   voice loop and transport untouched.
5. The page reads without JavaScript, honours reduced motion, and keeps every old `?tab=` link
   working.
6. The repo is left smaller and plainer than it was found.

## Non-goals

- An Arabic voice agent. Speech recognition, synthesis, the dossier and the server prompt are
  English. The agent's panel stays English on the Arabic page and says so.
- New content. No fact is added that the current site, the CV or the lab specs do not state.
- Changes to the labs, to the `concierge-turn` function, or to the deploy workflow.
- A CMS, content collections, or a client-side router.

## The page

Eight chapters on one page, each an anchor, numbered in the header and the footer.

| # | id | Chapter | Content |
|---|---|---|---|
| 01 | `#top` | Intro | Name, role, lead, availability, two calls to action, the logo on the spine, the same identity in the other language with the switch, five headline figures |
| 02 | `#how` | How I work | The About copy, then one pinned figure that assembles across four scroll steps |
| 03 | `#experience` | Experience | Five roles, oldest first, each with a figure and its steps |
| 04 | `#labs` | Labs | Six live labs, each with a link, a figure and its steps |
| 05 | `#projects` | Projects | Six projects: two wide, four in cards, each with a figure |
| 06 | `#interview` | Interview | The voice agent, with a figure of how it works |
| 07 | `#skills` | Skills | Six groups of technologies |
| 08 | `#contact` | Contact | Email with a copy button, GitHub, LinkedIn, labs |

Controls in the header: chapter navigation (a menu under 1100px), the language switch, a motion
switch, a theme switch. A thin progress line under the header follows the scroll.

**Figures.** Nineteen declarative figures. Each is a set of nodes on a grid and wires between
them that appear step by step. A figure plays once when it scrolls into view and has a stepper
(previous, dots, next, replay). The steps are also written out beside it, and each step is
clickable. Wires are routed from the measured boxes, so a figure mirrors for Arabic and reflows
for a narrow container with no second drawing.

**The mirror.** One switch changes `lang` and `dir` on `<html>`, swaps every string, re-renders
every figure, and keeps the element the visitor was reading at the same height on screen. It
runs inside a view transition where the browser has them. The logo never mirrors.

**Themes.** Light is the default for every visitor. Dark is a choice, remembered in
`localStorage`. The page does not follow the operating system's colour scheme, because the brief
asks for a white site.

**Motion.** Starts from `prefers-reduced-motion` and can be switched in the header; the choice is
remembered. With motion off, figures are complete on arrival, the pinned scene becomes a
numbered stack with stills, and reveals do not travel.

## Architecture

### Routes and head

- `src/pages/index.astro` and `src/pages/ar/index.astro` each render the same `SitePage.astro`.
  Astro's `i18n` config (`en` default, no prefix; `ar`) gives every component
  `Astro.currentLocale`.
- `MainLayout.astro` takes `lang`, sets `<html lang dir>`, the canonical URL, `hreflang`
  alternates for both languages plus `x-default`, `og:locale`, a per-language title and
  description, `theme-color`, and the `Person` JSON-LD built from the data module.
- An inline script in `<head>` sets `data-theme`, `data-motion` and the `js` class before first
  paint.
- `src/pages/sitemap.xml.ts` emits the two URLs. `robots.txt` already points at it and it has
  been a 404 since launch.

### Content: one module, two tables

- **`src/data/site.ts`** holds the facts in English as plain literals: identity, the About
  paragraphs, the four highlight facts, the headline figures, jobs, projects, skills, labs and
  the agent's prepared questions. It uses only erasable TypeScript and imports nothing, so
  `node --experimental-strip-types` can load it.
- **`src/i18n/`** builds one string table per language. English is assembled from `site.ts` plus
  the page's microcopy (`en.ts`). Arabic is `ar.ts`, keyed the same. A unit test fails when the
  two key sets differ or a string is empty.
- Every translatable element carries `data-i18n="key"` (inner HTML) or
  `data-i18n-a="attr:key"`. The server renders the page's language into the HTML; both tables
  are embedded once as JSON for the in-place switch.
- In Arabic, Latin terms are wrapped as `[[Latin]]` in the source and rendered as
  `<bdi dir="ltr">`. Company, product and technology names stay in Latin script.
- **Arabic is a machine draft that the owner has not reviewed.** While `site.arabic.reviewed` is
  `false` the footer says so in both languages, as the prototype did.

### Design system

Global stylesheets in `src/styles/`, imported in order by one entry file:

| File | Holds |
|---|---|
| `tokens.css` | 14 colour tokens per theme, the radius scale, fills, one shadow, motion and font tokens, per-language type settings |
| `base.css` | Reset, type, links, focus, icons, buttons, tags, the logo tile |
| `chrome.css` | Header bar, chapter navigation, controls, progress line, footer |
| `sections.css` | The eight chapters and the two-sided layout around the spine |
| `motion.css` | One-shot reveals and the view transitions |
| `figures.css` | The figure engine's styles |

The prototype's stylesheet was written in two passes, a base and a later "v2" pass that
overrode it. The port merges them into one layer with no overridden declarations left behind.
Styles are global, not component-scoped, because the language switch replaces inner HTML and
Astro's scope attributes would not survive that.

Fonts are IBM Plex (Serif for English headings, Sans, Mono, Sans Arabic), self-hosted through
Fontsource so the page makes no third-party request. Only the weights in use are imported, each
with a `unicode-range` per script, and each language preloads the two files its first screen
paints with.

Icons are Lucide (ISC), read from `lucide-static` at build time and inlined where used. The
GitHub and LinkedIn marks are kept from the current site.

The logo is unchanged. The page shows a 336px lossless WebP made from `public/logo.png`
(pixel-identical to a resize of it), because it is never displayed wider than 168px.

### Figures

- `src/figures/data/<id>.ts`: one typed data module per figure, both languages inside.
- `src/figures/fmt.js`: the text formatter (markers to HTML), shared by server and client.
- `src/figures/engine.js`: the client engine from the prototype. It builds each figure's DOM,
  routes wires from measured boxes, and runs steps, autoplay, the pinned scene and the language
  re-render. One change from the prototype: a figure is drawn when it comes within a screen of
  the viewport, not at load. Drawing all 23 at once blocked a throttled phone for over two
  seconds; drawn on demand, start-up blocking is under 150ms.
- `Figure.astro` renders each figure's frame at build time: the stage with its grid size, the
  caption, the stepper, and beside it the step list in the page's language. The stage therefore
  has its final height before any script runs, so deep links land where they point and nothing
  shifts when the engine fills the stage in.
- Without JavaScript the frames are hidden and the step lists carry the content.

### Client runtime

`src/scripts/site.ts`, one deferred module: reveals, the language switch, theme and motion,
the chapter menu, "where you are", the progress line fallback, and copying the email address.
It imports the engine and the figure data. An inline script at the end of `<body>` handles old
`?tab=` links before first paint.

### Legacy links

| Old | New |
|---|---|
| `/?tab=about` | `/` |
| `/?tab=experience` | `/#experience` |
| `/?tab=projects` | `/#projects` |
| `/?tab=skills` | `/#skills` |
| `/?tab=ai` | `/#labs` |

The parameter is replaced in the address bar and the page scrolls to the chapter. `?tab=ai`
matters most: `labs.abdash.net` sends its visitors there.

### The voice agent

- `voice.ts`, `ask.ts` and their tests are not edited.
- `Concierge.tsx` and `TextFallback.tsx` keep their state and logic and are re-skinned as the
  panel the prototype showed: a title bar with the agent's state, the transcript as bubbles,
  prepared questions, a typed question form that is always visible, and the privacy note.
- Prepared questions become the three in the prototype. "What is he building on the AI tab?"
  goes, because there are no tabs.
- One fix rides along: ending a typed session now clears the pending question, which today is
  asked again on the next start.
- On the Arabic page the panel stays left-to-right English with one Arabic line above it saying
  the agent speaks English.
- The backend accepts only the origin `https://abdash.net`, so the panel is checked locally with
  the network stubbed, and end to end only after deploy.

### The dossier

`scripts/build-dossier.ts` stops reading page markup. It imports `src/data/site.ts` and keeps
reading the eight lab specs. Its output must match the committed dossier except for:

- the two date lines;
- punctuation and wording the redesign changed on the page (em dashes removed, `&` spelled out);
- the headline figures, which are now years, roles, employers, spoken languages and live labs;
- the order of two projects;
- the heading "The AI tab projects" and the concierge spec's one-liner, which stop saying "tab".

The dossier tests are updated to read the new source, and one is added: the dossier contains no
`{`, `}` or `$`, which catches every template remnant the old extractors let through.

**The live agent keeps its old dossier until `concierge-turn` is redeployed from the
`abdash-labs` repo.** That step is outside this repo and is the owner's.

## What is removed

- The loader, the starfield, the tab bar and its keyboard shortcuts, the glass styles.
- The React timeline, the Svelte projects grid and the Vue skills grid, with their "built with"
  showcase cards. Their data moves to `site.ts`.
- `@astrojs/vue`, `vue`, `@astrojs/svelte`, `svelte` and `svelte.config.js`. React stays for the
  agent. The site no longer claims to be built in four frameworks; the skills list still names
  them as skills.
- Five orphan components from February (`About`, `Contact`, `Footer`, `Hero`, `Navbar`),
  `global.css` and `experience.css`.

## Accessibility and performance

- One `h1`, a skip link, `header`, `main`, `footer`, labelled `nav`s, `aria-current` on the
  chapter in view, a polite live region for the language switch, the copy button and figure
  steps.
- Every control is at least 44px, reachable by keyboard, with a visible focus ring.
- Text contrast is at least 4.5:1 in both themes; filled buttons are white on `#007574` (5.5:1).
- `<html lang dir>` is correct in the served HTML of both routes.
- The page makes no third-party request. React loads only when the Interview chapter nears the
  viewport.

## Testing

| Layer | What | How |
|---|---|---|
| Unit | Existing voice and transport suites (30 tests) | unchanged |
| Unit | Dossier guards, re-pointed, plus the template-remnant guard | `vitest` |
| Unit | i18n key parity; figure data integrity (ids, steps, both languages, icons exist); formatter; legacy link map; data counts match derived counts | `vitest` |
| Build | `astro build` on the lockfile | `npm run build` |
| Browser | Geometry audit of all 19 figures, desktop and phone, both languages, plus the pinned figure with motion on: zero findings | `npm run check:figures` |
| Browser | No console errors, no sideways scroll, one `h1`, language switch keeps position and URL, theme and motion persist, `?tab=ai` lands on Labs, the page reads with scripts off, typed agent flow with the network stubbed | `npm run check:site` |
| Visual | Section-by-section comparison with the approved prototype | scripted during the build, not kept |

The browser checks drive a local Chrome through `playwright-core`. They are run by hand; the
deploy workflow is not changed.

## Accepted costs

- The page is long: about 19 desktop screens and 38 phone screens.
- The Arabic text ships as a draft until the owner reviews it and flips the flag.
- The voice agent cannot be exercised end to end before production.
- Both string tables are in the HTML (about 7 KB compressed) so that the switch is instant.

## Decisions taken

| Decision | Why |
|---|---|
| Arabic lives at `/ar/` and the switch also works in place | A real URL for sharing, search and no-JS; the in-place mirror is the approved interaction |
| Light by default, ignoring the OS scheme | The brief asks for a white site with dark as an option |
| Drop Vue and Svelte | Nothing in the approved design uses them; two runtimes fewer to ship |
| Agent panel stays English on the Arabic page | Its recognition, voice, dossier and prompt are English; an Arabic shell around English answers would mislead |
| Self-host fonts | No third-party request, no layout shift from a late stylesheet |
| Render figure frames at build time | Deep links, including `?tab=ai`, land correctly before scripts run |
| Deploy workflow untouched | Merging to `main` deploys; changing that pipeline is a separate decision |
| Draw figures as they near the viewport | Start-up blocking on a phone fell from over 2s to under 150ms, and the frames are already in the HTML |
| Lossless WebP for the logo | 45 KB saved with no pixel changed |

## Measured on the build

Local Lighthouse, desktop preset, both routes: performance 100, accessibility 100, best
practices 100, SEO 100; layout shift under 0.01. Mobile preset: performance 88, the rest 100;
what remains is the browser's own first layout of a long page.

## After this build, for the owner

1. Review the Arabic text, then set `site.arabic.reviewed` to `true`. (Done by the owner on
   2026-12-10.)
2. Deploy `concierge-turn` from `abdash-labs`. The regenerated dossier and the matching changes
   are committed on that repo's `site-redesign` branch; the function on its `main` is also ahead
   of the deployed one (it accepts `labs.abdash.net` as a second origin).
3. Deploy this site before the labs. The labs' links to the portfolio now point at `/#labs`, and
   the labs now wear this design: shipped first, they would sit beside the old site in the new
   look.
4. Then merge and deploy `abdash-labs` (`site-redesign`), and look at the six labs once on a
   real phone and in Safari and Firefox: they were checked in Chrome only.
5. Check the voice agent on `abdash.net` after merge.
6. Optional: an approved social preview image; running `npm test` in the deploy workflow.
