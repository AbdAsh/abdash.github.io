import type { Figure } from '../types'

/* Lab — RAG Lab. Facts from docs/superpowers/specs/2026-08-01-raglab-design.md: chunkers run in the browser (fixed-size, sentence-window, recursive);
   a gold answer is a span in the document and a retrieved chunk "hits" if it overlaps that span; configurations (chunker x size x overlap x model x k)
   run on the same question set; results are a ranked leaderboard, shareable as a permalink. Bars are schematic: no numbers. */
const figure: Figure = {
  size: 'mini',
  title: {
    en: 'The same questions, several retrieval set-ups, one ranked result.',
    ar: 'الأسئلة نفسها، عدة إعدادات للاسترجاع، ونتيجة واحدة مرتَّبة.',
  },
  alt: {
    en: 'Diagram. A document and a question set with marked answers go into three retrieval configurations that run side by side. Each gets a bar on a leaderboard, and the leaderboard can be shared as a permalink.',
    ar: 'مخطط. مستند ومجموعة أسئلة بإجابات معلَّمة يدخلان إلى ثلاثة إعدادات استرجاع تعمل جنبًا إلى جنب. يحصل كل إعداد على شريط في لوحة الترتيب، ويمكن مشاركة اللوحة برابط دائم.',
  },
  grid: { cols: 12, rows: 10 },
  narrow: { cols: 7, rows: 13 },
  groups: [
    { id: 'runs', tone: 'frame', at: [5, 1, 4, 7], n: [1, 4, 3, 7], s: 2, label: { en: 'configurations', ar: 'الإعدادات' } },
    { id: 'board', tone: 'soft', at: [10, 1, 3, 7], n: [5, 4, 3, 7], s: 3, label: { en: 'leaderboard', ar: 'لوحة الترتيب' } },
  ],
  nodes: [
    { id: 'doc', kind: 'doc', at: [1, 2, 3, 2], n: [1, 1, 3, 2], s: 1, label: { en: 'Document', ar: 'مستند' } },
    { id: 'qs', icon: 'list-checks', kind: 'pill', tone: 'thread', at: [1, 6, 3, 2], n: [5, 1, 3, 2], s: 1, label: { en: 'Questions', ar: 'أسئلة' }, sub: { en: 'answers marked', ar: 'بإجابات معلَّمة' } },
    { id: 'c1', at: [5, 2, 4, 2], n: [1, 5, 3, 2], s: 2, label: 'fixed-size' },
    { id: 'c2', at: [5, 4, 4, 2], n: [1, 7, 3, 2], s: 2, label: 'sentence-window' },
    { id: 'c3', at: [5, 6, 4, 2], n: [1, 9, 3, 2], s: 2, label: 'recursive' },
    { id: 'b1', kind: 'bar', tone: 'plain', f: 0.55, at: [10, 2, 3, 2], n: [5, 5, 3, 2], s: 3 },
    { id: 'b2', kind: 'bar', tone: 'accent', f: 1, at: [10, 4, 3, 2], n: [5, 7, 3, 2], s: 3, label: { en: 'best', ar: 'الأفضل' } },
    { id: 'b3', kind: 'bar', tone: 'plain', f: 0.85, at: [10, 6, 3, 2], n: [5, 9, 3, 2], s: 3 },
    { id: 'perma', icon: 'link', kind: 'pill', at: [10, 9, 3, 2], n: [5, 12, 3, 2], s: 3, label: { en: 'Permalink', ar: 'رابط دائم' } },
  ],
  edges: [
    { from: 'doc', to: 'runs', s: 2 },
    { from: 'qs', to: 'runs', s: 2, tone: 'thread', n: false },
    { from: 'qs', to: 'runs', s: 2, tone: 'thread', r: 'vz', w: false },
    { from: 'c1', to: 'b1', s: 3, ends: 'none' },
    { from: 'c2', to: 'b2', s: 3, ends: 'none', tone: 'accent' },
    { from: 'c3', to: 'b3', s: 3, ends: 'none' },
    { from: 'board', to: 'perma', s: 3, r: 'v' },
  ],
  steps: [
    {
      title: { en: 'A document and questions with known answers', ar: 'مستند وأسئلة إجاباتها معروفة' },
      body: {
        en: 'You bring a {{doc|document}} and a set of {{qs|questions}}. For each question the right passage is marked in the text, so a retrieval can be scored.',
        ar: 'تُحضر {{doc|مستندًا}} ومجموعة {{qs|أسئلة}}. ولكل سؤال يُعلَّم المقطع الصحيح في النص، فيصير تقييم الاسترجاع ممكنًا.',
      },
    },
    {
      title: { en: 'Every set-up answers the same questions', ar: 'كل إعداد يجيب عن الأسئلة نفسها' },
      body: {
        en: 'Chunking strategy, chunk size, overlap and embedding model are combined into {{runs|configurations}}, and each one retrieves for the same questions.',
        ar: 'تُجمَع استراتيجية التقطيع وحجم المقطع والتداخل ونموذج التضمين في {{runs|إعدادات}}، ويسترجع كل إعداد للأسئلة نفسها.',
      },
    },
    {
      title: { en: 'Measured side by side, then shared', ar: 'قياس جنبًا إلى جنب ثم مشاركة' },
      body: {
        en: 'Each configuration is scored on how often it retrieved the marked passage. The {{board|leaderboard}} ranks them and can be shared as a {{perma|permalink}}.',
        ar: 'يُقيَّم كل إعداد بعدد المرات التي استرجع فيها المقطع المعلَّم. ترتّبها {{board|لوحة الترتيب}} ويمكن مشاركتها {{perma|برابط دائم}}.',
      },
    },
  ],
}

export default figure
