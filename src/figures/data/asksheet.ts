import type { Figure } from '../types'

/* Lab — AskSheet. Facts from docs/superpowers/specs/2026-08-01-asksheet-design.md:
   the file is parsed and queried locally by DuckDB-WASM; only the schema and the question (plus up to five sample
   values per column, none in strict mode) go to the LLM; it returns strict JSON { sql, chart?, narration }. */
const figure: Figure = {
  size: 'mini',
  title: {
    en: 'The question leaves the browser. The data does not.',
    ar: 'السؤال يغادر المتصفح. البيانات لا تغادره.',
  },
  alt: {
    en: 'Diagram. Inside the browser, a spreadsheet is loaded into DuckDB-WASM. Only the question and the column names go to a language model, which returns SQL and a chart spec. DuckDB runs the SQL locally and the chart is drawn in the browser.',
    ar: 'مخطط. داخل المتصفح يُحمَّل جدول البيانات في [[DuckDB-WASM]]. لا يذهب إلى النموذج اللغوي سوى السؤال وأسماء الأعمدة، فيعيد استعلام [[SQL]] ومواصفة رسم. ينفّذ [[DuckDB]] الاستعلام محليًا ويُرسَم المخطط في المتصفح.',
  },
  grid: { cols: 12, rows: 9 },
  narrow: { cols: 7, rows: 12 },
  groups: [
    { id: 'browser', at: [1, 1, 8, 9], n: [1, 1, 4, 12], s: 1, label: { en: 'your browser', ar: 'متصفحك' } },
  ],
  nodes: [
    { id: 'csv', icon: 'table-2', kind: 'doc', at: [1, 5, 3, 2], n: [1, 5, 4, 2], s: 1, label: { en: 'Spreadsheet', ar: 'جدول بيانات' }, sub: 'CSV' },
    { id: 'duck', kind: 'db', tone: 'soft', at: [5, 5, 3, 2], n: [1, 8, 4, 2], s: 1, label: 'DuckDB', sub: 'WASM' },
    { id: 'q', icon: 'message-circle-question', kind: 'pill', at: [1, 2, 4, 2], n: [1, 2, 4, 2], s: 2, label: { en: 'Your question', ar: 'سؤالك' } },
    { id: 'llm', icon: 'brain-circuit', tone: 'ink', at: [10, 2, 3, 5], n: [6, 2, 2, 8], s: 2, label: 'LLM', sub: { en: 'writes SQL', ar: 'يكتب [[SQL]]' } },
    { id: 'chart', icon: 'chart-column', tone: 'accent', at: [5, 8, 3, 2], n: [1, 11, 4, 2], s: 3, label: { en: 'Answer', ar: 'الإجابة' }, sub: { en: 'table + chart', ar: 'جدول + رسم' } },
  ],
  edges: [
    { from: 'csv', to: 'duck', s: 1 },
    { from: 'q', to: 'llm', s: 2, r: 'h', nl: false, label: { en: 'question + columns', ar: 'السؤال + الأعمدة' } },
    { from: 'llm', to: 'duck', s: 2, tone: 'ink', r: 'h', nl: false, label: 'SQL' },
    { from: 'duck', to: 'chart', s: 3, tone: 'accent' },
  ],
  steps: [
    {
      title: { en: 'The file stays in the browser', ar: 'الملف يبقى في المتصفح' },
      body: {
        en: 'The {{csv|spreadsheet}} is parsed into {{duck|DuckDB-WASM}}, a database running inside the page.',
        ar: 'يُحلَّل {{csv|جدول البيانات}} داخل {{duck|[[DuckDB-WASM]]}}، قاعدة بيانات تعمل داخل الصفحة نفسها.',
      },
    },
    {
      title: { en: 'Only the question travels', ar: 'السؤال وحده يسافر' },
      body: {
        en: 'The {{q|question}} and the column names go to the {{llm|LLM}}, which sends back SQL and a chart spec. The rows are never sent.',
        ar: 'يذهب {{q|السؤال}} وأسماء الأعمدة إلى {{llm|النموذج اللغوي}}، فيعيد استعلام [[SQL]] ومواصفة رسم. أما الصفوف فلا تُرسَل أبدًا.',
      },
    },
    {
      title: { en: 'The query runs locally', ar: 'الاستعلام يُنفَّذ محليًا' },
      body: {
        en: 'DuckDB runs that SQL on your machine and the {{chart|answer}} is drawn in the browser, with the query shown.',
        ar: 'ينفّذ [[DuckDB]] ذلك الاستعلام على جهازك وتُرسَم {{chart|الإجابة}} في المتصفح، مع عرض الاستعلام.',
      },
    },
  ],
}

export default figure
