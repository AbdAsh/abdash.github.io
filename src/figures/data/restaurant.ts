import type { Figure } from '../types'

/* Project — Restaurant Management App (Fullstack · React.js, Firebase, Stripe).
   Source line: "Interactive restaurant management web app using React.js, Firebase NoSQL database, and Stripe API for payments." */
const figure: Figure = {
  size: 'mini',
  title: {
    en: 'One React interface, with Firebase for the data and Stripe for the payment.',
    ar: 'واجهة [[React]] واحدة، مع [[Firebase]] للبيانات و[[Stripe]] للدفع.',
  },
  alt: {
    en: 'Diagram. A React.js web app for managing a restaurant keeps its data in a Firebase NoSQL database and takes payments through the Stripe API.',
    ar: 'مخطط. تطبيق ويب بـ[[React.js]] لإدارة مطعم يحفظ بياناته في قاعدة بيانات [[Firebase]] من نوع [[NoSQL]] ويستلم المدفوعات عبر [[Stripe API]].',
  },
  grid: { cols: 12, rows: 8 },
  narrow: { cols: 7, rows: 7 },
  nodes: [
    { id: 'app', icon: 'utensils', kind: 'win', tone: 'soft', at: [1, 1, 4, 8], n: [1, 1, 7, 3], s: 1, label: { en: 'Restaurant app', ar: 'تطبيق المطعم' }, sub: 'React.js' },
    { id: 'fb', kind: 'db', at: [9, 2, 4, 2], n: [1, 6, 3, 2], s: 2, label: 'Firebase', sub: { en: 'NoSQL database', ar: 'قاعدة [[NoSQL]]' } },
    { id: 'stripe', icon: 'credit-card', tone: 'mute', at: [9, 6, 4, 2], n: [5, 6, 3, 2], s: 3, label: 'Stripe API', sub: { en: 'payments', ar: 'المدفوعات' } },
  ],
  edges: [
    { from: 'app', to: 'fb', s: 2, ends: 'both', label: { en: 'data', ar: 'بيانات' }, nl: false },
    { from: 'app', to: 'stripe', s: 3, tone: 'accent', label: { en: 'payment', ar: 'دفع' }, nl: false },
  ],
  steps: [
    {
      title: { en: 'An interactive interface in React', ar: 'واجهة تفاعلية مبنية بـ[[React]]' },
      body: {
        en: 'The app is an interactive {{app|web interface built with React.js}} for managing a restaurant.',
        ar: 'التطبيق {{app|واجهة ويب تفاعلية مبنية بـ[[React.js]]}} لإدارة مطعم.',
      },
    },
    {
      title: { en: 'Firebase stores the data', ar: 'البيانات في [[Firebase]]' },
      body: {
        en: 'Its data lives in {{fb|Firebase}}, a NoSQL database the interface reads from and writes to.',
        ar: 'بياناته محفوظة في {{fb|[[Firebase]]}}، قاعدة بيانات [[NoSQL]] تقرأ منها الواجهة وتكتب فيها.',
      },
    },
    {
      title: { en: 'Stripe takes the payment', ar: 'الدفع عبر [[Stripe]]' },
      body: {
        en: 'Payments are taken through the {{stripe|Stripe API}}.',
        ar: 'تُستلم المدفوعات عبر {{stripe|[[Stripe API]]}}.',
      },
    },
  ],
}

export default figure
