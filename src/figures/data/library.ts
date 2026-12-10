import type { Figure } from '../types'

/* Project — UI Component Library (Monorepo) (Frontend · Vue 2/3, Storybook, Lerna, Nx, SCSS).
   Source line: "Enterprise-grade NPM libraries of UI components with CI/CD using Lerna & Nx, Storybook documentation, and multi-framework support." */
const figure: Figure = {
  size: 'mini',
  title: {
    en: 'One monorepo publishes the components that several apps install.',
    ar: 'مستودع موحَّد واحد ينشر المكوّنات التي تثبّتها عدة تطبيقات.',
  },
  alt: {
    en: 'Diagram. Component packages live in one monorepo and are documented in Storybook. Lerna and Nx run the CI/CD and publish them as NPM libraries. Applications on Vue 2 and Vue 3 install the same libraries.',
    ar: 'مخطط. حزم المكوّنات تعيش في مستودع موحَّد واحد وتُوثَّق في [[Storybook]]. يشغّل [[Lerna]] و[[Nx]] مسار [[CI/CD]] وينشرانها مكتباتٍ على [[NPM]]. وتثبّت تطبيقات [[Vue 2]] و[[Vue 3]] المكتبات نفسها.',
  },
  grid: { cols: 12, rows: 8 },
  narrow: { cols: 7, rows: 9 },
  groups: [
    { id: 'mono', tone: 'frame', at: [1, 1, 4, 8], n: [1, 1, 7, 3], s: 1, label: { en: 'one monorepo', ar: 'مستودع موحَّد واحد' } },
  ],
  nodes: [
    { id: 'pk', icon: 'package', kind: 'stack', tone: 'soft', at: [1, 2, 4, 2], n: [1, 2, 3, 2], s: 1, label: { en: 'Packages', ar: 'الحزم' }, sub: { en: 'UI components', ar: 'مكوّنات الواجهة' } },
    { id: 'sb', icon: 'book-open', kind: 'win', at: [1, 6, 4, 2], n: [5, 2, 3, 2], s: 3, label: 'Storybook', sub: { en: 'documentation', ar: 'توثيق' } },
    { id: 'ci', icon: 'infinity', tone: 'ink', at: [6, 2, 3, 2], n: [1, 5, 3, 2], s: 2, label: 'CI/CD', sub: 'Lerna · Nx' },
    { id: 'npm', icon: 'package-check', tone: 'accent', at: [10, 2, 3, 2], n: [5, 5, 3, 2], s: 2, label: 'NPM', sub: { en: 'libraries', ar: 'مكتبات' } },
    { id: 'v2', kind: 'win', at: [6, 6, 3, 2], n: [1, 8, 3, 2], s: 3, label: { en: 'Vue 2 app', ar: 'تطبيق [[Vue 2]]' } },
    { id: 'v3', kind: 'win', at: [10, 6, 3, 2], n: [5, 8, 3, 2], s: 3, label: { en: 'Vue 3 app', ar: 'تطبيق [[Vue 3]]' } },
  ],
  edges: [
    { from: 'pk', to: 'ci', s: 2 },
    { from: 'ci', to: 'npm', s: 2, tone: 'accent' },
    { from: 'pk', to: 'sb', s: 3 },
    { from: 'npm', to: 'v3', s: 3, r: 'v' },
    { from: 'npm', to: 'v2', s: 3, r: 'vz' },
  ],
  steps: [
    {
      title: { en: 'One monorepo, several packages', ar: 'مستودع موحَّد وعدة حزم' },
      body: {
        en: 'The UI components live as {{pk|packages}} side by side in {{mono|one monorepo}}.',
        ar: 'تعيش مكوّنات الواجهة {{pk|حزمًا}} متجاورة في {{mono|مستودع موحَّد واحد}}.',
      },
    },
    {
      title: { en: 'Lerna and Nx run the CI/CD', ar: 'مسار النشر عبر [[Lerna]] و[[Nx]]' },
      body: {
        en: '{{ci|Lerna and Nx}} run the CI/CD, and the packages are published as {{npm|NPM libraries}}.',
        ar: '{{ci|[[Lerna]] و[[Nx]]}} يشغّلان مسار [[CI/CD]]، وتُنشَر الحزم {{npm|مكتباتٍ على [[NPM]]}}.',
      },
    },
    {
      title: { en: 'Documented once, installed by several apps', ar: 'توثيق واحد وتطبيقات عدة' },
      body: {
        en: '{{sb|Storybook}} documents every component, and applications on {{v2|Vue 2}} and {{v3|Vue 3}} install the same libraries.',
        ar: 'يوثّق {{sb|[[Storybook]]}} كل مكوّن، وتثبّت تطبيقات {{v2|[[Vue 2]]}} و{{v3|[[Vue 3]]}} المكتبات نفسها.',
      },
    },
  ],
}

export default figure
