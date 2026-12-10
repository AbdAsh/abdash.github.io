import type { Figure } from '../types'

/* Position 03 / 05 — Frontend Engineer, Cybernetic Labs (10/2022 – 02/2024).
   Source lines: "Developed an AI-driven frontend generation system using micro-frontends, Mako templates and Python scripting to automate UI creation"
   and "Built reusable component libraries with Vue 2/3, Nuxt 2/3, Storybook and SCSS; configured Webpack and the DevOps pipelines".
   An overview of the role; the projects `library` and `generator` draw the detail. */
const figure: Figure = {
  size: 'card',
  title: {
    en: 'Component libraries feed a generator, and the pipelines ship what it writes.',
    ar: 'مكتبات المكوّنات تغذّي مولّدًا، ومسارات النشر تُخرج ما يكتبه.',
  },
  alt: {
    en: 'Diagram. Reusable component libraries, documented in Storybook, feed a generator made of Mako templates and a Python script. The generator produces micro-frontends. Webpack builds them and the DevOps pipelines carry them onward.',
    ar: 'مخطط. مكتبات مكوّنات قابلة لإعادة الاستخدام وموثَّقة في [[Storybook]] تغذّي مولّدًا يتكوّن من قوالب [[Mako]] وسكربت [[Python]]. يُنتج المولّد واجهات مصغّرة، ثم يبنيها [[Webpack]] وتحملها مسارات [[DevOps]] إلى ما بعد ذلك.',
  },
  grid: { cols: 12, rows: 10 },
  narrow: { cols: 7, rows: 14 },
  groups: [
    { id: 'libs', tone: 'frame', at: [1, 1, 4, 6], n: [1, 1, 7, 3], s: 1, label: { en: 'component libraries', ar: 'مكتبات المكوّنات' } },
    { id: 'gen', tone: 'frame', at: [6, 1, 3, 6], n: [1, 5, 7, 3], s: 2, label: { en: 'generator', ar: 'المولّد' } },
  ],
  nodes: [
    { id: 'lib', icon: 'component', kind: 'stack', tone: 'soft', at: [1, 2, 4, 2], n: [1, 2, 3, 2], s: 1, label: { en: 'Components', ar: 'المكوّنات' }, sub: 'Vue + Nuxt 2/3' },
    { id: 'sb', icon: 'book-open', kind: 'win', at: [1, 5, 4, 2], n: [5, 2, 3, 2], s: 1, label: 'Storybook', sub: { en: 'docs · SCSS', ar: 'توثيق · [[SCSS]]' } },
    { id: 'mako', icon: 'file-code', kind: 'doc', at: [6, 2, 3, 2], n: [1, 6, 3, 2], s: 2, label: { en: 'Mako templates', ar: 'قوالب [[Mako]]' } },
    { id: 'py', icon: 'square-terminal', tone: 'ink', at: [6, 5, 3, 2], n: [5, 6, 3, 2], s: 2, label: { en: 'Python script', ar: 'سكربت [[Python]]' } },
    { id: 'mfe', icon: 'layout-grid', kind: 'stack', tone: 'accent', at: [10, 5, 3, 2], n: [5, 10, 3, 2], s: 2, label: { en: 'Micro-frontends', ar: 'واجهات مصغّرة' } },
    { id: 'wp', icon: 'package', at: [10, 9, 3, 2], n: [5, 13, 3, 2], s: 3, label: 'Webpack', sub: { en: 'build', ar: 'بناء' } },
    { id: 'ops', icon: 'infinity', at: [5, 9, 4, 2], n: [1, 13, 3, 2], s: 3, label: { en: 'DevOps pipelines', ar: 'مسارات [[DevOps]]' } },
  ],
  edges: [
    { from: 'libs', to: 'gen', s: 2 },
    { from: 'mako', to: 'py', s: 2 },
    { from: 'py', to: 'mfe', s: 2, tone: 'accent' },
    { from: 'mfe', to: 'wp', s: 3, r: 'v' },
    { from: 'wp', to: 'ops', s: 3, r: 'h' },
  ],
  steps: [
    {
      title: { en: 'Reusable component libraries', ar: 'مكتبات مكوّنات قابلة لإعادة الاستخدام' },
      body: {
        en: 'I built {{lib|reusable component libraries}} with Vue 2/3 and Nuxt 2/3, styled in SCSS and documented in {{sb|Storybook}}, so a piece of interface was built once and then reused.',
        ar: 'بنيتُ {{lib|مكتبات مكوّنات قابلة لإعادة الاستخدام}} باستخدام [[Vue 2/3]] و[[Nuxt 2/3]]، بتنسيق [[SCSS]] وتوثيق في {{sb|[[Storybook]]}}، فيُبنى جزء الواجهة مرة واحدة ثم يُعاد استخدامه.',
      },
    },
    {
      title: { en: 'A generator that writes the frontend', ar: 'مولّد يكتب الواجهة الأمامية' },
      body: {
        en: 'I developed an AI-driven frontend generation system: a {{py|Python script}} fills {{mako|Mako templates}} and produces {{mfe|micro-frontends}}, so creating UI is automated and not typed by hand.',
        ar: 'طوّرتُ نظامًا مدعومًا بالذكاء الاصطناعي لتوليد الواجهات الأمامية: {{py|سكربت [[Python]]}} يملأ {{mako|قوالب [[Mako]]}} ويُنتج {{mfe|واجهات مصغّرة}}، فيصير إنشاء الواجهات مؤتمتًا لا يدويًا.',
      },
    },
    {
      title: { en: 'Webpack and the pipelines ship it', ar: 'البناء ثم مسارات النشر' },
      body: {
        en: 'I configured {{wp|Webpack}} to build the result and the {{ops|DevOps pipelines}} that carry it onward.',
        ar: 'ضبطتُ {{wp|[[Webpack]]}} لبناء الناتج، وضبطتُ {{ops|مسارات [[DevOps]]}} التي تحمله إلى ما بعد ذلك.',
      },
    },
  ],
}

export default figure
