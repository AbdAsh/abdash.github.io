/**
 * Every fact on abdash.net, in English.
 *
 * Source of truth: "Abdulrahman Mahmutoglu - Senior AI Fullstack Engineer.pdf".
 *
 * Two readers:
 *   - the page (src/components), which renders it and translates it through src/i18n;
 *   - scripts/build-dossier.ts, which turns it into what the voice agent knows.
 *
 * So an edit here is also an edit to what the agent says out loud. After changing
 * it, run `npm run dossier`, read the diff of src/data/dossier.md, and redeploy
 * concierge-turn from the abdash-labs repo.
 *
 * Keep this file plain: literals only, no imports, and only TypeScript that can
 * be erased (interfaces and annotations, no enums). The dossier script loads it
 * with `node --experimental-strip-types`, which understands nothing else.
 */

export interface Job {
  /** Also the id of the role's figure and of its anchor, #x-<id>. */
  id: string
  role: string
  company: string
  /** The name used in the year index when the company name is long. */
  short?: string
  place: 'istanbul' | 'athens' | 'lusail'
  location: string
  /** 'MM/YYYY – MM/YYYY' or 'MM/YYYY – Present'. The dossier script parses it and throws on any other shape. */
  period: string
  promoted?: boolean
  highlights: string[]
  tags: string[]
}

export interface Project {
  /** Also the id of the project's figure and of its anchor, #p-<id>. */
  id: string
  title: string
  description: string
  tech: string[]
  category: 'AI' | 'Frontend' | 'Fullstack' | 'Website'
  /** Drawn wide, beside its figure. */
  feature?: boolean
  /** Its live website, in English. Only the work page shows it (src/lib/work.ts), as a picture and a link. */
  site?: { name: string; url: string; inDevelopment?: boolean }
}

export interface Skill {
  name: string
  category: string
}

export interface Lab {
  /** Also the id of the lab's figure, of its anchor (#l-<id>) and its path on labs.abdash.net. */
  id: string
  name: string
  url: string
  line: string
  tags: string[]
  /** The lab's own accent. The labs apps use the same triples. */
  rgb: [number, number, number]
}

export const identity = {
  name: 'Abdulrahman Mahmutoglu',
  title: 'Senior AI Fullstack Engineer',
  email: 'abdulrahmanmahmutoglu@gmail.com',
  github: 'AbdAsh',
  linkedin: 'abdash',
  website: 'abdash.net',
  availability: 'Available for opportunities',
  languages: ['English', 'Turkish', 'Arabic'],
}

/** The Arabic text is a draft until its owner has read it. While this is false the footer says so. */
export const arabic = { reviewed: true }

export const about = [
  'Senior AI Fullstack Engineer with 5+ years of experience building production agentic AI systems and the web platforms around them. LLM-powered multi-agent architectures, RAG pipelines, enforced structured output, and the frontend and backend needed to actually ship them.',
  'Currently at Apex Health in Lusail, Qatar, designing AI-driven automation across departments. Previously four years at Cybernetic Labs in Istanbul, latterly as Senior Software Engineer, with earlier production work at Megaventory (Athens) and OptimumTek (Istanbul).',
]

export const highlights = [
  { label: 'Current Role', value: 'Senior AI Fullstack Engineer @ Apex Health, Lusail' },
  { label: 'Previous', value: 'Cybernetic Labs (Istanbul) · Megaventory (Athens) · OptimumTek (Istanbul)' },
  { label: 'Focus Areas', value: 'Agentic AI Systems · RAG Pipelines · Fullstack Delivery' },
  { label: 'Languages', value: 'English · Turkish · Arabic' },
]

/**
 * The headline figures. The years figure stays first: the dossier quotes the
 * first one as "the site describes this as …". The other four are checked
 * against the lists below by site.test.ts, so they cannot drift.
 */
export const stats = [
  { id: 'years', value: '5+', label: 'years of experience' },
  { id: 'roles', value: '5', label: 'roles' },
  { id: 'employers', value: '4', label: 'employers' },
  { id: 'languages', value: '3', label: 'spoken languages' },
  { id: 'labs', value: '6', label: 'live labs' },
]

