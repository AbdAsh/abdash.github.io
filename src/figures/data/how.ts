import type { Figure } from '../types'

/* How I work — the general explainer (pinned scene). Wording drafted from the owner's three words
   (delivery, efficiency, detail) plus evidence already on the site. */
const figure: Figure = {
  size: 'scene',
  title: { en: 'One piece of work, in the order I take it.', ar: 'عمل واحد بالترتيب الذي أتّبعه.' },
  alt: {
    en: 'Diagram of a way of working. A task that costs a team time is found first. One thin slice through interface, API, agent or logic, and data is delivered and put in use. A shared base then makes the next features cheaper. Last, four checks finish the detail.',
    ar: 'مخطط لطريقة عمل. تُحدَّد أولًا مهمة تستنزف وقت الفريق. ثم تُسلَّم شريحة رفيعة واحدة تمرّ بالواجهة وواجهة البرمجة والوكيل أو المنطق والبيانات وتوضع قيد الاستخدام. بعدها تجعل قاعدة مشتركة الميزات التالية أقل كلفة. وأخيرًا تُنهي أربعة فحوص التفاصيل.',
  },
  grid: { cols: 19, rows: 14 },
  narrow: { cols: 9, rows: 18 },
  groups: [
    { id: 'lane', at: [1, 1, 19, 2], n: [1, 1, 9, 3], s: 1, tone: 'frame', label: { en: "a team's working day", ar: 'يوم عمل فريق' } },
  ],
  nodes: [
    { id: 'pain', icon: 'circle-alert', kind: 'pill', tone: 'thread', at: [8, 1, 5, 2], n: [1, 2, 4, 2], s: 1, label: { en: 'The task that hurts', ar: 'المهمة المُرهِقة' } },
    { id: 'ui', icon: 'app-window', tone: 'soft', at: [8, 4, 5, 2], n: [1, 5, 4, 2], s: 2, label: { en: 'Interface', ar: 'الواجهة' } },
    { id: 'api', icon: 'webhook', tone: 'soft', at: [8, 6, 5, 2], n: [1, 7, 4, 2], s: 2, label: { en: 'API', ar: 'واجهة البرمجة' }, sub: { en: 'webhook', ar: '[[webhook]]' } },
    { id: 'logic', icon: 'bot', tone: 'soft', at: [8, 8, 5, 2], n: [1, 9, 4, 2], s: 2, label: { en: 'Agent or logic', ar: 'وكيل أو منطق' } },
    { id: 'data', icon: 'database', tone: 'soft', at: [8, 10, 5, 2], n: [1, 11, 4, 2], s: 2, label: { en: 'Data', ar: 'البيانات' } },
    { id: 'base', icon: 'layers', tone: 'ink', at: [1, 13, 19, 2], n: [1, 14, 9, 2], s: 3, label: { en: 'Shared base', ar: 'قاعدة مشتركة' }, sub: { en: 'components · platform · pipeline', ar: 'مكوّنات · منصّة · مسار نشر' } },
    { id: 'next1', icon: 'blocks', at: [14, 6, 3, 6], n: [1, 17, 4, 2], s: 3, label: { en: 'Next feature', ar: 'الميزة التالية' }, sub: { en: 'same base', ar: 'القاعدة نفسها' } },
    { id: 'next2', icon: 'blocks', at: [17, 6, 3, 6], n: [6, 17, 4, 2], s: 3, label: { en: 'And the next', ar: 'ثم التي بعدها' }, sub: { en: 'same base', ar: 'القاعدة نفسها' } },
    { id: 'c-ui', kind: 'check', tone: 'thread', at: [1, 4, 6, 2], n: [5, 5, 5, 2], s: 4, label: { en: 'Every state drawn', ar: 'كل حالة مرسومة' } },
    { id: 'c-api', kind: 'check', tone: 'thread', at: [1, 6, 6, 2], n: [5, 7, 5, 2], s: 4, label: { en: 'Authenticated', ar: 'موثَّق' } },
    { id: 'c-logic', kind: 'check', tone: 'thread', at: [1, 8, 6, 2], n: [5, 9, 5, 2], s: 4, label: { en: 'Schema enforced', ar: 'مخطط مفروض' } },
    { id: 'c-data', kind: 'check', tone: 'thread', at: [1, 10, 6, 2], n: [5, 11, 5, 2], s: 4, label: { en: 'Source named', ar: 'المصدر مذكور' } },
  ],
  edges: [
    { from: 'ui', to: 'pain', s: 2, tone: 'accent', r: 'v', lo: [38, 0], label: { en: 'in use', ar: 'قيد الاستخدام' } },
    { from: 'base', to: 'data', s: 3, tone: 'ink', r: 'v' },
    { from: 'base', to: 'next1', s: 3, tone: 'ink', r: 'v' },
    { from: 'base', to: 'next2', s: 3, tone: 'ink', r: 'v' },
    { from: 'next1', to: 'lane', s: 3, r: 'v', n: false },
    { from: 'next2', to: 'lane', s: 3, r: 'v', n: false },
    { from: 'c-ui', to: 'ui', s: 4, tone: 'thread', r: 'h', ends: 'none' },
    { from: 'c-api', to: 'api', s: 4, tone: 'thread', r: 'h', ends: 'none' },
    { from: 'c-logic', to: 'logic', s: 4, tone: 'thread', r: 'h', ends: 'none' },
    { from: 'c-data', to: 'data', s: 4, tone: 'thread', r: 'h', ends: 'none' },
  ],
  steps: [
    {
      title: { en: 'Start where the work hurts', ar: 'أبدأ من موضع الألم في العمل' },
      body: {
        en: 'Before I build anything I find {{pain|the task that costs people the most time}}, together with the people who do it. The first thing I build is aimed at that task and nothing else.',
        ar: 'قبل أن أبني أي شيء أبحث عن {{pain|المهمة التي تستنزف أكثر وقت الناس}}، مع من يؤدّونها أنفسهم. وأول ما أبنيه موجَّه إلى تلك المهمة وحدها.',
      },
      more: {
        en: 'Seen in: <a href="#x-apex">Apex Health</a>, where I work across departments to find the pain points and automate those specifically.',
        ar: 'يظهر في: <a href="#x-apex">[[Apex Health]]</a>، حيث أعمل مع الأقسام لتحديد مواضع الألم وأتمتتها تحديدًا.',
      },
    },
    {
      title: { en: 'Deliver a working slice first', ar: 'أسلّم شريحة تعمل أولًا' },
      body: {
        en: 'Delivery comes first. I build one thin slice through every layer, {{ui|interface}}, {{api|API}}, {{logic|agent or logic}} and {{data|data}}, and put it in use early. That brings real feedback while changing direction is still cheap.',
        ar: 'التسليم يأتي أولًا. أبني شريحة رفيعة واحدة تمرّ بكل الطبقات: {{ui|الواجهة}} و{{api|واجهة البرمجة}} و{{logic|الوكيل أو المنطق}} و{{data|البيانات}}، وأضعها قيد الاستخدام مبكرًا. فيصل رأي المستخدمين الحقيقي وتغيير الاتجاه ما زال قليل الكلفة.',
      },
      more: {
        en: 'Seen in: <a href="#labs">six live labs</a>, each opening on a finished example; <a href="#x-cyb-senior">the agentic system at Cybernetic Labs</a>, shipped with the web interface people used to reach it.',
        ar: 'يظهر في: <a href="#labs">ستة مختبرات حيّة</a> يفتح كل منها على مثال مكتمل؛ و<a href="#x-cyb-senior">النظام الوكيلي في [[Cybernetic Labs]]</a> الذي سُلِّم مع واجهة الويب التي يصل الناس إليه عبرها.',
      },
    },
    {
      title: { en: 'Make the next one cheap', ar: 'أجعل التالية أقل كلفة' },
      body: {
        en: 'Efficiency is the second pass. Whatever the slice will need again moves into a {{base|shared base}}: components, a platform, a pipeline. The {{next1|next feature}} starts from there and not from zero.',
        ar: 'الكفاءة هي الجولة الثانية. كل ما ستحتاجه الشريحة مرة أخرى ينتقل إلى {{base|قاعدة مشتركة}}: مكوّنات، منصّة، مسار نشر. فتبدأ {{next1|الميزة التالية}} من هناك لا من الصفر.',
      },
      more: {
        en: 'Seen in: <a href="#p-library">the component library monorepo</a>; <a href="#p-generator">the micro-frontend generator</a>; <a href="#labs">one platform behind seven demos</a>.',
        ar: 'يظهر في: <a href="#p-library">مستودع مكتبات المكوّنات</a>؛ و<a href="#p-generator">مولّد الواجهات المصغّرة</a>؛ و<a href="#labs">منصّة واحدة خلف سبعة عروض</a>.',
      },
    },
    {
      title: { en: 'Then finish the detail', ar: 'ثم أُتمّ التفاصيل' },
      body: {
        en: 'Detail is what makes the work safe to rely on. {{c-ui|Every state is drawn}}, {{c-api|calls are authenticated}}, {{c-logic|output is checked against a schema}} and {{c-data|answers name their source}}.',
        ar: 'التفاصيل هي ما يجعل العمل جديرًا بالاعتماد عليه. {{c-ui|كل حالة مرسومة}}، و{{c-api|الطلبات موثَّقة}}، و{{c-logic|المخرجات تُفحص وفق مخطط}}، و{{c-data|الإجابات تذكر مصدرها}}.',
      },
      more: {
        en: 'Seen in: the enforced JSON schema at <a href="#x-cyb-senior">Cybernetic Labs</a>; <a href="#l-recto">Recto</a> naming the document behind every answer; <a href="#l-raglab">RAG Lab</a> measuring instead of guessing; the typed fallback of <a href="#interview">the voice agent</a>.',
        ar: 'يظهر في: مخطط [[JSON]] المفروض في <a href="#x-cyb-senior">[[Cybernetic Labs]]</a>؛ و<a href="#l-recto">[[Recto]]</a> الذي يذكر المستند وراء كل إجابة؛ و<a href="#l-raglab">[[RAG Lab]]</a> الذي يقيس بدل أن يخمّن؛ والبديل الكتابي في <a href="#interview">المساعد الصوتي</a>.',
      },
    },
  ],
}

export default figure
