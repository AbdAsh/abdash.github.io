import type { Figure } from '../types'

/* Lab — PlaneMode. Facts from docs/superpowers/specs/2026-08-01-planemode-design.md: a PWA; WebLLM engine in a Web Worker running on WebGPU;
   model weights are downloaded once and cached in the browser; a service worker precaches the app shell for full offline boot;
   three modes (chat, translate, summarise) on one engine. */
const figure: Figure = {
  size: 'mini',
  title: {
    en: 'After one download, the model runs on your own device with no network.',
    ar: 'بعد تنزيل واحد، يعمل النموذج على جهازك بلا شبكة.',
  },
  alt: {
    en: 'Diagram. On the first visit the model weights are downloaded from the network and cached on the device. WebLLM loads them and runs the model on WebGPU for the chat, translate and summarise interface. After that the network is not needed and the app works offline.',
    ar: 'مخطط. في الزيارة الأولى تُنزَّل أوزان النموذج من الشبكة وتُخزَّن على الجهاز. يحمّلها [[WebLLM]] ويشغّل النموذج على [[WebGPU]] لواجهة المحادثة والترجمة والتلخيص. بعد ذلك لا حاجة إلى الشبكة ويعمل التطبيق دون اتصال.',
  },
  grid: { cols: 12, rows: 9 },
  narrow: { cols: 7, rows: 15 },
  groups: [
    { id: 'dev', tone: 'frame', at: [1, 1, 8, 9], n: [1, 4, 7, 12], s: 1, label: { en: 'your device', ar: 'جهازك' } },
  ],
  nodes: [
    { id: 'net', icon: 'globe', tone: 'mute', at: [10, 5, 3, 2], n: [2, 1, 5, 2], s: 1, label: { en: 'Network', ar: 'الشبكة' }, sub: { en: 'first visit', ar: 'الزيارة الأولى' } },
    { id: 'cache', icon: 'hard-drive', kind: 'db', tone: 'soft', at: [6, 5, 3, 2], n: [2, 5, 5, 2], s: 1, label: { en: 'Model weights', ar: 'أوزان النموذج' }, sub: { en: 'cached', ar: 'مخزَّنة' } },
    { id: 'ui', kind: 'win', at: [1, 2, 4, 2], n: [5, 11, 3, 2], s: 2, label: { en: 'Chat · Translate · Summarise', ar: 'محادثة · ترجمة · تلخيص' } },
    { id: 'engine', icon: 'brain-circuit', tone: 'ink', at: [1, 5, 4, 2], n: [2, 8, 5, 2], s: 2, label: 'WebLLM', sub: { en: 'in a worker', ar: 'في [[Web Worker]]' } },
    { id: 'gpu', icon: 'cpu', tone: 'soft', at: [1, 8, 4, 2], n: [1, 11, 3, 2], s: 2, label: 'WebGPU' },
    { id: 'off', kind: 'check', tone: 'thread', at: [10, 8, 3, 2], n: [2, 14, 5, 2], s: 3, label: { en: 'Works offline', ar: 'يعمل دون اتصال' } },
  ],
  edges: [
    { from: 'net', to: 'cache', s: 1, u: 2, kind: 'dashed' },
    { from: 'cache', to: 'engine', s: 2 },
    { from: 'ui', to: 'engine', s: 2, ends: 'both', n: false },
    { from: 'ui', to: 'engine', s: 2, ends: 'both', r: 'vz', w: false },
    { from: 'engine', to: 'gpu', s: 2, tone: 'accent', n: false },
    { from: 'engine', to: 'gpu', s: 2, tone: 'accent', r: 'vz', w: false },
  ],
  steps: [
    {
      title: { en: 'The model is downloaded once', ar: 'يُنزَّل النموذج مرة واحدة' },
      body: {
        en: 'On the first visit the {{cache|model weights}} come over the {{net|network}} and are cached on {{dev|your device}}.',
        ar: 'في الزيارة الأولى تصل {{cache|أوزان النموذج}} عبر {{net|الشبكة}} وتُخزَّن على {{dev|جهازك}}.',
      },
    },
    {
      title: { en: 'It runs on your own GPU', ar: 'يعمل على معالجك الرسومي' },
      body: {
        en: '{{engine|WebLLM}} loads the weights and runs the model on {{gpu|WebGPU}}, in a worker so the page never blocks. Chat, translate and summarise all use that one engine.',
        ar: 'يحمّل {{engine|[[WebLLM]]}} الأوزان ويشغّل النموذج على {{gpu|[[WebGPU]]}} داخل [[Web Worker]] فلا تتجمّد الصفحة. والمحادثة والترجمة والتلخيص كلها تستخدم ذلك المحرّك الواحد.',
      },
    },
    {
      title: { en: 'Airplane mode changes nothing', ar: 'وضع الطيران لا يغيّر شيئًا' },
      body: {
        en: 'From then on nothing needs the network. Installed as a PWA, the app starts and answers {{off|offline}}.',
        ar: 'من بعدها لا شيء يحتاج إلى الشبكة. وبتثبيته تطبيق [[PWA]] يبدأ ويجيب {{off|دون اتصال}}.',
      },
    },
  ],
}

export default figure
