import type { Figure } from '../types'

/* The voice agent on the site ("Interview my AI"). Facts from docs/superpowers/specs/2026-08-01-concierge-design.md and content.md:
   input is ElevenLabs' realtime transcription (since 2026-12-18; the browser's Web Speech API before), output is ElevenLabs' streaming voice (answers are shown in writing where it cannot be had); a language model answers with the dossier in context
   (the dossier is compiled from the CV and the site); turn-taking, barge-in and silence detection are implemented in the page; there is a typed fallback. */
const figure: Figure = {
  size: 'mini',
  title: {
    en: 'ElevenLabs hears and speaks. The model answers only from a dossier.',
    ar: '[[ElevenLabs]] يسمع وينطق. والنموذج يجيب من ملف واحد فقط.',
  },
  alt: {
    en: 'Diagram of a voice loop. You speak; ElevenLabs turns speech into text; a language model answers using only a dossier built from the CV and the site; an ElevenLabs voice speaks the answer. You can interrupt at any time, and there is a typed fallback.',
    ar: 'مخطط لحلقة صوتية. تتكلم، فيحوّل ElevenLabs الكلام إلى نص، ثم يجيب نموذج لغوي معتمدًا فقط على ملف مبني من السيرة الذاتية والموقع، وينطق صوت من ElevenLabs الإجابة. يمكنك المقاطعة في أي وقت، وهناك بديل كتابي.',
  },
  grid: { cols: 12, rows: 11 },
  narrow: { cols: 7, rows: 15 },
  groups: [
    { id: 'br', tone: 'frame', at: [4, 1, 5, 10], n: [1, 4, 4, 12], s: 1, label: { en: 'your browser', ar: 'متصفحك' } },
  ],
  nodes: [
    { id: 'you', kind: 'dot', tone: 'accent', at: [1, 4, 2, 3], n: [1, 1, 4, 2], s: 1, label: { en: 'You', ar: 'أنت' }, lp: 's', nlp: 't' },
    { id: 'ear', icon: 'mic', tone: 'soft', at: [4, 2, 5, 2], n: [1, 5, 4, 2], s: 1, label: { en: 'Listening', ar: 'استماع' }, sub: { en: 'speech to text', ar: 'الكلام إلى نص' } },
    { id: 'voice', icon: 'volume-2', tone: 'soft', at: [4, 7, 5, 2], n: [1, 11, 4, 2], s: 1, label: { en: 'Speaking', ar: 'نطق' }, sub: { en: 'natural voice', ar: 'صوت طبيعي' } },
    { id: 'brain', icon: 'brain-circuit', tone: 'ink', at: [10, 2, 3, 7], n: [6, 5, 2, 8], s: 2, label: 'LLM' },
    { id: 'dossier', kind: 'doc', at: [10, 10, 3, 2], n: [6, 14, 2, 2], s: 2, label: { en: 'Dossier', ar: 'الملف' }, sub: { en: 'CV + site', ar: 'سيرة + موقع' } },
    { id: 'turn', icon: 'hand', kind: 'check', tone: 'thread', at: [4, 4, 5, 2], n: [1, 8, 4, 2], s: 3, label: { en: 'Interrupt any time', ar: 'قاطِع متى شئت' } },
    { id: 'typed', icon: 'keyboard', kind: 'check', tone: 'thread', at: [4, 9, 5, 2], n: [1, 14, 4, 2], s: 3, label: { en: 'Typed fallback', ar: 'بديل كتابي' } },
  ],
  edges: [
    { from: 'you', to: 'ear', s: 1, r: 'vh', n: false },
    { from: 'you', to: 'ear', s: 1, r: 'v', w: false },
    { from: 'voice', to: 'you', s: 1, r: 'hv', n: false },
    { from: 'ear', to: 'brain', s: 2, tone: 'accent', r: 'h' },
    { from: 'brain', to: 'voice', s: 2, tone: 'accent', r: 'h' },
    { from: 'dossier', to: 'brain', s: 2, r: 'v' },
  ],
  steps: [
    {
      title: { en: 'ElevenLabs hears and speaks', ar: '[[ElevenLabs]] يسمع وينطق' },
      body: {
        en: '{{br|Your browser}} sends your voice to ElevenLabs, which turns it into text as you speak. The answer comes back in an ElevenLabs voice, word by word on screen as it is said.',
        ar: 'يرسل {{br|متصفحك}} صوتك إلى [[ElevenLabs]] فيحوّله إلى نص وأنت تتكلم. وتعود الإجابة بصوت من [[ElevenLabs]]، وتظهر كلماتها على الشاشة وهي تُقال.',
      },
    },
    {
      title: { en: 'The model answers only from a dossier', ar: 'النموذج يجيب من الملف فقط' },
      body: {
        en: 'An {{brain|LLM}} writes the answer with one document in front of it: a {{dossier|dossier}} compiled from my CV and this site. What is not in it, the agent does not know.',
        ar: 'يكتب {{brain|نموذج لغوي}} الإجابة وأمامه مستند واحد: {{dossier|ملف}} مُجمَّع من سيرتي الذاتية ومن هذا الموقع. وما ليس فيه لا يعرفه المساعد.',
      },
    },
    {
      title: { en: 'A voice loop built in the page', ar: 'حلقة صوتية مبنية في الصفحة' },
      body: {
        en: 'Turn-taking, silence detection and barge-in are implemented in the page, so you can {{turn|interrupt at any time}}. A {{typed|typed fallback}} covers browsers and people who do not use voice.',
        ar: 'تبادل الأدوار وكشف الصمت والمقاطعة منفَّذة في الصفحة نفسها، فيمكنك {{turn|المقاطعة متى شئت}}. و{{typed|بديل كتابي}} يغطّي المتصفحات والأشخاص الذين لا يستخدمون الصوت.',
      },
    },
  ],
}

export default figure
