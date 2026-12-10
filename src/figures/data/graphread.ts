import type { Figure } from '../types'

/* Lab — GraphRead. Facts from docs/superpowers/specs/2026-08-01-graphread-design.md: an LLM extracts entities and relations per chunk as strict JSON;
   every relation must carry a supporting quote that is a verbatim substring of its chunk, validated in the browser, and relations whose quote fails are dropped;
   entity types include person, organization, event; relations are verb phrases such as "works for" and "funded by"; the graph keeps the source passages. */
const figure: Figure = {
  size: 'mini',
  title: {
    en: 'A relation enters the graph only with the sentence that proves it.',
    ar: 'لا تدخل علاقة إلى المخطط إلا ومعها الجملة التي تثبتها.',
  },
  alt: {
    en: 'Diagram. A language model reads a document and proposes entities and relations. A check keeps only relations whose quote is found word for word in the text. The result is a graph of entities in which each edge leads back to its source sentence.',
    ar: 'مخطط. يقرأ نموذج لغوي مستندًا ويقترح كيانات وعلاقات. يُبقي فحصٌ على العلاقات التي يوجد اقتباسها حرفيًا في النص فقط. والنتيجة مخطط شبكي من الكيانات تقود كل حافة فيه إلى جملتها في المصدر.',
  },
  grid: { cols: 12, rows: 9 },
  narrow: { cols: 7, rows: 17 },
  groups: [
    { id: 'g', tone: 'soft', at: [6, 1, 7, 9], n: [1, 7, 7, 11], s: 3, label: { en: 'entity graph', ar: 'مخطط الكيانات' } },
  ],
  nodes: [
    { id: 'doc', kind: 'doc', at: [1, 1, 4, 2], n: [1, 1, 3, 2], s: 1, label: { en: 'Document', ar: 'مستند' } },
    { id: 'llm', icon: 'brain-circuit', tone: 'ink', at: [1, 4, 4, 2], n: [5, 1, 3, 2], s: 1, label: 'LLM', sub: { en: 'extraction', ar: 'استخراج' } },
    { id: 'gate', icon: 'search-check', kind: 'gate', tone: 'thread', at: [1, 7, 4, 2], n: [5, 4, 3, 2], s: 2, label: { en: 'Quote check', ar: 'فحص الاقتباس' }, sub: { en: 'word for word', ar: 'حرفيًّا' } },
    { id: 'e1', kind: 'dot', tone: 'accent', at: [6, 2, 2, 2], n: [1, 8, 3, 2], s: 3, label: { en: 'person', ar: 'شخص' }, lp: 't' },
    { id: 'e2', kind: 'dot', tone: 'ink', at: [11, 2, 2, 2], n: [5, 8, 3, 2], s: 3, label: { en: 'organization', ar: 'منظمة' }, lp: 't' },
    { id: 'e3', kind: 'dot', tone: 'soft', at: [11, 6, 2, 2], n: [5, 12, 3, 2], s: 3, label: { en: 'event', ar: 'حدث' } },
    { id: 'quote', icon: 'quote', kind: 'note', tone: 'thread', at: [7, 8, 5, 2], n: [2, 15, 5, 2], s: 3, label: { en: 'the sentence that said so', ar: 'الجملة التي قالت ذلك' } },
  ],
  edges: [
    { from: 'doc', to: 'llm', s: 1 },
    { from: 'llm', to: 'gate', s: 2, tone: 'thread' },
    { from: 'gate', to: 'g', s: 3, tone: 'accent' },
    { from: 'e1', to: 'e2', s: 3, r: 'h', id: 'rel', label: { en: 'works for', ar: 'يعمل لدى' } },
    { from: 'e3', to: 'e2', s: 3, r: 'v', label: { en: 'funded by', ar: 'بتمويل من' } },
    { from: '~rel', to: 'quote', s: 3, r: 'v', kind: 'dashed', tone: 'thread', ends: 'none' },
  ],
  steps: [
    {
      title: { en: 'The model proposes entities and relations', ar: 'النموذج يقترح كيانات وعلاقات' },
      body: {
        en: 'An {{llm|LLM}} reads the {{doc|document}} piece by piece and returns entities and the relations between them as strict JSON.',
        ar: 'يقرأ {{llm|نموذج لغوي}} {{doc|المستند}} جزءًا جزءًا ويعيد الكيانات والعلاقات بينها بصيغة [[JSON]] صارمة.',
      },
    },
    {
      title: { en: 'No quote, no relation', ar: 'لا علاقة بلا اقتباس' },
      body: {
        en: 'Every relation must carry a quote copied from the text. The {{gate|quote is checked}} against the document, and a relation whose quote is not found word for word is dropped.',
        ar: 'على كل علاقة أن تحمل اقتباسًا منقولًا من النص. {{gate|يُفحص الاقتباس}} مقابل المستند، وتُحذف كل علاقة لا يوجد اقتباسها حرفيًا.',
      },
    },
    {
      title: { en: 'A graph that shows its sources', ar: 'مخطط يُظهر مصادره' },
      body: {
        en: 'What survives is drawn as a graph of {{e1|entities}}. Click any edge and it shows {{quote|the sentence that justified it}}.',
        ar: 'ما يبقى يُرسم مخططًا شبكيًا من {{e1|الكيانات}}. انقر أي حافة فتُظهر {{quote|الجملة التي سوّغتها}}.',
      },
    },
  ],
}

export default figure
