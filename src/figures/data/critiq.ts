import type { Figure } from '../types'

/* Lab — Critiq. Facts from docs/superpowers/specs/2026-08-01-critiq-design.md: the page is fetched and parsed into a digest
   (title, description, headings, links, JSON-LD, main text …); deterministic checks run over the digest; an LLM reads the digest and
   the main text and returns strict JSON findings; findings are merged ("checks win on mechanics") and stored as a report with a slug URL. */
const figure: Figure = {
  size: 'mini',
  title: {
    en: 'A page is reduced to a digest, read twice, and returned as one report.',
    ar: 'تُختزل الصفحة إلى خلاصة، تُقرأ مرتين، ثم تعود تقريرًا واحدًا.',
  },
  alt: {
    en: 'Diagram. A URL is fetched and reduced to a digest. Deterministic checks and a language model both read the digest. Their findings are merged into one graded report with a permalink.',
    ar: 'مخطط. يُجلب الرابط ويُختزل إلى خلاصة. تقرأ الخلاصةَ فحوصٌ حتمية ونموذج لغوي معًا، ثم تُدمج نتائجهما في تقرير واحد مُقيَّم له رابط دائم.',
  },
  grid: { cols: 12, rows: 8 },
  narrow: { cols: 7, rows: 11 },
  nodes: [
    { id: 'url', icon: 'link', kind: 'pill', at: [1, 1, 3, 2], n: [1, 1, 3, 2], s: 1, label: { en: 'A URL', ar: 'رابط' } },
    { id: 'digest', kind: 'doc', tone: 'soft', at: [5, 1, 4, 2], n: [5, 1, 3, 2], s: 1, label: { en: 'Digest', ar: 'خلاصة' }, sub: { en: 'what it says', ar: 'ما تقوله' } },
    { id: 'checks', icon: 'list-checks', kind: 'gate', tone: 'plain', at: [1, 4, 4, 2], n: [1, 4, 3, 2], s: 2, label: { en: 'Checks', ar: 'فحوص' }, sub: { en: 'deterministic', ar: 'حتمية' } },
    { id: 'llm', icon: 'brain-circuit', tone: 'ink', at: [9, 4, 4, 2], n: [5, 4, 3, 2], s: 2, label: 'LLM', sub: { en: 'strict JSON', ar: '[[JSON]] صارم' } },
    { id: 'report', icon: 'clipboard-list', tone: 'accent', at: [5, 7, 4, 2], n: [2, 7, 5, 2], s: 3, label: { en: 'Report', ar: 'تقرير' }, sub: { en: 'graded findings', ar: 'نتائج مُقيَّمة' } },
    { id: 'perma', icon: 'link', kind: 'pill', at: [10, 7, 3, 2], n: [2, 10, 5, 2], s: 3, label: { en: 'Permalink', ar: 'رابط دائم' } },
  ],
  edges: [
    { from: 'url', to: 'digest', s: 1 },
    { from: 'digest', to: 'checks', s: 2, r: 'vz' },
    { from: 'digest', to: 'llm', s: 2, r: 'vz' },
    { from: 'checks', to: 'report', s: 3, r: 'vz', tone: 'accent' },
    { from: 'llm', to: 'report', s: 3, r: 'vz', tone: 'accent' },
    { from: 'report', to: 'perma', s: 3 },
  ],
  steps: [
    {
      title: { en: 'Fetch the page, keep what matters', ar: 'جلب الصفحة والإبقاء على المهم' },
      body: {
        en: 'Critiq fetches the {{url|URL}} and reduces the page to a {{digest|digest}}: title, description, headings, links, structured data and the main text.',
        ar: 'يجلب [[Critiq]] {{url|الرابط}} ويختزل الصفحة إلى {{digest|خلاصة}}: العنوان والوصف والعناوين الفرعية والروابط والبيانات المنظَّمة والنص الرئيسي.',
      },
    },
    {
      title: { en: 'Two reviewers read the digest', ar: 'مراجعان يقرآن الخلاصة' },
      body: {
        en: '{{checks|Deterministic checks}} test the mechanics. An {{llm|LLM}} judges what rules cannot, such as whether the content fits its intent, and it must answer in strict JSON.',
        ar: '{{checks|فحوص حتمية}} تختبر الجوانب الآلية. و{{llm|نموذج لغوي}} يحكم على ما لا تبلغه القواعد، مثل مطابقة المحتوى لغرضه، وعليه أن يجيب بصيغة [[JSON]] صارمة.',
      },
    },
    {
      title: { en: 'One report with a permalink', ar: 'تقرير واحد برابط دائم' },
      body: {
        en: 'The findings are merged, with the checks winning on mechanics, into a graded {{report|report}} that has its own {{perma|permalink}}.',
        ar: 'تُدمج النتائج، وللفحوص الكلمة الفصل في الجوانب الآلية، في {{report|تقرير}} مُقيَّم له {{perma|رابط دائم}}.',
      },
    },
  ],
}

export default figure
