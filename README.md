# abdash.net

Source for [abdash.net](https://abdash.net), the portfolio of **Abdulrahman Mahmutoglu**, Senior AI Fullstack Engineer.

One scrolling page in English (`/`) and Arabic (`/ar/`). A single switch mirrors the whole page in place, explainer figures included. Every role, lab and project has a figure that assembles step by step, and a voice agent answers questions about the work.

`/work/` and `/ar/work/` are the same page without the voice agent and the contact chapter, for places where contact details don't belong, and with live websites shown among the projects (`websites` in `src/data/site.ts`, pictures in `public/work/`). Nothing links to them and they aren't indexed. `src/lib/work.ts` says which version is being built.

Built with [Astro](https://astro.build) as a static site. The page is plain HTML, CSS and one script; React is used for one island, the voice agent.

## Commands

| Command | What it does |
| :-- | :-- |
| `npm install` | Install dependencies |
| `npm run dev` | Dev server at `localhost:4321` |
| `npm run build` | Build the site into `dist/` |
| `npm run preview` | Serve the build locally |
| `npm test` | Unit tests (content, string tables, figure data, voice loop, dossier) |
| `npm run check` | Build, then drive the result in a browser: figure geometry and page behaviour |
| `npm run dossier` | Regenerate what the voice agent knows (see below) |

`npm run check` needs Chrome or Chromium on the machine. Set `CHROME_PATH` if it is not in a usual place.

Pushing to `main` deploys to GitHub Pages. The workflow builds; it does not run the tests or the checks, so run them before merging.

## Where things are

```text
src/
├── data/site.ts          Every fact, in English: identity, jobs, projects, skills, labs
├── i18n/                 The string tables. en.ts assembles facts + wording; ar.ts is the Arabic
├── figures/
│   ├── data/<id>.ts      One explainer figure each: boxes on a grid, wires, steps
│   ├── fmt.ts            Figure text to HTML, shared by the build and the browser
│   └── engine.js         Draws the figures in the browser and routes their wires
├── components/
│   ├── sections/         The eight chapters
│   └── concierge/        The voice agent (React): voice loop, transport, panel
├── scripts/site.ts       The page's one script: language switch, theme, motion, menu
├── styles/               tokens, base, chrome, sections, figures, motion
├── layouts/ and pages/   The document, the two routes, and the work page's two
scripts/
├── build-dossier.ts      Compiles the agent's knowledge base
├── check-figures.mjs     Measures every arrow in the built page
└── check-site.mjs        Behaviour checks on the built page
docs/superpowers/         Specs and plans, including the labs the page links to
```

## Changing content

Facts live in **`src/data/site.ts`** and nowhere else. The page renders from it, and so does the voice agent's dossier.

1. Edit `src/data/site.ts`.
2. If you added an entry or changed wording that is translated, give `src/i18n/ar.ts` the same key. `npm test` fails when the two tables differ.
3. Run `npm run dossier` and read the diff of `src/data/dossier.md`: that file is what the agent will say.
4. Redeploy the `concierge-turn` function from the `abdash-labs` repo. Until then the live agent keeps its old dossier. `npm run dossier` also writes the copy that function compiles in when `abdash-labs` is checked out beside this repo; otherwise pass `-- --edge <path to dossier.ts>`.

### Arabic

`src/i18n/ar.ts` holds the page's Arabic, and each figure in `src/figures/data/` carries its own. `arabic.reviewed` in `src/data/site.ts` records that the owner has read them; while it is `false`, the footer says the Arabic is a draft.

Names of companies, products and technologies stay in Latin script: wrap them as `[[Name]]` and they are rendered left to right inside the Arabic sentence.

## Changing a figure

A figure is data: nodes placed on a grid (`at` for the wide layout, `n` for the narrow one), edges between them, and steps. `src/figures/types.ts` documents every field.

After any change to a figure or to the engine:

```sh
npm run check
```

`check-figures` reads the laid-out figures back from the browser, at desktop and phone width and in both languages, and fails if an arrow does not meet its box at the middle, a wire crosses a box, boxes overlap, or a label is clipped or set smaller to fit.

## The voice agent

The agent's function only accepts requests from `https://abdash.net`, so it cannot be exercised end to end from a local build. `npm run check` covers the panel against a stubbed network and a stand-in microphone, and `npm test` covers the voice loop with fake speech backends, several of them replaying what Chrome's recogniser really sent.

How the loop takes turns is written at the top of `src/components/concierge/voice.ts`. What matters when changing it:

- Chrome and Edge get voice. Safari and Firefox get the typed conversation.
- The microphone hears the speakers, and the recogniser transcribes the agent's own voice accurately and with high confidence. The loop knows what it said, and takes those words out of what it hears before deciding that anyone spoke.
- Talking over an answer stops it when the recogniser can make the visitor out: with headphones, about two seconds after they start. Over speakers it mostly cannot, which is why the panel has a Stop button.
- The figures in the code were measured against Chrome 155, with a synthetic voice as the visitor and the agent's speech fed back into the microphone. The loop has not been run by a person at a real microphone.

To see what the loop makes of everything it hears, run `localStorage.setItem('voice-trace', '1')` in the console and reload. Each result and the verdict on it is logged, and kept in `window.__voiceTrace`.

## Notes

- Light is the default theme for every visitor; dark is a choice, remembered in the browser. The page does not follow the system's colour scheme.
- Old `?tab=` links from the previous design still work: `?tab=ai` opens Labs, and so on (`src/lib/legacy.ts`).
- Icons are [Lucide](https://lucide.dev) (ISC). Fonts are IBM Plex, served from this site.
