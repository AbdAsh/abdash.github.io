import type { Figure } from '../types'

/* Project — AI Business Plan Generator (category: AI). Tech: LLMs, RAG, n8n, MCP, Webhooks.
   Source lines: "Full agentic AI system for automated business plan creation with document segmentation, RAG pipelines,
   and multi-agent orchestration via n8n."
   Details from the Cybernetic Labs role (02/2024 – 03/2026), as the brief allows:
   "Architected an agentic AI system for automated business plan creation: LLM-powered multi-agent pipelines with enforced JSON schema output" ·
   "Designed and deployed RAG pipelines backed by vector databases for contextual retrieval and document segmentation" ·
   "... orchestrated the workflows end to end with n8n and MCP servers" ·
   "Built secure web interfaces talking to the AI systems over authenticated webhooks, deployed in Docker behind Nginx". */
const figure: Figure = {
  size: 'card',
  title: {
    en: 'From documents to a business plan that has passed a schema.',
    ar: 'من المستندات إلى خطة عمل اجتازت فحص المخطط.',
  },
  alt: {
    en: 'Diagram of a pipeline in three lines. First line: documents are split into segments and stored in a vector database, which returns context. Second line: agents orchestrated with n8n and MCP servers use that context, and their output passes an enforced JSON schema to become the business plan. Third line: a web interface, deployed in Docker behind Nginx, sends requests and receives results through authenticated webhooks.',
    ar: 'مخطط لمسار معالجة في ثلاثة أسطر. السطر الأول: تُقطَّع المستندات إلى مقاطع وتُخزَّن في قاعدة بيانات متجهية تعيد السياق. السطر الثاني: وكلاء منسَّقون عبر [[n8n]] وخوادم [[MCP]] يستخدمون ذلك السياق، وتمرّ مخرجاتهم بمخطط [[JSON]] مفروض لتصير خطة العمل. السطر الثالث: واجهة ويب منشورة في [[Docker]] خلف [[Nginx]] ترسل الطلبات وتستقبل النتائج عبر [[webhooks]] موثَّقة.',
  },
  grid: { cols: 12, rows: 15 },
  narrow: { cols: 7, rows: 18 },
  groups: [
    { id: 'flow', at: [1, 7, 12, 4], n: [1, 7, 7, 7], s: 3, lb: 'e', label: { en: 'orchestrated with n8n · MCP', ar: 'تنسيق عبر [[n8n]] و[[MCP]]' } },
  ],
  nodes: [
    { id: 'docs', icon: 'files', kind: 'doc', at: [1, 1, 3, 2], n: [1, 1, 3, 2], s: 1, label: { en: 'Documents', ar: 'المستندات' } },
    { id: 'seg', kind: 'stack', tone: 'soft', at: [5, 1, 3, 2], n: [5, 1, 3, 2], s: 1, label: { en: 'Segments', ar: 'مقاطع' } },
    { id: 'vdb', kind: 'db', tone: 'soft', at: [9, 1, 4, 2], n: [5, 4, 3, 2], s: 2, label: { en: 'Vector database', ar: 'قاعدة بيانات متجهية' } },
    { id: 'ctx', icon: 'text-search', kind: 'pill', tone: 'soft', at: [1, 4, 3, 2], n: [1, 4, 3, 2], s: 2, label: { en: 'Context', ar: 'السياق' } },
    { id: 'agents', icon: 'bot', kind: 'stack', tone: 'ink', at: [1, 8, 3, 2], n: [1, 8, 3, 2], s: 3, label: { en: 'Agents', ar: 'الوكلاء' }, sub: { en: 'LLM-powered', ar: 'بنماذج [[LLM]]' } },
    { id: 'schema', icon: 'braces', kind: 'gate', tone: 'thread', at: [5, 8, 4, 2], n: [5, 8, 3, 2], s: 3, label: { en: 'JSON schema', ar: 'مخطط [[JSON]]' }, sub: { en: 'enforced', ar: 'مفروض' } },
    { id: 'plan', icon: 'file-check', kind: 'doc', tone: 'accent', at: [10, 8, 3, 2], n: [5, 11, 3, 2], s: 3, label: { en: 'Business plan', ar: 'خطة العمل' }, sub: { en: 'structured', ar: 'منظَّمة' } },
    { id: 'hook', icon: 'lock', kind: 'check', tone: 'thread', at: [1, 12, 12, 2], n: [1, 15, 7, 2], s: 4, label: { en: 'Authenticated webhooks', ar: '[[webhooks]] موثَّقة' } },
    { id: 'web', kind: 'win', at: [1, 14, 12, 2], n: [1, 17, 7, 2], s: 4, label: { en: 'Web interface', ar: 'واجهة ويب' }, sub: 'Docker · Nginx' },
  ],
  edges: [
    { from: 'docs', to: 'seg', s: 1 },
    { from: 'seg', to: 'vdb', s: 2 },
    { from: 'vdb', to: 'ctx', s: 2, r: 'vh', n: false, label: { en: 'retrieve', ar: 'استرجاع' } },
    { from: 'vdb', to: 'ctx', s: 2, r: 'h', w: false },
    { from: 'ctx', to: 'agents', s: 3, r: 'v' },
    { from: 'agents', to: 'schema', s: 3, tone: 'ink' },
    { from: 'schema', to: 'plan', s: 3, tone: 'accent' },
    { from: 'hook', to: 'agents', s: 4, r: 'v', tone: 'thread', label: { en: 'request', ar: 'طلب' } },
    { from: 'plan', to: 'hook', s: 4, r: 'v', tone: 'thread', label: { en: 'result', ar: 'نتيجة' } },
  ],
  steps: [
    {
      title: { en: 'Segment the documents', ar: 'تقطيع المستندات' },
      body: {
        en: 'The system I architected starts from {{docs|documents}}. It splits each one into {{seg|segments}}, so every later stage works with passages and not with whole files.',
        ar: 'يبدأ النظام الذي صمّمت بنيته من {{docs|المستندات}}. يقطّع كل مستند إلى {{seg|مقاطع}}، فتتعامل كل مرحلة لاحقة مع فقرات لا مع ملفات كاملة.',
      },
    },
    {
      title: { en: 'Retrieve from a vector database', ar: 'الاسترجاع من قاعدة بيانات متجهية' },
      body: {
        en: 'The segments are stored in a {{vdb|vector database}}. For each request, the segments that match it come back as {{ctx|context}}. This is the RAG pipeline: contextual retrieval over the segmented documents.',
        ar: 'تُخزَّن المقاطع في {{vdb|قاعدة بيانات متجهية}}. ومع كل طلب تعود المقاطع المطابقة له بوصفها {{ctx|السياق}}. هذا هو مسار [[RAG]]: استرجاع سياقي من المستندات المقطَّعة.',
      },
    },
    {
      title: { en: 'Agents with an enforced JSON schema', ar: 'وكلاء مع مخطط [[JSON]] مفروض' },
      body: {
        en: 'LLM-powered {{agents|agents}} take that context and write the plan, orchestrated end to end with n8n and MCP servers. Every output has to pass an enforced {{schema|JSON schema}} before it becomes part of the {{plan|business plan}}.',
        ar: 'يأخذ {{agents|الوكلاء}} المعتمدون على النماذج اللغوية ذلك السياق ويكتبون الخطة، بتنسيق كامل عبر [[n8n]] وخوادم [[MCP]]. وكل مخرج يجب أن يجتاز {{schema|مخطط [[JSON]] المفروض}} قبل أن يصير جزءًا من {{plan|خطة العمل}}.',
      },
    },
    {
      title: { en: 'A web interface over authenticated webhooks', ar: 'واجهة ويب عبر [[webhooks]] موثَّقة' },
      body: {
        en: 'People reach the system through a {{web|web interface}}. It sends requests and receives results over {{hook|authenticated webhooks}}, and it is deployed in Docker behind Nginx.',
        ar: 'يصل الناس إلى النظام عبر {{web|واجهة ويب}}. ترسل الطلبات وتستقبل النتائج عبر {{hook|[[webhooks]] موثَّقة}}، وهي منشورة في [[Docker]] خلف [[Nginx]].',
      },
    },
  ],
}

export default figure
