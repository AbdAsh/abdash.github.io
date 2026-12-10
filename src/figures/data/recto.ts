import type { Figure } from '../types'

/* Lab — Recto. Site copy (content.md): "Multi-document notebooks where every answer names the document it came from."
   "Built as an open book, and mirrored when the book reads right-to-left." Tags: pgvector · citations · streaming.
   Facts from docs/superpowers/specs/2026-08-01-recto-design.md:
   "Sources on the verso, conversation on the recto, a real gutter between them."
   "Extract and chunk client-side ... The function embeds the batch ... and inserts."  (recto.chunks: content · page · embedding)
   "Chat. Question -> embed -> match_chunks(notebook) top-8 -> streamed answer over the \f protocol."
   "Citations carry (document name, page) so cross-document answers stay attributable."
   Left out on purpose: audio overviews (phase 2), OCR and right-to-left rendering (phase 3). */
const figure: Figure = {
  size: 'mini',
  title: {
    en: 'Every answer points back to the document and page it came from.',
    ar: 'كل إجابة تشير إلى المستند والصفحة اللذين جاءت منهما.',
  },
  alt: {
    en: 'Diagram laid out as an open book. On the sources page, two documents are split into chunks that are stored with their embeddings in pgvector. On the conversation page, a question is matched against the store and the eight closest chunks go to a language model, which streams the answer. From the answer, a citation with the document name and page leads back to one of the documents.',
    ar: 'مخطط على هيئة كتاب مفتوح. في صفحة المصادر مستندان يُقطَّعان إلى مقاطع تُحفظ مع تضميناتها في [[pgvector]]. في صفحة المحادثة سؤال يُطابَق مع المخزن، فتذهب أقرب ثمانية مقاطع إلى النموذج اللغوي الذي يبثّ الإجابة. ومن الإجابة يعود استشهاد يحمل اسم المستند ورقم الصفحة إلى أحد المستندين.',
  },
  grid: { cols: 14, rows: 10 },
  narrow: { cols: 7, rows: 14 },
  groups: [
    { id: 'verso', at: [1, 1, 4, 10], n: [1, 1, 7, 3], s: 1, label: { en: 'verso · sources', ar: 'صفحة المصادر' } },
    { id: 'recto', at: [11, 1, 4, 10], n: [5, 4, 3, 11], s: 1, label: { en: 'recto · conversation', ar: 'صفحة المحادثة' } },
  ],
  nodes: [
    { id: 'd1', kind: 'doc', at: [1, 2, 4, 2], n: [1, 2, 3, 2], s: 1, label: { en: 'Document A', ar: 'المستند أ' } },
    { id: 'd2', kind: 'doc', at: [1, 5, 4, 2], n: [5, 2, 3, 2], s: 1, label: { en: 'Document B', ar: 'المستند ب' } },
    { id: 'vec', kind: 'db', tone: 'soft', at: [6, 2, 4, 2], n: [1, 5, 3, 2], s: 1, label: 'pgvector', sub: { en: 'embeddings', ar: 'تضمينات' } },
    { id: 'q', icon: 'message-circle-question', kind: 'pill', at: [11, 2, 4, 2], n: [5, 5, 3, 2], s: 2, label: { en: 'Your question', ar: 'سؤالك' } },
    { id: 'llm', icon: 'brain-circuit', tone: 'ink', at: [6, 6, 4, 2], n: [1, 9, 3, 2], s: 2, label: 'LLM', sub: { en: 'generation', ar: 'توليد' } },
    { id: 'ans', icon: 'message-square-text', tone: 'accent', at: [11, 6, 4, 2], n: [5, 9, 3, 2], s: 3, label: { en: 'Answer', ar: 'الإجابة' }, sub: { en: 'streamed', ar: 'بثّ مباشر' } },
    { id: 'cite', kind: 'check', tone: 'thread', at: [6, 9, 4, 2], n: [5, 12, 3, 2], s: 3, label: { en: 'Document B + page', ar: 'المستند ب + الصفحة' } },
  ],
  edges: [
    { from: 'verso', to: 'vec', s: 1 },
    { from: 'q', to: 'vec', s: 2, r: 'h' },
    { from: 'vec', to: 'llm', s: 2, r: 'v', tone: 'accent', label: { en: 'top 8 chunks', ar: 'أقرب 8 مقاطع' } },
    { from: 'llm', to: 'ans', s: 3, r: 'h', tone: 'accent' },
    { from: 'ans', to: 'cite', s: 3, r: 'vh', tone: 'thread', n: false },
    { from: 'ans', to: 'cite', s: 3, r: 'v', tone: 'thread', w: false },
    { from: 'cite', to: 'd2', s: 3, r: 'hv', tone: 'thread', n: false },
  ],
  steps: [
    {
      title: { en: 'Documents become searchable passages', ar: 'المستندات تصير مقاطع قابلة للبحث' },
      body: {
        en: 'A notebook opens like a book: sources on the {{verso|verso}}, conversation on the {{recto|recto}}. Each document is split into chunks that keep their document and page, stored with their embeddings in {{vec|pgvector}}.',
        ar: 'يُفتح الدفتر ككتاب: المصادر في {{verso|صفحة}} والمحادثة في {{recto|الصفحة المقابلة}}. يُقطَّع كل مستند إلى مقاطع تحتفظ باسم مستندها ورقم صفحتها، وتُحفظ مع تضميناتها في {{vec|[[pgvector]]}}.',
      },
    },
    {
      title: { en: 'A question finds the closest passages', ar: 'السؤال يجد أقرب المقاطع' },
      body: {
        en: 'The {{q|question}} is embedded the same way and matched against that notebook only. The eight closest chunks, from any of its documents, go to the {{llm|LLM}}.',
        ar: 'يُحوَّل {{q|السؤال}} إلى تضمين بالطريقة نفسها ويُطابَق مع مقاطع ذلك الدفتر وحده. فتذهب أقرب ثمانية مقاطع، من أيٍّ من مستنداته، إلى {{llm|النموذج اللغوي}}.',
      },
    },
    {
      title: { en: 'The answer names its sources', ar: 'الإجابة تسمّي مصادرها' },
      body: {
        en: 'The {{ans|answer}} streams back, and every {{cite|citation}} carries the document name and the page. An answer drawn from several documents stays attributable.',
        ar: 'تصل {{ans|الإجابة}} بثًّا مباشرًا، ويحمل كل {{cite|استشهاد}} اسم المستند ورقم الصفحة. فتبقى الإجابة المأخوذة من عدة مستندات منسوبة إلى مصادرها.',
      },
    },
  ],
}

export default figure
