import type { Figure } from '../types'

/* Project — Microfrontend Code Generator (Frontend · Python, Mako, Microfrontends).
   Source line: "Automated frontend code generation using Microfrontends, Mako Templates, and Python to improve development speed and efficiency."
   The source does not say what the generator is given, so the input is only called "what to build". */
const figure: Figure = {
  size: 'mini',
  title: {
    en: 'Templates plus a script: the same structure, written by a program.',
    ar: 'قوالب وسكربت: البنية نفسها يكتبها برنامج.',
  },
  alt: {
    en: 'Diagram. Mako templates and a description of what to build go into a Python script, which writes several micro-frontends ready to compose.',
    ar: 'مخطط. قوالب [[Mako]] ووصف المطلوب بناؤه يدخلان إلى سكربت [[Python]]، فيكتب عدة واجهات مصغّرة جاهزة للتركيب.',
  },
  grid: { cols: 12, rows: 8 },
  narrow: { cols: 7, rows: 13 },
  groups: [
    { id: 'out', tone: 'soft', at: [9, 1, 4, 8], n: [1, 7, 7, 7], s: 3, label: { en: 'generated code', ar: 'الشيفرة المولَّدة' } },
  ],
  nodes: [
    { id: 'tpl', icon: 'file-code', kind: 'doc', at: [1, 2, 3, 2], n: [1, 1, 3, 2], s: 1, label: { en: 'Mako templates', ar: 'قوالب [[Mako]]' } },
    { id: 'what', icon: 'clipboard-list', kind: 'pill', at: [1, 6, 3, 2], n: [5, 1, 3, 2], s: 2, label: { en: 'What to build', ar: 'المطلوب بناؤه' } },
    { id: 'py', icon: 'square-terminal', tone: 'ink', at: [5, 4, 3, 2], n: [2, 4, 5, 2], s: 2, label: { en: 'Python script', ar: 'سكربت [[Python]]' } },
    { id: 'm1', kind: 'win', tone: 'soft', at: [9, 2, 4, 2], n: [1, 8, 7, 2], s: 3, label: { en: 'Micro-frontend', ar: 'واجهة مصغّرة' } },
    { id: 'm2', kind: 'win', tone: 'soft', at: [9, 4, 4, 2], n: [1, 10, 7, 2], s: 3, label: { en: 'Micro-frontend', ar: 'واجهة مصغّرة' } },
    { id: 'm3', kind: 'win', tone: 'soft', at: [9, 6, 4, 2], n: [1, 12, 7, 2], s: 3, label: { en: 'Micro-frontend', ar: 'واجهة مصغّرة' } },
  ],
  edges: [
    { from: 'tpl', to: 'py', s: 2, r: 'hv', n: false },
    { from: 'what', to: 'py', s: 2, r: 'hv', n: false },
    { from: 'tpl', to: 'py', s: 2, r: 'vz', w: false },
    { from: 'what', to: 'py', s: 2, r: 'vz', w: false },
    { from: 'py', to: 'out', s: 3, tone: 'accent' },
  ],
  steps: [
    {
      title: { en: 'Templates hold what repeats', ar: 'القوالب تحمل ما يتكرر' },
      body: {
        en: '{{tpl|Mako templates}} hold the structure that every micro-frontend shares.',
        ar: 'تحمل {{tpl|قوالب [[Mako]]}} البنية المشتركة بين كل الواجهات المصغّرة.',
      },
    },
    {
      title: { en: 'A Python script fills them', ar: 'سكربت [[Python]] يملؤها' },
      body: {
        en: 'A {{py|Python script}} takes {{what|what to build}} and fills the templates in.',
        ar: 'يأخذ {{py|سكربت [[Python]]}} {{what|المطلوب بناؤه}} ويملأ القوالب.',
      },
    },
    {
      title: { en: 'Micro-frontends come out', ar: 'تخرج واجهات مصغّرة' },
      body: {
        en: 'Out come {{m1|micro-frontends}}, generated the same way every time. That is where the gain in development speed comes from.',
        ar: 'تخرج {{m1|واجهات مصغّرة}} مولَّدة بالطريقة نفسها كل مرة، ومن هنا يأتي كسب السرعة في التطوير.',
      },
    },
  ],
}

export default figure