/** Newest first. The page shows them oldest first, down the spine. */
export const jobs: Job[] = [
  {
    id: 'apex',
    role: 'Senior AI Fullstack Engineer',
    company: 'Apex Health',
    place: 'lusail',
    location: 'Lusail, Qatar',
    period: '02/2026 – Present',
    highlights: [
      'Design and implement AI-driven automation across departments, with minimal disruption to running operations',
      'Work cross-functionally to find operational pain points and deploy automation aimed at those specifically',
    ],
    tags: ['AI-driven automation', 'Cross-functional'],
  },
  {
    id: 'cyb-senior',
    role: 'Senior Software Engineer',
    company: 'Cybernetic Labs',
    place: 'istanbul',
    location: 'Istanbul, Turkey',
    period: '02/2024 – 03/2026',
    promoted: true,
    highlights: [
      'Architected an agentic AI system for automated business plan creation: LLM-powered multi-agent pipelines with enforced JSON schema output',
      'Designed and deployed RAG pipelines backed by vector databases for contextual retrieval and document segmentation',
      'Built AI agents for document editing, refinement and template extraction; orchestrated the workflows end to end with n8n and MCP servers',
      'Implemented a monorepo of NPM component libraries with CI/CD using Lerna and Nx; ran code review and mentoring',
      'Built secure web interfaces talking to the AI systems over authenticated webhooks, deployed in Docker behind Nginx',
    ],
    tags: ['LLMs', 'JSON Schema', 'RAG', 'Vector databases', 'n8n', 'MCP', 'Webhooks', 'Docker', 'Nginx', 'Lerna', 'Nx'],
  },
  {
    id: 'cyb-fe',
    role: 'Frontend Engineer',
    company: 'Cybernetic Labs',
    place: 'istanbul',
    location: 'Istanbul, Turkey',
    period: '10/2022 – 02/2024',
    highlights: [
      'Developed an AI-driven frontend generation system using micro-frontends, Mako templates and Python scripting to automate UI creation',
      'Built reusable component libraries with Vue 2/3, Nuxt 2/3, Storybook and SCSS; configured Webpack and the DevOps pipelines',
    ],
    tags: ['Micro-frontends', 'Mako', 'Python', 'Vue 2/3', 'Nuxt 2/3', 'Storybook', 'SCSS', 'Webpack'],
  },
  {
    id: 'megaventory',
    role: 'Web Developer (Erasmus+)',
    company: 'Megaventory',
    place: 'athens',
    location: 'Athens, Greece',
    period: '05/2022 – 08/2022',
    highlights: [
      'Developed full-stack features in a production .NET environment',
      'Profiled and optimised application performance using SQL Profiler and Stackify Prefix',
    ],
    tags: ['.NET', 'SQL Profiler', 'Stackify Prefix'],
  },
  {
    id: 'optimum',
    role: 'Frontend Developer',
    company: 'OptimumTek / Cybernetic Labs',
    short: 'OptimumTek',
    place: 'istanbul',
    location: 'Istanbul, Turkey',
    period: '06/2021 – 04/2022',
    highlights: [
      'Built responsive UI with Vue 2/3, Nuxt and SCSS',
      'Integrated real-time features over Socket.IO and worked in a Storybook component system',
    ],
    tags: ['Vue 2/3', 'Nuxt', 'SCSS', 'Socket.IO', 'Storybook'],
  },
]

/** In page order. */
export const projects: Project[] = [
  {
    id: 'bizplan',
    title: 'AI Business Plan Generator',
    description:
      'Full agentic AI system for automated business plan creation with document segmentation, RAG pipelines, and multi-agent orchestration via n8n.',
    tech: ['LLMs', 'RAG', 'n8n', 'MCP', 'Webhooks'],
    category: 'AI',
    feature: true,
  },
  {
    id: 'coursefox',
    title: 'CourseFox: AI Learning Platform',
    description:
      'Mobile learning app with cooperating AI agents for content generation, flashcard creation, and knowledge retrieval via MCP tools.',
    tech: ['React Native', 'Supabase', 'AI Agents', 'MCP'],
    category: 'AI',
    feature: true,
    site: { name: 'coursefox.net', url: 'https://coursefox.net/', inDevelopment: true },
  },
  {
    id: 'library',
    title: 'UI Component Library (Monorepo)',
    description:
      'Enterprise-grade NPM libraries of UI components with CI/CD using Lerna and Nx, Storybook documentation, and multi-framework support.',
    tech: ['Vue 2/3', 'Storybook', 'Lerna', 'Nx', 'SCSS'],
    category: 'Frontend',
  },
  {
    id: 'generator',
    title: 'Microfrontend Code Generator',
    description:
      'Automated frontend code generation using Microfrontends, Mako Templates, and Python to improve development speed and efficiency.',
    tech: ['Python', 'Mako', 'Microfrontends'],
    category: 'Frontend',
  },
  {
    id: 'evoting',
    title: 'E-Voting Blockchain System',
    description:
      'Solidity smart contract for online elections, tested on Ganache (Ethereum) and Moonbeam (Polkadot) with a Vue.js + DrizzleJS frontend.',
    tech: ['Solidity', 'Vue.js', 'Truffle', 'Blockchain'],
    category: 'Fullstack',
  },
  {
    id: 'restaurant',
    title: 'Restaurant Management App',
    description:
      'Interactive restaurant management web app using React.js, Firebase NoSQL database, and Stripe API for payments.',
    tech: ['React.js', 'Firebase', 'Stripe'],
    category: 'Fullstack',
  },
]

/**
 * Websites, shown before the projects and only on the work page. The dossier
 * leaves them out, so the voice agent does not talk about them.
 */
