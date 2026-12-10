import type { Figure } from '../types'

/* Project — E-Voting Blockchain System (Fullstack · Solidity, Vue.js, Truffle, Blockchain).
   Source line: "Solidity smart contract for online elections, tested on Ganache (Ethereum) and Moonbeam (Polkadot) with a Vue.js + DrizzleJS frontend." */
const figure: Figure = {
  size: 'mini',
  title: {
    en: 'A vote goes from the browser to a contract that holds the election.',
    ar: 'يذهب الصوت من المتصفح إلى عقد يحمل الانتخابات.',
  },
  alt: {
    en: 'Diagram. A Vue.js and DrizzleJS frontend sends a vote to a Solidity smart contract on a blockchain. The contract was tested on two networks: Ganache for Ethereum and Moonbeam for Polkadot.',
    ar: 'مخطط. واجهة [[Vue.js]] و[[DrizzleJS]] ترسل الصوت إلى عقد ذكي مكتوب بلغة [[Solidity]] على [[blockchain]]. واختُبر العقد على شبكتين: [[Ganache]] لـ[[Ethereum]] و[[Moonbeam]] لـ[[Polkadot]].',
  },
  grid: { cols: 12, rows: 7 },
  narrow: { cols: 7, rows: 11 },
  groups: [
    { id: 'chain', tone: 'frame', at: [7, 1, 6, 3], n: [1, 5, 7, 3], s: 1, label: 'blockchain' },
  ],
  nodes: [
    { id: 'contract', icon: 'file-lock', kind: 'gate', tone: 'plain', at: [8, 2, 4, 2], n: [2, 6, 5, 2], s: 1, label: { en: 'Smart contract', ar: 'عقد ذكي' }, sub: 'Solidity' },
    { id: 'ui', icon: 'vote', kind: 'win', tone: 'soft', at: [1, 2, 4, 2], n: [1, 1, 7, 2], s: 2, label: { en: 'Voting frontend', ar: 'واجهة التصويت' }, sub: 'Vue.js · DrizzleJS' },
    { id: 'gan', icon: 'boxes', tone: 'mute', at: [7, 6, 3, 2], n: [1, 10, 3, 2], s: 3, label: 'Ganache', sub: 'Ethereum' },
    { id: 'moon', icon: 'boxes', tone: 'mute', at: [10, 6, 3, 2], n: [5, 10, 3, 2], s: 3, label: 'Moonbeam', sub: 'Polkadot' },
  ],
  edges: [
    { from: 'ui', to: 'contract', s: 2, tone: 'accent', nl: false, label: { en: 'vote', ar: 'صوت' } },
    { from: 'contract', to: 'gan', s: 3, r: 'vz', kind: 'dashed' },
    { from: 'contract', to: 'moon', s: 3, r: 'vz', kind: 'dashed' },
  ],
  steps: [
    {
      title: { en: 'The contract holds the election', ar: 'العقد يحمل الانتخابات' },
      body: {
        en: 'The election is a {{contract|smart contract}} written in Solidity: its rules run on a blockchain.',
        ar: 'الانتخابات {{contract|عقد ذكي}} مكتوب بلغة [[Solidity]]: قواعدها تعمل على [[blockchain]].',
      },
    },
    {
      title: { en: 'The frontend sends the vote', ar: 'الواجهة ترسل الصوت' },
      body: {
        en: 'A {{ui|Vue.js and DrizzleJS frontend}} lets a voter cast a vote and sends it to the contract.',
        ar: 'تتيح {{ui|واجهة [[Vue.js]] و[[DrizzleJS]]}} للناخب أن يدلي بصوته وترسله إلى العقد.',
      },
    },
    {
      title: { en: 'Tested on two networks', ar: 'اختبار على شبكتين' },
      body: {
        en: 'I tested the contract on {{gan|Ganache}} for Ethereum and on {{moon|Moonbeam}} for Polkadot.',
        ar: 'اختبرتُ العقد على {{gan|[[Ganache]]}} لشبكة [[Ethereum]] وعلى {{moon|[[Moonbeam]]}} لشبكة [[Polkadot]].',
      },
    },
  ],
}

export default figure
