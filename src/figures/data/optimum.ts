import type { Figure } from '../types'

/* Position 01 / 05 — Frontend Developer, OptimumTek / Cybernetic Labs (06/2021 – 04/2022).
   Source lines: "Built responsive UI with Vue 2/3, Nuxt and SCSS" and
   "Integrated real-time features over Socket.IO and worked in a Storybook component system".
   The source names no component, page or event, so the parts stay generic ("Components", "Page", "Server"). */
const figure: Figure = {
  size: 'card',
  title: {
    en: 'Responsive pages built from Storybook components, with real-time features over Socket.IO.',
    ar: 'صفحات متجاوبة مبنية من مكوّنات [[Storybook]]، مع ميزات تعمل في الوقت الفعلي عبر [[Socket.IO]].',
  },
  alt: {
    en: 'Diagram. Components are kept in a Storybook component system. From them a responsive interface is built with Vue 2/3, Nuxt and SCSS: one page on a wide screen and the same page on a phone. The real-time features of that interface are joined to a server over Socket.IO, in both directions.',
    ar: 'مخطط. المكوّنات محفوظة في نظام مكوّنات [[Storybook]]. تُبنى منها واجهة متجاوبة باستخدام [[Vue 2/3]] و[[Nuxt]] و[[SCSS]]: صفحة واحدة على شاشة عريضة، والصفحة نفسها على هاتف. وتتصل ميزات الوقت الفعلي في تلك الواجهة بخادم عبر [[Socket.IO]] في الاتجاهين.',
  },
  grid: { cols: 12, rows: 11 },
  narrow: { cols: 7, rows: 15 },
  groups: [
    { id: 'sb', at: [1, 1, 7, 3], n: [1, 1, 7, 3], s: 1, label: { en: 'Storybook component system', ar: 'نظام مكوّنات [[Storybook]]' } },
    { id: 'ui', at: [1, 6, 7, 6], n: [1, 6, 7, 6], s: 2, label: { en: 'responsive UI', ar: 'واجهة متجاوبة' } },
  ],
  nodes: [
    { id: 'comp', icon: 'component', kind: 'stack', at: [2, 2, 5, 2], n: [2, 2, 5, 2], s: 1, label: { en: 'Components', ar: 'المكوّنات' } },
    { id: 'page', kind: 'win', tone: 'soft', at: [1, 7, 4, 3], n: [1, 7, 4, 3], s: 2, label: { en: 'Page', ar: 'صفحة' }, sub: { en: 'wide screen', ar: 'شاشة عريضة' } },
    { id: 'ph', kind: 'phone', tone: 'soft', at: [5, 7, 3, 3], n: [5, 7, 3, 3], s: 2, label: { en: 'Same page', ar: 'الصفحة نفسها' }, sub: { en: 'narrow screen', ar: 'شاشة ضيقة' } },
    { id: 'rt', icon: 'zap', tone: 'accent', at: [1, 10, 7, 2], n: [1, 10, 7, 2], s: 3, label: { en: 'Real-time features', ar: 'ميزات الوقت الفعلي' } },
    { id: 'srv', icon: 'server', tone: 'mute', at: [10, 10, 3, 2], n: [2, 14, 5, 2], s: 3, label: { en: 'Server', ar: 'الخادم' } },
  ],
  edges: [
    { from: 'comp', to: 'ui', s: 2, r: 'v', label: { en: 'Vue 2/3 · Nuxt · SCSS', ar: '[[Vue 2/3 · Nuxt · SCSS]]' } },
    { from: 'srv', to: 'rt', s: 3, tone: 'accent', ends: 'both', label: 'Socket.IO' },
  ],
  steps: [
    {
      title: { en: 'I worked in a component system', ar: 'عملتُ ضمن نظام مكوّنات' },
      body: {
        en: 'At OptimumTek I worked in a {{sb|Storybook component system}}. {{comp|Components}} are kept there on their own, each one a piece of interface ready to be used in a page.',
        ar: 'في [[OptimumTek]] عملتُ ضمن {{sb|نظام مكوّنات [[Storybook]]}}. تُحفَظ فيه {{comp|المكوّنات}} كلٌّ على حدة، وكل مكوّن جزء من الواجهة جاهز للاستخدام في صفحة.',
      },
    },
    {
      title: { en: 'Responsive pages from those components', ar: 'صفحات متجاوبة من تلك المكوّنات' },
      body: {
        en: 'From them I built responsive UI with Vue 2/3, Nuxt and SCSS. {{page|One page}} fits a wide screen, and {{ph|the same page}} fits a phone.',
        ar: 'بنيتُ منها واجهة متجاوبة باستخدام [[Vue 2/3]] و[[Nuxt]] و[[SCSS]]. {{page|صفحة واحدة}} تلائم الشاشة العريضة، و{{ph|الصفحة نفسها}} تلائم الهاتف.',
      },
    },
    {
      title: { en: 'Socket.IO kept the page live', ar: '[[Socket.IO]] أبقى الصفحة حيّة' },
      body: {
        en: 'I integrated {{rt|real-time features}} over Socket.IO: a connection that stays open between the page and {{srv|the server}} and carries messages both ways, so the page changes as things happen.',
        ar: 'دمجتُ {{rt|ميزات الوقت الفعلي}} عبر [[Socket.IO]]: اتصال يبقى مفتوحًا بين الصفحة و{{srv|الخادم}} وينقل الرسائل في الاتجاهين، فتتغيّر الصفحة لحظة وقوع التغيير.',
      },
    },
  ],
}

export default figure