export const websites: Project[] = [
  {
    id: 'marka',
    title: 'Marka',
    description:
      'Website for an intellectual property and business-services firm in Lusail, Qatar, in Arabic and English. It covers trademarks, patents, copyright and company formation.',
    tech: ['React'],
    category: 'Website',
    feature: true,
    site: { name: 'marka.qa', url: 'https://marka.qa/en/' },
  },
  {
    id: 'elitelodge',
    title: 'The Elite Lodge',
    description:
      'Website for an international business platform in Doha, Qatar, in English and Arabic. Visitors can download the company profile in either language.',
    tech: ['React', 'React Router', 'Tailwind CSS'],
    category: 'Website',
    feature: true,
    site: { name: 'macb.global', url: 'https://macb.global/' },
  },
  {
    id: 'desilla',
    title: 'Desilla',
    description:
      'Website for a tortilla manufacturer in Konya, Turkey, in English, Arabic and Turkish. It presents the factory and its Roliva tortillas to wholesale buyers.',
    tech: ['React', 'Tailwind CSS'],
    category: 'Website',
    feature: true,
    site: { name: 'desilla.com.tr', url: 'https://desilla.com.tr/' },
  },
  {
    id: 'ruya',
    title: 'RUYA Real Estate',
    description:
      'Website for a real estate company in Turkey, in Arabic, English and Turkish. Visitors can filter the properties by city, type and number of bedrooms.',
    tech: ['React', 'Supabase', 'Tailwind CSS'],
    category: 'Website',
    feature: true,
    site: { name: 'ruya.group', url: 'https://ruya.group/', inDevelopment: true },
  },
]

/** Grouped on the page by category, in first-seen order. */
export const skills: Skill[] = [
  { name: 'Vue.js', category: 'Frontend' },
  { name: 'React', category: 'Frontend' },
  { name: 'Svelte', category: 'Frontend' },
  { name: 'Nuxt', category: 'Frontend' },
  { name: 'Next.js', category: 'Frontend' },
  { name: 'TypeScript', category: 'Frontend' },
  { name: 'SCSS', category: 'Frontend' },
  { name: 'Storybook', category: 'Frontend' },
  { name: 'Python', category: 'Languages' },
  { name: 'JavaScript', category: 'Languages' },
  { name: 'Java', category: 'Languages' },
  { name: 'C/C++', category: 'Languages' },
  { name: 'LLMs', category: 'AI/ML' },
  { name: 'RAG', category: 'AI/ML' },
  { name: 'n8n', category: 'AI/ML' },
  { name: 'Agentic AI', category: 'AI/ML' },
  { name: 'Prompt Engineering', category: 'AI/ML' },
  { name: 'Docker', category: 'DevOps' },
  { name: 'GitHub Actions', category: 'DevOps' },
  { name: 'Nginx', category: 'DevOps' },
  { name: 'Monorepo', category: 'DevOps' },
  { name: 'Supabase', category: 'Backend' },
  { name: 'REST APIs', category: 'Backend' },
  { name: 'React Native', category: 'Mobile' },
]

/**
 * The six labs on labs.abdash.net. The dossier does not read this list: it takes
 * each lab's description from its spec in docs/superpowers/specs.
 */
export const labs: Lab[] = [
  {
    id: 'recto',
    name: 'Recto',
    url: 'https://labs.abdash.net/recto/',
    line: 'Multi-document notebooks where every answer names the document it came from.',
    tags: ['pgvector', 'citations', 'streaming'],
    rgb: [139, 92, 246],
  },
  {
    id: 'asksheet',
    name: 'AskSheet',
    url: 'https://labs.abdash.net/asksheet/',
    line: 'Ask a spreadsheet in English. The data never leaves the browser: check the network tab.',
    tags: ['DuckDB WASM', 'text-to-SQL', 'local'],
    rgb: [46, 196, 182],
  },
  {
    id: 'critiq',
    name: 'Critiq',
    url: 'https://labs.abdash.net/critiq/',
    line: 'SEO and answer-engine review of any URL. Its self-audit of this site is not flattering.',
    tags: ['SEO', 'structured output', 'permalinks'],
    rgb: [240, 169, 59],
  },
  {
    id: 'raglab',
    name: 'RAG Lab',
    url: 'https://labs.abdash.net/raglab/',
    line: 'Which chunking strategy actually wins? Benchmarks rather than vibes, and the expensive model lost.',
    tags: ['embeddings', 'evaluation', 'recall@k'],
    rgb: [78, 168, 245],
  },
  {
    id: 'graphread',
    name: 'GraphRead',
    url: 'https://labs.abdash.net/graphread/',
    line: 'A document as an entity graph. Click any edge for the sentence that justified it.',
    tags: ['extraction', 'force layout', 'provenance'],
    rgb: [228, 86, 154],
  },
  {
    id: 'planemode',
    name: 'PlaneMode',
    url: 'https://labs.abdash.net/planemode/',
    line: 'A language model running entirely in the browser. Turn on airplane mode and keep going.',
    tags: ['WebGPU', 'WebLLM', 'offline'],
    rgb: [95, 208, 138],
  },
]

/** The lab behind "Open a live lab" at the top of the page. */
export const featuredLab = 'asksheet'

/** The voice agent's prepared questions. They are sent to the agent as typed, so they stay in English. */
export const suggestions = [
  'What did he build at Cybernetic Labs?',
  'What does he do at Apex Health?',
  'Which languages does he speak?',
]
