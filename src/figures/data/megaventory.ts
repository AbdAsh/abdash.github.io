import type { Figure } from '../types'

/* Position 02 / 05 — Web Developer (Erasmus+), Megaventory, Athens (05/2022 – 08/2022).
   Source lines: "Developed full-stack features in a production .NET environment" and
   "Profiled and optimised application performance using SQL Profiler and Stackify Prefix".
   The source does not say which part was slow or by how much it improved, so the bars of the trace
   are unnamed, carry no numbers, and only the longest one is marked. */
const figure: Figure = {
  size: 'card',
  title: {
    en: 'Two profilers rank requests and queries by time, and the slowest get the work.',
    ar: 'أداتان ترتّبان الطلبات والاستعلامات حسب الوقت، والأبطأ ينال التحسين.',
  },
  alt: {
    en: 'Diagram. A full-stack feature in a production .NET environment runs through the interface, the .NET application and the SQL database. Stackify Prefix lists each request by the time it took and SQL Profiler lists each query the same way, drawn as bars without numbers. The slowest request and the slowest query are marked, and the optimisation is aimed at them.',
    ar: 'مخطط. ميزة في بيئة إنتاج [[.NET]] تمرّ بالواجهة ثم بتطبيق [[.NET]] ثم بقاعدة بيانات [[SQL]]. يعرض [[Stackify Prefix]] كل طلب حسب الوقت الذي استغرقه، ويفعل [[SQL Profiler]] الأمر نفسه لكل استعلام، في أشرطة بلا أرقام. يُعلَّم أبطأ طلب وأبطأ استعلام، ويُوجَّه التحسين إليهما.',
  },
  grid: { cols: 16, rows: 15 },
  narrow: { cols: 7, rows: 19 },
  groups: [
    { id: 'env', at: [1, 1, 16, 3], n: [1, 1, 7, 6], s: 1, label: { en: 'production .NET environment', ar: 'بيئة إنتاج [[.NET]]' } },
    { id: 'req', at: [5, 8, 5, 5], n: [1, 12, 3, 5], s: 2, label: { en: 'requests, by time', ar: 'الطلبات حسب الوقت' } },
    { id: 'qry', at: [12, 8, 5, 5], n: [5, 12, 3, 5], s: 2, label: { en: 'queries, by time', ar: 'الاستعلامات حسب الوقت' } },
  ],
  nodes: [
    { id: 'ui', kind: 'win', at: [1, 2, 3, 2], n: [1, 2, 3, 2], s: 1, label: { en: 'Interface', ar: 'الواجهة' } },
    { id: 'app', icon: 'server', at: [5, 2, 5, 2], n: [1, 5, 3, 2], s: 1, label: { en: '.NET application', ar: 'تطبيق [[.NET]]' } },
    { id: 'db', kind: 'db', at: [12, 2, 5, 2], n: [5, 5, 3, 2], s: 1, label: { en: 'SQL database', ar: 'قاعدة بيانات [[SQL]]' } },
    { id: 'prefix', icon: 'activity', tone: 'soft', at: [5, 5, 5, 2], n: [1, 9, 3, 2], s: 2, label: 'Stackify Prefix' },
    { id: 'sqlp', icon: 'scan-search', tone: 'soft', at: [12, 5, 5, 2], n: [5, 9, 3, 2], s: 2, label: 'SQL Profiler' },
    { id: 'r1', kind: 'bar', at: [5, 9, 5, 1], n: [1, 13, 3, 1], s: 2, f: 0.5 },
    { id: 'rmax', kind: 'bar', at: [5, 10, 5, 1], n: [1, 14, 3, 1], s: 2, f: 1, u: 2 },
    { id: 'rslow', kind: 'bar', at: [5, 10, 5, 1], n: [1, 14, 3, 1], s: 3, f: 1, tone: 'thread', label: { en: 'slowest', ar: 'الأبطأ' } },
    { id: 'r3', kind: 'bar', at: [5, 11, 5, 1], n: [1, 15, 3, 1], s: 2, f: 0.3 },
    { id: 'q1', kind: 'bar', at: [12, 9, 5, 1], n: [5, 13, 3, 1], s: 2, f: 0.35 },
    { id: 'qmax', kind: 'bar', at: [12, 10, 5, 1], n: [5, 14, 3, 1], s: 2, f: 1, u: 2 },
    { id: 'qslow', kind: 'bar', at: [12, 10, 5, 1], n: [5, 14, 3, 1], s: 3, f: 1, tone: 'thread', label: { en: 'slowest', ar: 'الأبطأ' } },
    { id: 'q3', kind: 'bar', at: [12, 11, 5, 1], n: [5, 15, 3, 1], s: 2, f: 0.6 },
    { id: 'fix', icon: 'wrench', kind: 'pill', tone: 'accent', at: [7, 14, 8, 2], n: [2, 18, 5, 2], s: 3, label: { en: 'Optimise here', ar: 'التحسين هنا' } },
  ],
  edges: [
    { from: 'ui', to: 'app', s: 1 },
    { from: 'app', to: 'db', s: 1 },
    { from: 'app', to: 'prefix', s: 2, kind: 'dashed', tone: 'accent', r: 'v' },
    { from: 'db', to: 'sqlp', s: 2, kind: 'dashed', tone: 'accent', r: 'v' },
    { from: 'prefix', to: 'req', s: 2, tone: 'accent', r: 'v' },
    { from: 'sqlp', to: 'qry', s: 2, tone: 'accent', r: 'v' },
    { from: 'req', to: 'fix', s: 3, tone: 'accent', r: 'vz' },
    { from: 'qry', to: 'fix', s: 3, tone: 'accent', r: 'vz' },
  ],
  steps: [
    {
      title: { en: 'A feature runs through three parts', ar: 'الميزة تمرّ بثلاثة أجزاء' },
      body: {
        en: 'At Megaventory I developed full-stack features in a production .NET environment. Each one runs through {{ui|the interface}}, {{app|the .NET application}} and {{db|the SQL database}}.',
        ar: 'في [[Megaventory]] طوّرتُ ميزات تشمل الواجهتين الأمامية والخلفية في بيئة إنتاج [[.NET]]. تمرّ كل ميزة بـ{{ui|الواجهة}} ثم {{app|تطبيق [[.NET]]}} ثم {{db|قاعدة بيانات [[SQL]]}}.',
      },
    },
    {
      title: { en: 'Two profilers watch it run', ar: 'أداتان تراقبان التنفيذ' },
      body: {
        en: 'Before changing anything I profiled it. {{prefix|Stackify Prefix}} watches the application and lists each {{req|request}} with the time it took. {{sqlp|SQL Profiler}} does the same for each {{qry|query}} in the database.',
        ar: 'قبل أن أغيّر شيئًا حلّلتُ الأداء. يراقب {{prefix|[[Stackify Prefix]]}} التطبيق ويعرض كل {{req|طلب}} مع الوقت الذي استغرقه. ويفعل {{sqlp|[[SQL Profiler]]}} الأمر نفسه لكل {{qry|استعلام}} في قاعدة البيانات.',
      },
    },
    {
      title: { en: 'The slowest ones get the work', ar: 'العمل يذهب إلى الأبطأ' },
      body: {
        en: 'The {{rslow|slowest request}} and the {{qslow|slowest query}} stand out. That is where I aimed {{fix|the optimisation}}, so the effort went where the time was going and not into a guess.',
        ar: '{{rslow|أبطأ طلب}} و{{qslow|أبطأ استعلام}} يظهران بوضوح. إليهما وجّهتُ {{fix|التحسين}}، فذهب الجهد إلى حيث يذهب الوقت فعلًا لا إلى تخمين.',
      },
    },
  ],
}

export default figure
