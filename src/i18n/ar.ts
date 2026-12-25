/**
 * The Arabic string table. Same keys as the English one; i18n.test.ts fails if
 * the two sets differ.
 *
 * Written as a draft and then read by its owner, who set `arabic.reviewed` in
 * src/data/site.ts. While that flag is false, the footer says the Arabic is a
 * draft: turn it off again after a large untested rewrite.
 *
 * Conventions:
 *   - [[Latin]] marks a left-to-right island and is rendered as <bdi dir="ltr">.
 *     Company, product and technology names stay in Latin script.
 *   - One term per concept, the same everywhere on the page and in the figures:
 *     وكيل (agent), مسار معالجة (pipeline), مخطط (schema), واجهة أمامية / خلفية
 *     (frontend / backend), مستودع موحَّد (monorepo), مختبر (lab), منصب (role).
 */
export const ar: Record<string, string> = {
  // Document
  title: 'عبد الرحمن محمود أوغلو، مهندس أول للذكاء الاصطناعي وتطوير Fullstack | abdash',
  skip: 'انتقل إلى المحتوى',
  description: 'عبد الرحمن محمود أوغلو يبني أنظمة ذكاء اصطناعي وكيلية تعمل في بيئات الإنتاج، ومسارات معالجة RAG، ومنصّات الويب المحيطة بها. يقيم في لوسيل، قطر.',

  // Header
  'lang.now': 'اللغة: العربية. تُقرأ الصفحة من اليمين إلى اليسار.',
  chapters: 'الفصول',
  'nav.top': 'المقدمة',
  'nav.how': 'كيف أعمل',
  'nav.exp': 'الخبرة',
  'nav.clients': 'العملاء',
  'nav.labs': 'المختبرات',
  'nav.proj': 'المشاريع',
  'nav.iv': 'المقابلة',
  'nav.skills': 'المهارات',
  'nav.contact': 'التواصل',
  motion: 'الحركة',
  'brand.aria': 'abdash، العودة إلى أعلى الصفحة',
  'nav.aria': 'الفصول',
  'lang.aria': 'اللغة',
  'lang.to': 'التبديل إلى الإنجليزية (English)',
  theme: 'المظهر الداكن',

  // 01 Intro
  'echo.label': 'هذه الصفحة بالعربية',
  'echo.cta': 'اقرأ الصفحة بالعربية',
  'hero.role': 'مهندس أول للذكاء الاصطناعي وتطوير [[Fullstack]]',
  'hero.name': 'عبد الرحمن محمود أوغلو',
  'hero.lead': 'أبني أنظمة ذكاء اصطناعي وكيلية تعمل في بيئات الإنتاج، ومنصّات الويب المحيطة بها: مسارات معالجة متعددة الوكلاء، و[[RAG]]، والواجهة الأمامية والواجهة الخلفية اللازمتين لتسليمها.',
  'hero.avail': 'متاح لفرص عمل جديدة',
  'hero.cta1': 'افتح مختبرًا حيًّا',
  newtab: '(يفتح في تبويب جديد)',
  'hero.cta2': 'حاوِر مساعدي الذكي',
  'echo.cap': 'بدّل اللغة فتنعكس الصفحة كلها، ومعها الأشكال.',
  'num.years': 'سنوات من الخبرة',
  'num.roles': 'مناصب',
  'num.employers': 'جهات عمل',
  'num.languages': 'لغات أتحدّثها',
  'num.labs': 'مختبرات حيّة',
  'next.t': 'في هذه الصفحة 19 شكلًا تشرح كيف يُنجَز العمل.',
  'next.work': 'في هذه الصفحة 18 شكلًا تشرح كيف يُنجَز العمل.',
  'next.a': 'ابدأ بالشكل 1: كيف أعمل',

  // 02 How I work
  'k.how': 'كيف أعمل',
  'how.h': 'التسليم أولًا، ثم الكفاءة، ثم التفاصيل.',
  'about.p1': 'مهندس أول للذكاء الاصطناعي وتطوير [[Fullstack]]، بخبرة تزيد على 5 سنوات في بناء أنظمة ذكاء اصطناعي وكيلية تعمل في بيئات الإنتاج ومنصّات الويب المحيطة بها: بنى متعددة الوكلاء تعمل بنماذج [[LLM]]، ومسارات معالجة [[RAG]]، ومخرجات منظَّمة مفروضة، مع الواجهة الأمامية والواجهة الخلفية اللازمتين لتسليمها فعليًا.',
  'about.p2': 'أعمل حاليًا في [[Apex Health]] بمدينة لوسيل في قطر، حيث أصمّم أتمتة قائمة على الذكاء الاصطناعي لمختلف الأقسام. قبل ذلك أمضيت أربع سنوات في [[Cybernetic Labs]] بإسطنبول، آخرها بصفة مهندس برمجيات أول، وسبقها عمل في بيئات إنتاج لدى [[Megaventory]] في أثينا و[[OptimumTek]] في إسطنبول.',
  'about.focus.k': 'مجالات التركيز',
  'about.focus.v': 'أنظمة ذكاء اصطناعي وكيلية، مسارات معالجة [[RAG]]، تسليم [[Fullstack]] متكامل',
  'about.lang.k': 'اللغات',
  'about.lang.v': 'الإنجليزية، التركية، العربية',

  // 03 Experience
  'place.lusail': 'لوسيل، قطر',
  'k.exp': 'الخبرة',
  'exp.h': 'خمسة مناصب منذ 2021، وما تضمّنه كل منها.',
  'exp.p': 'من الأقدم إلى الأحدث: الزمن يسير نزولًا على المحور. إسطنبول، ثم أثينا، ثم إسطنبول مجددًا، ثم لوسيل.',
  'idx.now': '، الآن',
  'place.istanbul': 'إسطنبول، تركيا',
  'job.optimum.role': 'مطوّر واجهات أمامية',
  'place.athens': 'أثينا، اليونان',
  'job.megaventory.role': 'مطوّر ويب ([[Erasmus+]])',
  'job.cyb-fe.role': 'مهندس واجهات أمامية',
  'job.cyb-fe.more': 'مرسومان بتفصيل أكبر في الأسفل: <a href="#p-library">مكتبة المكوّنات</a> و<a href="#p-generator">المولّد</a>.',
  'job.cyb-senior.role': 'مهندس برمجيات أول',
  'job.promoted': 'ترقية إلى هذا المنصب',
  'job.cyb-senior.more': 'وفي هذا المنصب أيضًا: <a href="#p-library">مستودع موحَّد لمكتبات مكوّنات [[NPM]]</a> مع مسار نشر [[CI/CD]] على [[Lerna]] و[[Nx]]، ومراجعة الشيفرة والإرشاد.',
  present: 'الآن',
  'job.current': 'المنصب الحالي',
  'idx.aria': 'انتقل إلى منصب',
  'job.apex.role': 'مهندس أول للذكاء الاصطناعي وتطوير [[Fullstack]]',

  // 04 Client work
  'k.clients': 'مشاريع العملاء',
  'clients.h': 'خمسة مشاريع صمّمتها وبنيتها لعملاء.',
  'cat.Website': 'موقع إلكتروني',
  'site.dev': 'قيد التطوير',
  'project.marka.title': 'ماركة',
  'project.marka.description': 'موقع لمكتب ملكية فكرية وخدمات أعمال في لوسيل بقطر، بالعربية والإنجليزية. يغطّي العلامات التجارية وبراءات الاختراع وحقوق المؤلف وتأسيس الشركات.',
  'site.marka.url': 'https://marka.qa/',
  'site.marka.img': '/work/marka-ar.webp',
  'project.elitelodge.title': 'محفل النخبة',
  'project.elitelodge.description': 'موقع لمنصّة أعمال دولية في الدوحة بقطر، بالعربية والإنجليزية. يمكن للزائر تنزيل الملف التعريفي للشركة بأيٍّ من اللغتين.',
  'site.elitelodge.url': 'https://macb.global/ar',
  'site.elitelodge.img': '/work/elitelodge-ar.webp',
  'project.desilla.title': 'ديسيلا',
  'project.desilla.description': 'موقع لمصنع تورتيلا في قونيا بتركيا، بالعربية والإنجليزية والتركية. يعرّف المشترين بالجملة بالمصنع وبمنتجات روليڤا.',
  'site.desilla.url': 'https://desilla.com.tr/',
  'site.desilla.img': '/work/desilla-ar.webp',
  'project.ruya.title': 'رؤيا العقارية',
  'project.ruya.description': 'موقع لشركة عقارات في تركيا، بالعربية والإنجليزية والتركية. يمكن للزائر تصفية العقارات حسب المدينة والنوع وعدد غرف النوم.',
  'site.ruya.url': 'https://ruya.group/',
  'site.ruya.img': '/work/ruya-ar.webp',
  'project.coursefox.title': '[[CourseFox]]: منصّة تعلّم بالذكاء الاصطناعي',
  'project.coursefox.description': 'تطبيق تعلّم للهاتف يتعاون فيه وكلاء ذكاء اصطناعي على توليد المحتوى وإنشاء البطاقات التعليمية واسترجاع المعرفة عبر أدوات [[MCP]].',
  'site.coursefox.url': 'https://coursefox.net/',
  'site.coursefox.img': '/work/coursefox-en.webp',

  // 05 Labs
  'k.labs': 'المختبرات',
  'labs.h': 'ستة مختبرات حيّة يمكنك فتحها الآن.',
  'labs.p': 'ستة تطبيقات تتشارك حسابًا واحدًا وقاعدة بيانات واحدة وعملية نشر واحدة. يفتح كل منها على مثال مكتمل: مخرجات حقيقية محفوظة، بلا تسجيل ولا تحضير مسبق. هي عروض عملية قيد التطوير المستمر، وليست منتجات تجارية.',
  open: 'افتح',
  'lab.recto.line': 'دفاتر متعددة المستندات، تذكر فيها كل إجابة المستند الذي أُخذت منه.',
  'lab.asksheet.line': 'اسأل جدول بياناتك بالإنجليزية. البيانات لا تغادر المتصفح أبدًا: تحقّق من تبويب الشبكة.',
  'lab.critiq.line': 'مراجعة [[SEO]] وجاهزية محركات الإجابة لأي رابط. وتدقيقه لهذا الموقع نفسه ليس مُجامِلًا.',
  'lab.raglab.line': 'أي استراتيجية تقطيع تفوز فعلًا؟ قياس مقارن لا انطباعات، وقد خسر النموذج الأغلى.',
  'lab.graphread.line': 'المستند في صورة مخطط شبكي للكيانات. انقر أي علاقة لترى الجملة التي تسندها.',
  'lab.planemode.line': 'نموذج لغوي يعمل كاملًا داخل المتصفح. فعّل وضع الطيران وواصل العمل.',
  'labs.platform': 'خلف الستة جميعًا: مستودع موحَّد واحد، ونطاق واحد على [[Cloudflare Pages]]، ومشروع [[Supabase]] واحد، وتسجيل دخول مجهول واحد.',

  // 06 Projects
  'k.proj': 'المشاريع',
  'proj.h': 'خمسة مشاريع، في العمل وفي وقتي الخاص.',
  'cat.AI': 'ذكاء اصطناعي',
  'project.bizplan.title': 'مولّد خطط الأعمال بالذكاء الاصطناعي',
  'project.bizplan.description': 'نظام ذكاء اصطناعي وكيلي متكامل لإعداد خطط الأعمال آليًا، يشمل تقطيع المستندات ومسارات معالجة [[RAG]] وتنسيق عمل الوكلاء المتعددين عبر [[n8n]].',
  'cat.Frontend': 'الواجهة الأمامية',
  'project.library.title': 'مكتبة مكوّنات الواجهات (مستودع موحَّد)',
  'project.library.description': 'مكتبات [[NPM]] لمكوّنات الواجهات بمستوى المؤسسات، مع مسار نشر [[CI/CD]] باستخدام [[Lerna]] و[[Nx]]، وتوثيق على [[Storybook]]، ودعم لأكثر من إطار عمل.',
  'project.generator.title': 'مولّد شيفرة الواجهات المصغّرة',
  'project.generator.description': 'توليد آلي لشيفرة الواجهة الأمامية باستخدام الواجهات المصغّرة وقوالب [[Mako]] و[[Python]] لرفع سرعة التطوير وكفاءته.',
  'cat.Fullstack': 'تطوير متكامل',
  'project.evoting.title': 'نظام تصويت إلكتروني على [[Blockchain]]',
  'project.evoting.description': 'عقد ذكي بلغة [[Solidity]] للانتخابات الإلكترونية، اختُبر على [[Ganache (Ethereum)]] و[[Moonbeam (Polkadot)]] مع واجهة أمامية مبنية على [[Vue.js]] و[[DrizzleJS]].',
  'project.restaurant.title': 'تطبيق إدارة المطاعم',
  'project.restaurant.description': 'تطبيق ويب تفاعلي لإدارة المطاعم يستخدم [[React.js]] وقاعدة بيانات [[Firebase NoSQL]] و[[Stripe API]] للدفع.',

  // 07 Interview
  'k.iv': 'حاوِر مساعدي الذكي',
  'iv.h': 'اسأل مساعدي الصوتي عن خبرتي.',
  'iv.p1': 'اطّلع على سيرتي الذاتية ومحتوى هذا الموقع ودراسات حالة المشاريع، ويجيب بصوت مسموع وفي الوقت الفعلي عن الأسئلة المتعلقة بخبرتي. يمكنك مقاطعته في أي لحظة.',
  'iv.p2': 'حلقة الصوت (تبادل الأدوار، والمقاطعة أثناء الكلام، ورصد الصمت، ومعالجة المقاطعة) مبنيّة مباشرةً في الصفحة، لا على منصّة صوت مستضافة. ويتولّى [[ElevenLabs]] السمع والنطق: نسخه الفوري يستمع، وصوته يجيب، فتظهر الكلمات على الشاشة وهي تُنطق. ويتوفر بديل كتابي للأشخاص الذين لا يستطيعون استخدام الصوت أو لا يفضّلونه.',
  'iv.english': 'المساعد يجيب بالإنجليزية حاليًا.',
  'iv.card.h': 'تجده في زاوية كل صفحة',
  'iv.card.p': 'اسأله بصوتك فيجيب بصوت طبيعي، وتظهر كلماته على الشاشة وهو ينطقها. أو اكتب سؤالك إن شئت.',
  'iv.card.talk': 'ابدأ الحديث',
  'iv.card.type': 'اكتب سؤالًا',
  'as.open': 'تحدّث مع المساعد الذكي لعبد الرحمن',
  'as.close': 'أغلق المحادثة',
  'as.hint': 'مرحبًا، أنا المساعد الذكي لعبد الرحمن. اسألني عن عمله، بالإنجليزية.',
  'as.dismiss': 'إغلاق',

  // 08 Skills
  'k.skills': 'المهارات',
  'skills.h': 'ما أعمل به.',
  'skill.Frontend': 'الواجهة الأمامية',
  'skill.Languages': 'لغات البرمجة',
  'skill.AI/ML': 'الذكاء الاصطناعي',
  'skill.DevOps': 'النشر والتشغيل',
  'skill.Backend': 'الواجهة الخلفية',
  'skill.Mobile': 'تطبيقات الهاتف',

  // 09 Contact
  copied: 'تم النسخ',
  'copy.status': 'تم نسخ عنوان البريد الإلكتروني.',
  'copy.fallback': 'تم تحديد العنوان. اضغط Ctrl+C للنسخ.',
  'k.contact': 'التواصل',
  'contact.h': 'متاح لفرص عمل جديدة.',
  'contact.p': 'أقيم في لوسيل بقطر، وأعمل بالإنجليزية والتركية والعربية.',
  copy: 'نسخ<span class="sr"> عنوان البريد الإلكتروني</span>',

  // Footer
  'foot.line': 'الصفحة تنعكس، ومعها الأشكال. الشعار لا ينعكس.',
  'foot.top': 'العودة إلى الأعلى',
  'foot.nav': 'الفصول، مكرّرة',
}
