/**
 * The English string table.
 *
 * Two halves. `copy` is the page's wording: headings, labels, the sentences
 * that are not facts. `facts` is assembled from src/data/site.ts, so a role, a
 * project or a lab is written once, in the module the voice agent's dossier is
 * generated from, and the page cannot say something the agent does not know.
 *
 * Values are HTML. A key added here needs the same key in ar.ts; i18n.test.ts
 * fails otherwise.
 */
import { identity, about, stats, jobs, clients, projects, labs } from '../data/site'

/** Facts are plain text in site.ts; the tables hold HTML. */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const copy: Record<string, string> = {
  // Document
  skip: 'Skip to content',
  description: 'Abdulrahman Mahmutoglu builds production agentic AI systems, RAG pipelines and the web platforms around them. Based in Lusail, Qatar.',

  // Header
  'lang.now': 'Language: English. The page reads left to right.',
  chapters: 'Chapters',
  'nav.top': 'Intro',
  'nav.how': 'How I work',
  'nav.exp': 'Experience',
  'nav.clients': 'Clients',
  'nav.labs': 'Labs',
  'nav.proj': 'Projects',
  'nav.iv': 'Interview',
  'nav.skills': 'Skills',
  'nav.contact': 'Contact',
  motion: 'Motion',
  'brand.aria': 'abdash, back to the top',
  'nav.aria': 'Chapters',
  'lang.aria': 'Language',
  'lang.to': 'Switch to Arabic (العربية)',
  theme: 'Dark theme',

  // 01 Intro
  'echo.label': 'This page in English',
  'echo.cta': 'Read this page in English',
  'hero.lead': 'I build production agentic AI systems and the web platforms around them: multi-agent pipelines, RAG, and the frontend and backend needed to ship them.',
  'hero.cta1': 'Open a live lab',
  newtab: '(opens in a new tab)',
  'hero.cta2': 'Interview my AI',
  'echo.cap': 'Switch language and the whole page mirrors, diagrams included.',
  'next.t': '19 figures on this page explain how the work is done.',
  'next.work': '18 figures on this page explain how the work is done.',
  'next.a': 'Start with Fig. 1, how I work',

  // 02 How I work
  'k.how': 'How I work',
  'how.h': 'Delivery first, then efficiency, then detail.',
  'about.focus.k': 'Focus',
  'about.focus.v': 'Agentic AI systems, RAG pipelines, fullstack delivery',
  'about.lang.k': 'Languages',

  // 03 Experience
  'k.exp': 'Experience',
  'exp.h': 'Five roles since 2021, and what each one involved.',
  'exp.p': 'Oldest first: time runs down the spine. Istanbul, Athens, Istanbul again, then Lusail.',
  'idx.now': ', now',
  'job.cyb-fe.more': 'Drawn in more detail below: <a href="#p-library">the component library</a> and <a href="#p-generator">the generator</a>.',
  'job.promoted': 'promoted into this role',
  'job.cyb-senior.more': 'Also in this role: <a href="#p-library">a monorepo of NPM component libraries</a> with CI/CD on Lerna and Nx, code review and mentoring.',
  present: 'Present',
  'job.current': 'current role',
  'idx.aria': 'Jump to a role',

  // 04 Client work
  'k.clients': 'Client work',
  'clients.h': 'Five client projects I designed and built.',
  'cat.Website': 'Website',
  'site.dev': 'In development',

  // 05 Labs
  'k.labs': 'Labs',
  'labs.h': 'Six live labs you can open now.',
  'labs.p': 'Six applications sharing one account, one database and one deploy. Each opens on a finished example: real saved output, no signup, nothing to prepare. They are working demos under active development, not commercial products.',
  open: 'Open',
  'labs.platform': 'Behind all six: one monorepo, one Cloudflare Pages origin, one Supabase project, one anonymous login.',

  // 06 Projects
  'k.proj': 'Projects',
  'proj.h': 'Five projects, at work and on my own.',
  'cat.AI': 'AI',
  'cat.Frontend': 'Frontend',
  'cat.Fullstack': 'Fullstack',

  // 07 Interview
  'k.iv': 'Interview my AI',
  'iv.h': 'Ask my voice agent about my experience.',
  'iv.p1': 'It has read my CV, this site and the project case studies, and it answers questions about my experience out loud, in real time. You can interrupt it at any time.',
  'iv.p2': 'The voice loop (turn-taking, barge-in, silence detection, interrupt handling) is built directly in the page, not on a hosted voice platform. ElevenLabs does the hearing and the speaking: its realtime transcription listens, and its voice answers, with the words on screen as they are said. There is a typed fallback for people who cannot or prefer not to use voice.',
  'iv.english': 'The agent answers in English.',
  'iv.card.h': 'It is in the corner of every page',
  'iv.card.p': 'Ask out loud and it answers in a natural voice, with its words on screen as it says them. Or type, if you would rather.',
  'iv.card.talk': 'Start talking',
  'iv.card.type': 'Type a question',
  'as.open': 'Talk to Abdulrahman’s AI',
  'as.close': 'Close the conversation',
  'as.hint': 'Hi, I’m Abdulrahman’s AI. Ask me about his work.',
  'as.dismiss': 'Dismiss',

  // 08 Skills
  'k.skills': 'Skills',
  'skills.h': 'What I work with.',
  'skill.Frontend': 'Frontend',
  'skill.Languages': 'Languages',
  'skill.AI/ML': 'AI / ML',
  'skill.DevOps': 'DevOps',
  'skill.Backend': 'Backend',
  'skill.Mobile': 'Mobile',

  // 09 Contact
  copied: 'Copied',
  'copy.status': 'Email address copied to the clipboard.',
  'copy.fallback': 'Address selected. Press Ctrl+C to copy.',
  'k.contact': 'Contact',
  'contact.p': 'Based in Lusail, Qatar. I work in English, Turkish and Arabic.',
  copy: 'Copy<span class="sr"> the email address</span>',

  // Footer
  'foot.line': 'The page mirrors, diagrams included. The logo does not.',
  'foot.top': 'Back to top',
  'foot.nav': 'Chapters, repeated',
}

const facts: Record<string, string> = {
  title: `${identity.name}, ${identity.title} | abdash`,
  'hero.name': identity.name,
  'hero.role': identity.title,
  'hero.avail': identity.availability,
  'contact.h': `${identity.availability}.`,
  'about.p1': about[0],
  'about.p2': about[1],
  'about.lang.v': identity.languages.join(', '),
}
for (const s of stats) facts[`num.${s.id}`] = s.label
for (const j of jobs) {
  facts[`job.${j.id}.role`] = j.role
  facts[`place.${j.place}`] = j.location
}
for (const l of labs) facts[`lab.${l.id}.line`] = l.line
for (const p of [...clients, ...projects]) {
  facts[`project.${p.id}.title`] = p.title
  facts[`project.${p.id}.description`] = p.description
  if (p.site) {
    facts[`site.${p.id}.url`] = p.site.url
    facts[`site.${p.id}.img`] = `/work/${p.id}-en.webp`
  }
}

export const en: Record<string, string> = {
  ...copy,
  ...Object.fromEntries(Object.entries(facts).map(([k, v]) => [k, esc(v)])),
}
