import type { Figure } from '../types'

/* Project — CourseFox, AI Learning Platform (AI · React Native, Supabase, AI Agents, MCP).
   Source line: "Mobile learning app with cooperating AI agents for content generation, flashcard creation, and knowledge retrieval via MCP tools."
   The source does not say how the agents hand work to each other, so they are joined without arrows. */
const figure: Figure = {
  size: 'card',
  title: {
    en: 'Three agents behind a phone app, reaching knowledge through MCP tools.',
    ar: 'ثلاثة وكلاء خلف تطبيق هاتف، يصلون إلى المعرفة عبر أدوات [[MCP]].',
  },
  alt: {
    en: 'Diagram. A React Native phone app with Supabase as its backend talks to three cooperating AI agents: content generation, flashcard creation and knowledge retrieval. The retrieval agent reaches knowledge through MCP tools.',
    ar: 'مخطط. تطبيق هاتف مبني بـ[[React Native]] وخلفه [[Supabase]] يخاطب ثلاثة وكلاء ذكاء اصطناعي متعاونين: توليد المحتوى، وإنشاء البطاقات التعليمية، واسترجاع المعرفة. ويصل وكيل الاسترجاع إلى المعرفة عبر أدوات [[MCP]].',
  },
  grid: { cols: 12, rows: 10 },
  narrow: { cols: 7, rows: 20 },
  groups: [
    { id: 'team', tone: 'frame', at: [5, 1, 4, 9], n: [1, 7, 7, 7], s: 2, label: { en: 'cooperating AI agents', ar: 'وكلاء متعاونون' } },
  ],
  nodes: [
    { id: 'app', kind: 'phone', tone: 'soft', at: [1, 4, 3, 4], n: [1, 1, 3, 5], s: 1, label: 'CourseFox', sub: 'React Native' },
    { id: 'supa', kind: 'db', at: [1, 9, 3, 2], n: [5, 2, 3, 3], s: 1, label: 'Supabase', sub: { en: 'backend', ar: 'الواجهة الخلفية' } },
    { id: 'a1', icon: 'pencil-line', tone: 'ink', at: [5, 2, 4, 2], n: [1, 8, 7, 2], s: 2, label: { en: 'Content generation', ar: 'توليد المحتوى' } },
    { id: 'a2', icon: 'square-stack', tone: 'ink', at: [5, 5, 4, 2], n: [1, 10, 7, 2], s: 2, label: { en: 'Flashcard creation', ar: 'إنشاء البطاقات' } },
    { id: 'a3', icon: 'search', tone: 'ink', at: [5, 8, 4, 2], n: [1, 12, 7, 2], s: 2, label: { en: 'Knowledge retrieval', ar: 'استرجاع المعرفة' } },
    { id: 'mcp', icon: 'plug', kind: 'gate', tone: 'soft', at: [10, 8, 3, 2], n: [2, 16, 5, 2], s: 3, label: { en: 'MCP tools', ar: 'أدوات [[MCP]]' } },
    { id: 'kb', icon: 'library-big', kind: 'stack', tone: 'accent', at: [10, 5, 3, 2], n: [2, 19, 5, 2], s: 3, label: { en: 'Knowledge', ar: 'المعرفة' } },
  ],
  edges: [
    { from: 'app', to: 'supa', s: 1, ends: 'both' },
    { from: 'app', to: 'team', s: 2, ends: 'both' },
    { from: 'a1', to: 'a2', s: 2, ends: 'none', tone: 'ink', n: false },
    { from: 'a2', to: 'a3', s: 2, ends: 'none', tone: 'ink', n: false },
    { from: 'a3', to: 'mcp', s: 3, tone: 'accent' },
    { from: 'mcp', to: 'kb', s: 3, tone: 'accent' },
  ],
  steps: [
    {
      title: { en: 'A learning app on the phone', ar: 'تطبيق تعلّم على الهاتف' },
      body: {
        en: 'CourseFox is a {{app|mobile learning app}} built with React Native, with {{supa|Supabase}} as its backend.',
        ar: '[[CourseFox]] {{app|تطبيق تعلّم للهاتف}} مبني بـ[[React Native]]، و{{supa|[[Supabase]]}} واجهته الخلفية.',
      },
    },
    {
      title: { en: 'Three agents, one job each', ar: 'ثلاثة وكلاء، لكلٍّ مهمة' },
      body: {
        en: 'Behind the app, AI agents cooperate: one handles {{a1|content generation}}, one {{a2|flashcard creation}} and one {{a3|knowledge retrieval}}.',
        ar: 'خلف التطبيق يتعاون وكلاء ذكاء اصطناعي: واحد يتولّى {{a1|توليد المحتوى}}، وآخر {{a2|إنشاء البطاقات التعليمية}}، وثالث {{a3|استرجاع المعرفة}}.',
      },
    },
    {
      title: { en: 'Knowledge through MCP tools', ar: 'المعرفة عبر أدوات [[MCP]]' },
      body: {
        en: 'The retrieval agent reaches {{kb|knowledge}} through {{mcp|MCP tools}}, so the agents work from retrieved material.',
        ar: 'يصل وكيل الاسترجاع إلى {{kb|المعرفة}} عبر {{mcp|أدوات [[MCP]]}}، فيعمل الوكلاء على مادة مسترجَعة.',
      },
    },
  ],
}

export default figure
