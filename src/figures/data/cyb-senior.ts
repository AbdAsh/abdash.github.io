import type { Figure } from '../types'

/* Position 04 / 05 — Senior Software Engineer, Cybernetic Labs (02/2024 – 03/2026, promoted into this role).
   Source lines: "Architected an agentic AI system for automated business plan creation: LLM-powered multi-agent pipelines with enforced JSON schema output" ·
   "Designed and deployed RAG pipelines backed by vector databases for contextual retrieval and document segmentation" ·
   "Built AI agents for document editing, refinement and template extraction; orchestrated the workflows end to end with n8n and MCP servers" ·
   "Built secure web interfaces talking to the AI systems over authenticated webhooks, deployed in Docker behind Nginx".
   A layered map of the system (the project figure `bizplan` draws the same system as a pipeline). */
const figure: Figure = {
  size: 'card',
  title: {
    en: 'The agentic system I architected, from the interface down to the retrieval layer.',
    ar: 'النظام الوكيلي الذي صمّمتُ بنيته، من الواجهة حتى طبقة الاسترجاع.',
  },
  alt: {
    en: 'Layered diagram. At the top a web interface sends requests over authenticated webhooks. In the middle, agents orchestrated with n8n and MCP servers pass every result through an enforced JSON schema before it becomes structured output. At the bottom, documents are cut into segments and stored in a vector database that gives the agents their context. The whole system runs in Docker behind Nginx.',
    ar: 'مخطط من طبقات. في الأعلى واجهة ويب ترسل الطلبات عبر [[webhooks]] موثَّقة. في الوسط وكلاء يُنسَّق عملهم عبر [[n8n]] وخوادم [[MCP]]، وتمرّ كل نتيجة بمخطط [[JSON]] مفروض قبل أن تصير مخرجات منظَّمة. في الأسفل تُقطَّع المستندات إلى مقاطع وتُخزَّن في قاعدة بيانات متجهية تمدّ الوكلاء بالسياق. ويعمل النظام كله في [[Docker]] خلف [[Nginx]].',
  },
  grid: { cols: 12, rows: 12 },
  narrow: { cols: 7, rows: 19 },
  groups: [
    { id: 'docker', tone: 'frame', at: [1, 1, 12, 12], n: [1, 1, 7, 19], s: 4, lb: 'e', label: { en: 'Docker, behind Nginx', ar: '[[Docker]] خلف [[Nginx]]' } },
    { id: 'orch', tone: 'frame', at: [1, 5, 12, 4], n: [1, 6, 7, 7], s: 3, lb: 'be', label: { en: 'orchestrated with n8n + MCP servers', ar: 'تنسيق عبر [[n8n]] وخوادم [[MCP]]' } },
  ],
  nodes: [
    { id: 'web', kind: 'win', at: [1, 2, 4, 2], n: [1, 2, 7, 2], s: 4, label: { en: 'Web interface', ar: 'واجهة ويب' } },
    { id: 'agents', icon: 'bot', kind: 'stack', tone: 'ink', at: [1, 6, 4, 2], n: [1, 7, 3, 2], s: 1, label: { en: 'Agents', ar: 'الوكلاء' }, sub: { en: 'multi-agent', ar: 'متعدد الوكلاء' } },
    { id: 'schema', icon: 'braces', kind: 'gate', tone: 'thread', at: [6, 6, 3, 2], n: [5, 7, 3, 2], s: 1, label: { en: 'JSON schema', ar: 'مخطط [[JSON]]' }, sub: { en: 'enforced', ar: 'مفروض' } },
    { id: 'out', icon: 'file-check', tone: 'accent', at: [10, 6, 3, 2], n: [5, 10, 3, 2], s: 1, label: { en: 'Structured output', ar: 'مخرجات منظَّمة' } },
    { id: 'docs', icon: 'files', kind: 'doc', at: [1, 10, 3, 2], n: [5, 17, 3, 2], s: 2, label: { en: 'Documents', ar: 'المستندات' } },
    { id: 'seg', kind: 'stack', tone: 'soft', at: [5, 10, 3, 2], n: [5, 14, 3, 2], s: 2, label: { en: 'Segments', ar: 'مقاطع' } },
    { id: 'vdb', kind: 'db', tone: 'soft', at: [9, 10, 4, 2], n: [1, 14, 3, 2], s: 2, label: { en: 'Vector database', ar: 'قاعدة بيانات متجهية' } },
  ],
  edges: [
    { from: 'agents', to: 'schema', s: 1, tone: 'ink' },
    { from: 'schema', to: 'out', s: 1, tone: 'accent' },
    { from: 'docs', to: 'seg', s: 2 },
    { from: 'seg', to: 'vdb', s: 2 },
    { from: 'vdb', to: 'agents', s: 2, r: 'v', label: { en: 'context', ar: 'سياق' } },
    { from: 'web', to: 'agents', s: 4, r: 'v', tone: 'thread', lo: [0, -7], label: { en: 'authenticated webhooks', ar: '[[webhooks]] موثَّقة' } },
    { from: 'out', to: 'web', s: 4, r: 'vh', n: false, label: { en: 'result', ar: 'نتيجة' } },
  ],
  steps: [
    {
      title: { en: 'Agents that must answer in a schema', ar: 'وكلاء مُلزَمون بمخطط' },
      body: {
        en: 'I architected an agentic AI system for automated business plan creation. LLM-powered {{agents|agents}} work in a pipeline, and every result has to pass an {{schema|enforced JSON schema}} before it counts as {{out|output}}.',
        ar: 'صمّمتُ بنية نظام وكيلي لإعداد خطط الأعمال آليًا. يعمل {{agents|وكلاء}} مدعومون بنماذج [[LLM]] ضمن مسار معالجة، ولا تُحسب أي نتيجة ضمن {{out|المخرجات}} إلا بعد أن تجتاز {{schema|مخطط [[JSON]] مفروضًا}}.',
      },
    },
    {
      title: { en: 'Retrieval behind the agents', ar: 'استرجاع خلف الوكلاء' },
      body: {
        en: 'I designed and deployed the RAG pipelines: {{docs|documents}} are cut into {{seg|segments}} and stored in a {{vdb|vector database}}, so the agents receive the passages that fit the task as context.',
        ar: 'صمّمتُ مسارات [[RAG]] ونشرتُها: تُقطَّع {{docs|المستندات}} إلى {{seg|مقاطع}} وتُخزَّن في {{vdb|قاعدة بيانات متجهية}}، فيصل إلى الوكلاء سياقٌ من المقاطع المناسبة للمهمة.',
      },
    },
    {
      title: { en: 'Orchestrated end to end', ar: 'تنسيق من البداية إلى النهاية' },
      body: {
        en: 'The agents for document editing, refinement and template extraction run as workflows that I {{orch|orchestrated with n8n and MCP servers}}.',
        ar: 'وكلاء تحرير المستندات وتنقيحها واستخراج القوالب يعملون كمسارات عمل {{orch|نسّقتُها عبر [[n8n]] وخوادم [[MCP]]}}.',
      },
    },
    {
      title: { en: 'A secure way in', ar: 'مدخل آمن' },
      body: {
        en: 'People reach the system through a {{web|web interface}} I built. It talks to the AI over authenticated webhooks, and the whole system is {{docker|deployed in Docker behind Nginx}}.',
        ar: 'يصل الناس إلى النظام عبر {{web|واجهة ويب}} بنيتُها، تخاطب الذكاء الاصطناعي عبر [[webhooks]] موثَّقة، والنظام كله {{docker|منشور في [[Docker]] خلف [[Nginx]]}}.',
      },
    },
  ],
}

export default figure
