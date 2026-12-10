import type { Figure } from '../types'

/* Position 05 / 05 — Senior AI Fullstack Engineer, Apex Health (02/2026 – Present).
   Source lines: "Design and implement AI-driven automation across departments, with minimal disruption to running
   operations" and "Work cross-functionally to find operational pain points and deploy automation aimed at those specifically". */
const figure: Figure = {
  size: 'card',
  title: {
    en: 'Automation added beside a department that keeps running.',
    ar: 'أتمتة تُضاف بجانب قسم لا يتوقف عن العمل.',
  },
  alt: {
    en: 'Diagram. In one department, work comes in, passes a manual step and goes out. The manual step is marked as the pain point. An AI-driven automation is added on a path beside it. Another department gets automation aimed at its own pain point.',
    ar: 'مخطط. في أحد الأقسام يدخل العمل ويمرّ بخطوة يدوية ثم يخرج. تُعلَّم الخطوة اليدوية بوصفها موضع الألم. ثم تُضاف أتمتة مدعومة بالذكاء الاصطناعي في مسار بجانبها. ويحصل قسم آخر على أتمتة موجَّهة إلى موضع ألمه هو.',
  },
  grid: { cols: 12, rows: 11 },
  narrow: { cols: 7, rows: 14 },
  groups: [
    { id: 'gA', at: [1, 1, 12, 7], n: [1, 1, 7, 10], s: 1, label: { en: 'one department', ar: 'أحد الأقسام' } },
    { id: 'gB', at: [1, 9, 12, 3], n: [1, 12, 7, 3], s: 4, label: { en: 'another department', ar: 'قسم آخر' } },
  ],
  nodes: [
    { id: 'req', icon: 'inbox', at: [1, 2, 3, 2], n: [2, 2, 5, 2], s: 1, label: { en: 'Work comes in', ar: 'يدخل العمل' } },
    { id: 'man', icon: 'hand', at: [5, 2, 4, 2], n: [1, 5, 3, 2], s: 1, label: { en: 'Manual step', ar: 'خطوة يدوية' }, u: 1 },
    { id: 'out', icon: 'send', at: [10, 2, 3, 2], n: [2, 8, 5, 2], s: 1, label: { en: 'Work goes out', ar: 'يخرج العمل' } },
    { id: 'manP', icon: 'circle-alert', kind: 'box', tone: 'thread', at: [5, 2, 4, 2], n: [1, 5, 3, 2], s: 2, label: { en: 'Manual step', ar: 'خطوة يدوية' }, sub: { en: 'pain point', ar: 'موضع الألم' } },
    { id: 'auto', icon: 'sparkles', tone: 'accent', at: [5, 5, 4, 2], n: [5, 5, 3, 2], s: 3, label: { en: 'Automation', ar: 'أتمتة' }, sub: { en: 'AI-driven', ar: 'بالذكاء الاصطناعي' } },
    { id: 'pB', icon: 'circle-alert', kind: 'pill', tone: 'thread', at: [2, 10, 4, 2], n: [1, 13, 3, 2], s: 4, label: { en: 'its pain point', ar: 'موضع ألمه' } },
    { id: 'aB', icon: 'sparkles', kind: 'pill', tone: 'soft', at: [8, 10, 4, 2], n: [5, 13, 3, 2], s: 4, label: { en: 'its automation', ar: 'أتمتته' } },
  ],
  edges: [
    { from: 'req', to: 'man', s: 1, r: 'vz', w: false },
    { from: 'req', to: 'man', s: 1, n: false },
    { from: 'man', to: 'out', s: 1, r: 'vz', w: false },
    { from: 'man', to: 'out', s: 1, n: false },
    { from: 'req', to: 'auto', s: 3, tone: 'accent', r: 'vh', n: false },
    { from: 'auto', to: 'out', s: 3, tone: 'accent', r: 'hv', n: false },
    { from: 'req', to: 'auto', s: 3, tone: 'accent', r: 'vz', w: false },
    { from: 'auto', to: 'out', s: 3, tone: 'accent', r: 'vz', w: false },
    { from: 'pB', to: 'aB', s: 4, tone: 'accent' },
  ],
  steps: [
    {
      title: { en: 'The department keeps running', ar: 'القسم يواصل عمله' },
      body: {
        en: 'What I automate at Apex Health is already in use every day. {{req|Work comes in}}, passes a {{man|manual step}} and {{out|goes out}}. None of that can stop while I build.',
        ar: 'ما أؤتمته في [[Apex Health]] مستخدَم كل يوم أصلًا. {{req|يدخل العمل}} ويمرّ {{man|بخطوة يدوية}} ثم {{out|يخرج}}. ولا يصحّ أن يتوقف شيء من ذلك أثناء البناء.',
      },
    },
    {
      title: { en: 'Find the pain point with the team', ar: 'أحدّد موضع الألم مع الفريق' },
      body: {
        en: 'I work across functions to find the {{manP|operational pain point}}: the step that costs a team the most. That step is the target, not the whole process.',
        ar: 'أعمل مع مختلف الوظائف لتحديد {{manP|موضع الألم التشغيلي}}: الخطوة الأعلى كلفة على الفريق. تلك الخطوة هي الهدف، لا العملية كلها.',
      },
    },
    {
      title: { en: 'Add the automation beside it', ar: 'أضيف الأتمتة بجانبه' },
      body: {
        en: 'The {{auto|AI-driven automation}} is aimed at that step specifically and brought in alongside the existing route, so running operations are disturbed as little as possible.',
        ar: '{{auto|الأتمتة المدعومة بالذكاء الاصطناعي}} موجَّهة إلى تلك الخطوة تحديدًا وتدخل بمحاذاة المسار القائم، فلا تتأثر العمليات الجارية إلا بأقل قدر ممكن.',
      },
    },
    {
      title: { en: 'Repeat, department by department', ar: 'أكرّر ذلك قسمًا بعد قسم' },
      body: {
        en: 'Each department has a different pain point, so each one gets {{aB|automation aimed at its own}}.',
        ar: 'لكل قسم موضع ألم مختلف، ولذلك يحصل كل قسم على {{aB|أتمتة موجَّهة إليه}}.',
      },
    },
  ],
}

export default figure
