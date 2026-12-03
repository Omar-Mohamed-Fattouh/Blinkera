import fs from 'node:fs';

const enPath = new URL('../messages/en.json', import.meta.url);
const arPath = new URL('../messages/ar.json', import.meta.url);

const enMarketing = {
  howEyebrow: 'How it works',
  howTitle: 'How Blinkera works',
  howLede:
    'Blinkera turns a business idea or sourcing need into structured requirements, matched opportunities, and comparable provider proposals — with human operations in the loop.',
  howImageAlt: 'Warehouse and logistics operations',
  howStepLabel: 'Step {step}',
  howStep1Title: 'Describe the goal',
  howStep1Body:
    'Start with what you want to achieve. Guided discovery asks focused follow-up questions. You do not need a finished specification on day one.',
  howStep1Alt: 'Manufacturing floor where buyer needs begin',
  howStep2Title: 'Get a blueprint and requirements',
  howStep2Body:
    'Blinkera organizes the work into requirements across categories such as manufacturing, software, logistics, and professional services.',
  howStep2Alt: 'Logistics flow representing structured requirements',
  howStep3Title: 'Operations publishes opportunities',
  howStep3Body:
    'Each approved requirement can become its own opportunity. Matched providers receive relevant work — not an open public spam inbox.',
  howStep3Alt: 'Engineering team preparing commercial response',
  howStep4Title: 'Compare proposals and decide',
  howStep4Body:
    'Providers submit versioned commercial proposals. AI helps compare; humans shortlist and decide. Work is never auto-awarded.',
  howStep4Alt: 'Operations reviewing matched commercial options',
  howModelTitle: 'Three records on purpose',
  howModelLede:
    'Project, opportunity, and proposal stay separate so privacy, matching, and commercial history remain clear.',
  howModelProjectTitle: 'Project',
  howModelProjectBody:
    'Your private buyer brief: need, budget signals, timeline, and internal notes. Drafts stay inside your customer organization.',
  howModelOpportunityTitle: 'Opportunity',
  howModelOpportunityBody:
    'The public brief operations prepares for matched providers. Private buyer fields stay protected.',
  howModelProposalTitle: 'Proposal',
  howModelProposalBody:
    'A provider commercial offer with price, delivery, and terms — tracked with version history.',
  howFlowTitle: 'The brokerage flow',
  howFlowLede: 'From idea to comparable offers without forcing you to hunt suppliers alone.',
  howTrustTitle: 'What stays under human control',
  howTrust1: 'Publishing an opportunity requires Blinkera operations review.',
  howTrust2: 'Shortlists and recommendations need human approval before buyers decide.',
  howTrust3: 'Contracting parties are disclosed before any binding agreement.',
  howNote:
    'AI assists discovery, structuring, matching, and evaluation. Deterministic or demo analyzers are labeled honestly — we never present mock logic as live AI.',
  howCtaTitle: 'Choose your path',
  howCtaLede: 'Buyers start a guided journey. Providers join to receive matched opportunities.',
  howCtaBuyer: 'Start as a buyer',
  howCtaProvider: 'Join as a provider',

  buyersEyebrow: 'For buyers',
  buyersTitle: 'Source with guidance, not guesswork',
  buyersLede:
    'Use Blinkera when you need products, manufacturing, software, logistics, or professional services — and you want a clear plan before you commit.',
  buyersImageAlt: 'Manufacturing facility for buyer sourcing journeys',
  buyersCta: 'Create a buyer account',
  buyersWhyTitle: 'Why buyers use Blinkera',
  buyersWhyLede:
    'A managed brokerage that keeps your brief private until the right moment, then brings comparable offers under human oversight.',
  buyersFeature1Title: 'Private until published',
  buyersFeature1Body:
    'Project drafts stay inside your customer organization. Providers only see a public opportunity brief after operations publishes it.',
  buyersFeature2Title: 'Guided discovery',
  buyersFeature2Body:
    'If the plan is still forming, answer one clear question at a time. “I don’t know yet” is a valid starting point.',
  buyersFeature3Title: 'Comparable proposals',
  buyersFeature3Body:
    'Matched providers respond with structured commercial proposals you can compare — with Blinkera review where required.',
  buyersJourneyTitle: 'Your buyer journey',
  buyersJourneyLede: 'From first idea to shortlist without mixing buyer, provider, and operations roles.',
  buyersStep1Title: 'Create a customer organization',
  buyersStep1Body:
    'Verify your email, then open a buyer company workspace. Buyer and provider companies stay separate on purpose.',
  buyersStep2Title: 'Describe the need or start discovery',
  buyersStep2Body:
    'Submit a project with what you know, or use guided discovery when the business direction is still open.',
  buyersStep3Title: 'Approve analysis and wait for matching',
  buyersStep3Body:
    'After internal approval, Blinkera operations can prepare and publish opportunities to eligible listed providers.',
  buyersStep4Title: 'Review shortlisted offers',
  buyersStep4Body:
    'Compare proposals, ask for clarifications, and decide with transparent commercial history — never an auto-award.',
  buyersFitTitle: 'Built for these buyer situations',
  buyersPoint1: 'Private project briefs until an opportunity is published',
  buyersPoint2: 'Guided discovery when the plan is still forming',
  buyersPoint3: 'Comparable proposals with operations oversight',
  buyersPoint4: 'Clear separation between your company workspace and provider companies',
  buyersNote: 'Blinkera is an intermediary. Final commercial decisions remain with you after human review.',
  buyersCtaTitle: 'Ready to start sourcing?',
  buyersCtaLede: 'Create a buyer account, open your company workspace, and describe the first need.',

  providersEyebrow: 'For providers',
  providersTitle: 'Receive matched work, not noise',
  providersLede:
    'Factories, workshops, suppliers, agencies, and professional firms receive category-matched opportunities — not spam leads.',
  providersImageAlt: 'Engineering and production team representing providers',
  providersCta: 'Create a provider account',
  providersDirectoryCta: 'Browse public directory',
  providersWhyTitle: 'Why providers join Blinkera',
  providersWhyLede: 'Spend time on relevant opportunities with clear briefs and versioned commercial responses.',
  providersFeature1Title: 'Capability-based matching',
  providersFeature1Body:
    'List your categories and capabilities so operations can match you to relevant published opportunities.',
  providersFeature2Title: 'Structured proposals',
  providersFeature2Body:
    'Respond with commercial terms, delivery, and pricing in a format buyers can compare — with version history.',
  providersFeature3Title: 'Honest commercial tracking',
  providersFeature3Body:
    'Track transactions, commissions, and payouts with clear states. We do not invent paid success.',
  providersJourneyTitle: 'Your provider journey',
  providersJourneyLede: 'From company profile to proposal without fighting an open public inbox.',
  providersStep1Title: 'Create a provider organization',
  providersStep1Body:
    'Verify email, then create a provider company. Keep it separate from any buyer organization you also operate.',
  providersStep2Title: 'Complete and list your profile',
  providersStep2Body:
    'Add capabilities and categories. Listing makes you eligible for matching — it is not verification and not an award.',
  providersStep3Title: 'Receive matched opportunities',
  providersStep3Body:
    'When operations publishes a matching opportunity, eligible listed providers can open the public brief and respond.',
  providersStep4Title: 'Submit and revise proposals',
  providersStep4Body:
    'Send a commercial proposal, revise when needed, and keep a clear version trail for negotiation and review.',
  providersFitTitle: 'What successful providers prepare',
  providersPoint1: 'List capabilities and category eligibility clearly',
  providersPoint2: 'Respond with versioned commercial proposals',
  providersPoint3: 'Track transactions, commissions, and payouts honestly',
  providersPoint4: 'Keep company information accurate for matching and trust',
  providersNote:
    'Listing a provider is not verification and does not guarantee award. Matching depends on category fit and operations publishing.',
  providersCtaTitle: 'Join as a listed provider',
  providersCtaLede: 'Create your provider company, complete the profile, and get ready for matched opportunities.',

  aboutEyebrow: 'About',
  aboutTitle: 'About Blinkera',
  aboutLede:
    'Blinkera is a managed B2B marketplace and commercial intermediary focused on turning ideas into executable sourcing.',
  aboutImageAlt: 'Industrial operations representing Blinkera brokerage',
  aboutStoryTitle: 'What Blinkera is building',
  aboutBody1:
    'We separate buyer, provider, and operations workspaces so each party stays in the right lane — with server-enforced organization isolation.',
  aboutBody2:
    'AI assists discovery, structuring, matching, and evaluation. Humans publish opportunities and approve awards. We never present mock logic as live AI or invent payment success.',
  aboutBody3:
    'The product is designed for real commercial seriousness: private briefs, matched opportunities, comparable proposals, and transparent intermediary disclosure before binding agreements.',
  aboutPillarsTitle: 'How we operate',
  aboutPillarsLede: 'Trust comes from clear roles, honest AI labeling, and human control over publishing and awards.',
  aboutPillar1Title: 'Role separation',
  aboutPillar1Body: 'Customers, providers, and Blinkera staff work in different workspaces with different permissions.',
  aboutPillar2Title: 'Human oversight',
  aboutPillar2Body: 'Publishing and awarding stay under human review. AI advises; it does not silently decide winners.',
  aboutPillar3Title: 'Commercial honesty',
  aboutPillar3Body: 'Draft terms, sandbox payments, and labeled analyzers stay labeled. We do not fake live infrastructure.',
  aboutWorkspacesTitle: 'Three workspaces',
  aboutWorkspacesBody:
    'Buyers submit projects. Providers answer opportunities. Blinkera operations runs the brokerage between them.',
  aboutWorkspaceAlt: 'Logistics representing separated marketplace workspaces',
  aboutAiTitle: 'AI with labels',
  aboutAiBody:
    'Analysis may use deterministic development, local NLP, or OpenAI when configured. Outputs stay labeled and require human approval before publish.',
  aboutAiAlt: 'Engineering context for AI-assisted evaluation',
  aboutNote: 'Blinkera is an intermediary. Contracting parties are disclosed before any binding agreement.',
  aboutCtaTitle: 'Explore the path that fits you',
  aboutCtaLede: 'Learn how buyers source, how providers respond, or start with the brokerage flow.',

  contactEyebrow: 'Contact',
  contactTitle: 'Contact Blinkera',
  contactLede:
    'Use the right channel for your role. We do not show a public form that pretends to send mail when delivery is not configured.',
  contactImageAlt: 'Operations desk representing support channels',
  contactSupport: 'Open support',
  contactJoin: 'Create an account',
  contactOps: 'Operations portal',
  contactChannelsTitle: 'Choose a channel',
  contactChannelsLede: 'Signed-in users get in-product support. New users start with an account. Staff use operations.',
  contactChannel1Title: 'In-product support',
  contactChannel1Body:
    'Buyers and providers who are signed in can open Support from their workspace for tickets and follow-up.',
  contactChannel2Title: 'New to Blinkera',
  contactChannel2Body: 'Create the account that matches your path — buyer or provider — then enter only that workspace.',
  contactChannel3Title: 'Blinkera staff',
  contactChannel3Body: 'Operations, finance, and platform staff use the staff portal with platform membership.',
  contactExpectTitle: 'What to expect',
  contactBody:
    'Support and operations channels stay inside authenticated product surfaces so access control and organization isolation remain intact.',
  contactExpect1: 'No fake “message sent” success when email infrastructure is unavailable.',
  contactExpect2: 'Workspace isolation stays enforced on the server, not only in the UI.',
  contactExpect3: 'If you need help choosing a path, start with FAQ or How it works.',
  contactNote: 'Public marketing pages explain the product. Account-specific help happens after sign-in.',

  faqEyebrow: 'FAQ',
  faqTitle: 'Frequently asked questions',
  faqLede: 'Clear answers about how Blinkera works today — without overselling unfinished infrastructure.',
  faqImageAlt: 'Professional team context for marketplace questions',
  faq1Q: 'Is Blinkera a freelancer marketplace?',
  faq1A: 'No. It is a B2B brokerage for companies and professional providers across many categories.',
  faq2Q: 'Does AI decide the winner automatically?',
  faq2A: 'No. AI advises. Operations and buyers make publishing and award decisions.',
  faq3Q: 'Are payments live?',
  faq3A: 'Sandbox payment recording exists. Live Paymob (or equivalent) is not configured yet — we do not fake paid states.',
  faq4Q: 'Can I be both buyer and provider?',
  faq4A: 'Yes, through separate organizations. Keep each company workspace distinct.',
  faq5Q: 'When do providers see my project?',
  faq5A:
    'Only after you approve analysis internally and Blinkera operations prepares and publishes an opportunity with eligibility matches.',
  faq6Q: 'Are my private details shown to providers?',
  faq6A: 'No. Matched providers see the public opportunity brief. Private buyer fields stay protected.',
  faq7Q: 'What does listing a provider mean?',
  faq7A: 'Listing makes a provider eligible for category matching. It is not verification and not an award of work.',
  faq8Q: 'Is Blinkera the contracting party?',
  faq8A: 'Blinkera is an intermediary. Contracting parties are disclosed before any binding agreement.',
  faqCtaTitle: 'Still deciding?',
  faqCtaLede: 'Create an account for your path, or open support after you sign in.',

  legalEyebrow: 'Legal',
  termsTitle: 'Terms of service',
  termsLede: 'Draft product terms for the Blinkera platform. This is not a substitute for legal counsel.',
  termsSection1Title: 'Platform role',
  termsSection1Body:
    'Blinkera provides software and brokerage workflows that connect buyers and providers. Commercial outcomes depend on human review, published opportunities, and recorded agreements.',
  termsSection2Title: 'Accounts and organizations',
  termsSection2Body:
    'Accounts must use accurate organization information. Misrepresentation, abuse, or attempts to bypass access controls may result in suspension.',
  termsSection3Title: 'Opportunities and proposals',
  termsSection3Body:
    'Publishing, shortlisting, and awarding remain under human control. AI assistance is advisory and must not be treated as an automatic award mechanism.',
  termsSection4Title: 'Commercial terms and commissions',
  termsSection4Body:
    'Commission policies are configurable and versioned. Schedules shown in product demos are experimental unless a negotiated policy applies.',
  termsSection5Title: 'Payments and records',
  termsSection5Body:
    'Payment states reflect configured infrastructure only. Sandbox or incomplete payment providers are labeled. Blinkera does not claim escrow success without licensed arrangements.',
  termsNote: 'Draft copy for product clarity. Replace with counsel-approved terms before production legal reliance.',

  privacyTitle: 'Privacy policy',
  privacyLede: 'Draft privacy summary for how Blinkera handles account and project data. Not legal advice.',
  privacySection1Title: 'What we process',
  privacySection1Body:
    'We process account identity, organization membership, project briefs, proposals, messages, and financial records needed to operate the marketplace.',
  privacySection2Title: 'Access control',
  privacySection2Body:
    'Access is organization-scoped and permission-checked on the server. Internal operations notes are not customer-visible by default.',
  privacySection3Title: 'AI processing',
  privacySection3Body:
    'AI providers may process prompts when configured. Deterministic or local NLP fallbacks are labeled. Do not upload secrets into project briefs.',
  privacySection4Title: 'Retention and purpose',
  privacySection4Body:
    'Data is retained to operate brokerage workflows, audit commercial actions, and support account security. Marketing pages do not invent additional data practices.',
  privacySection5Title: 'Your controls',
  privacySection5Body:
    'Use account security settings, organization membership controls, and in-product support for access questions after sign-in.',
  privacyNote: 'Draft copy for product clarity. Replace with counsel-approved privacy terms before production legal reliance.'
};

const arMarketing = {
  howEyebrow: 'كيف يعمل',
  howTitle: 'كيف تعمل بلينكيرا',
  howLede:
    'بلينكيرا بتحوّل فكرة بيزنس أو احتياج توريد لمتطلبات منظمة وفرص مطابقة وعروض مزودين قابلة للمقارنة — مع إشراف بشري من العمليات.',
  howImageAlt: 'عمليات مستودع ولوجستيات',
  howStepLabel: 'الخطوة {step}',
  howStep1Title: 'وصف الهدف',
  howStep1Body:
    'ابدأ بما تريد تحقيقه. الاكتشاف الموجّه بيسأل أسئلة مركّزة. مش محتاج مواصفات كاملة من أول يوم.',
  howStep1Alt: 'أرضية تصنيع تبدأ منها احتياجات المشتري',
  howStep2Title: 'مخطط ومتطلبات',
  howStep2Body:
    'بلينكيرا بتنظّم الشغل لمتطلبات عبر فئات زي التصنيع والبرمجيات واللوجستيات والخدمات المهنية.',
  howStep2Alt: 'تدفق لوجستي يمثل المتطلبات المنظمة',
  howStep3Title: 'العمليات بتنشر الفرص',
  howStep3Body:
    'كل متطلب معتمد يقدر يبقى فرصة مستقلة. المزودون المطابقون بيستلموا الشغل المناسب — مش صندوق وارد مفتوح.',
  howStep3Alt: 'فريق هندسي بيجهّز ردًا تجاريًا',
  howStep4Title: 'مقارنة العروض والقرار',
  howStep4Body:
    'المزودون بيقدّموا عروضًا بإصدارات. الذكاء الاصطناعي بيساعد في المقارنة؛ البشر بيعملوا التصفية والقرار. مفيش منح آلي.',
  howStep4Alt: 'العمليات بتراجع خيارات تجارية مطابقة',
  howModelTitle: 'ثلاثة سجلات عن قصد',
  howModelLede: 'المشروع والفرصة والعرض بيفضلوا منفصلين عشان الخصوصية والمطابقة والتاريخ التجاري يفضلوا واضحين.',
  howModelProjectTitle: 'المشروع',
  howModelProjectBody:
    'ملخص المشتري الخاص: الاحتياج وإشارات الميزانية والجدول والملاحظات الداخلية. المسودات جوه مؤسسة العميل.',
  howModelOpportunityTitle: 'الفرصة',
  howModelOpportunityBody: 'الملخص العام اللي العمليات بتجهّزه للمزودين المطابقين. حقول المشتري الخاصة تفضل محمية.',
  howModelProposalTitle: 'العرض',
  howModelProposalBody: 'عرض تجاري من المزود بالسعر والتسليم والشروط — مع سجل إصدارات.',
  howFlowTitle: 'مسار الوساطة',
  howFlowLede: 'من الفكرة لعروض قابلة للمقارنة من غير ما تدور على مزودين لوحدك.',
  howTrustTitle: 'إيه اللي بيفضل تحت السيطرة البشرية',
  howTrust1: 'نشر الفرصة يحتاج مراجعة عمليات بلينكيرا.',
  howTrust2: 'القوائم المختصرة والتوصيات تحتاج موافقة بشرية قبل قرار المشتري.',
  howTrust3: 'الأطراف المتعاقدة بتتوضّح قبل أي اتفاق ملزم.',
  howNote:
    'الذكاء الاصطناعي بيساعد في الاكتشاف والتنظيم والمطابقة والتقييم. المحللات الحتمية أو التجريبية بتبقى معلّمة — ومش بنقدّم منطق وهمي على إنه ذكاء اصطناعي حي.',
  howCtaTitle: 'اختَر مسارك',
  howCtaLede: 'المشترون بيبدأوا رحلة موجّهة. المزودون بينضموا لاستلام فرص مطابقة.',
  howCtaBuyer: 'ابدأ كمشتري',
  howCtaProvider: 'انضم كمزود',

  buyersEyebrow: 'للمشترين',
  buyersTitle: 'ورّد بتوجيه، مش بالتخمين',
  buyersLede:
    'استخدم بلينكيرا لما تحتاج منتجات أو تصنيع أو برمجيات أو لوجستيات أو خدمات مهنية — وتحتاج خطة واضحة قبل ما تلتزم.',
  buyersImageAlt: 'منشأة تصنيع لرحلات توريد المشتري',
  buyersCta: 'إنشاء حساب مشتري',
  buyersWhyTitle: 'ليه المشترين بيستخدموا بلينكيرا',
  buyersWhyLede: 'وساطة مُدارة بتخلي ملخصك خاص لحد اللحظة الصح، وبعدين بتجيب عروض قابلة للمقارنة تحت إشراف بشري.',
  buyersFeature1Title: 'خاص لحد النشر',
  buyersFeature1Body:
    'مسودات المشروع بتفضل جوه مؤسسة العميل. المزودون بيشوفوا ملخص الفرصة العام بعد ما العمليات تنشره بس.',
  buyersFeature2Title: 'اكتشاف موجّه',
  buyersFeature2Body: 'لو الخطة لسه بتتشكّل، جاوب سؤال واضح في كل مرة. «لسه مش عارف» بداية مقبولة.',
  buyersFeature3Title: 'عروض قابلة للمقارنة',
  buyersFeature3Body: 'المزودون المطابقون بيردوا بعروض تجارية منظمة تقدر تقارنها — مع مراجعة بلينكيرا عند الحاجة.',
  buyersJourneyTitle: 'رحلة المشتري',
  buyersJourneyLede: 'من أول فكرة للقائمة المختصرة من غير خلط أدوار المشتري والمزود والعمليات.',
  buyersStep1Title: 'أنشئ مؤسسة عميل',
  buyersStep1Body: 'وثّق بريدك، وبعدين افتح مساحة شركة مشتري. شركات المشتري والمزود بتفضل منفصلة عن قصد.',
  buyersStep2Title: 'وصف الاحتياج أو ابدأ الاكتشاف',
  buyersStep2Body: 'أرسل مشروعًا بما تعرفه، أو استخدم الاكتشاف الموجّه لو اتجاه البيزنس لسه مفتوح.',
  buyersStep3Title: 'اعتمد التحليل واستنى المطابقة',
  buyersStep3Body: 'بعد الاعتماد الداخلي، عمليات بلينكيرا تقدر تجهّز وتنشر فرصًا للمزودين المدرجين المؤهلين.',
  buyersStep4Title: 'راجع العروض المختصرة',
  buyersStep4Body: 'قارن العروض، اطلب توضيحات، وقرّر بتاريخ تجاري واضح — من غير منح آلي.',
  buyersFitTitle: 'مناسب للحالات دي',
  buyersPoint1: 'ملخص المشروع يفضل خاص لحد نشر الفرصة',
  buyersPoint2: 'اكتشاف موجّه لو الخطة لسه بتتشكّل',
  buyersPoint3: 'عروض قابلة للمقارنة مع إشراف العمليات',
  buyersPoint4: 'فصل واضح بين مساحة شركتك وشركات المزودين',
  buyersNote: 'بلينكيرا وسيط. القرار التجاري النهائي لك بعد المراجعة البشرية.',
  buyersCtaTitle: 'جاهز تبدأ التوريد؟',
  buyersCtaLede: 'أنشئ حساب مشتري، افتح مساحة الشركة، ووصف أول احتياج.',

  providersEyebrow: 'للمزودين',
  providersTitle: 'استلم شغل مطابق، مش ضوضاء',
  providersLede: 'المصانع والورش والموردون والوكالات والشركات المهنية بيستلموا فرص مطابقة للفئة — مش ليدز سبام.',
  providersImageAlt: 'فريق هندسي وإنتاج يمثل المزودين',
  providersCta: 'إنشاء حساب مزود',
  providersDirectoryCta: 'تصفح الدليل العام',
  providersWhyTitle: 'ليه المزودين بينضموا لبلينكيرا',
  providersWhyLede: 'صرف وقتك على فرص مناسبة بملخصات واضحة وردود تجارية بإصدارات.',
  providersFeature1Title: 'مطابقة حسب القدرة',
  providersFeature1Body: 'سجّل فئاتك وقدراتك عشان العمليات تقدر تطابقك بفرص منشورة مناسبة.',
  providersFeature2Title: 'عروض منظمة',
  providersFeature2Body: 'رد بالشروط والتسليم والتسعير بصيغة يقدر المشتري يقارنها — مع سجل إصدارات.',
  providersFeature3Title: 'تتبع تجاري صادق',
  providersFeature3Body: 'تتبّع المعاملات والعمولات والمدفوعات بحالات واضحة. مش بنختلق نجاح دفع.',
  providersJourneyTitle: 'رحلة المزود',
  providersJourneyLede: 'من ملف الشركة للعرض من غير صندوق وارد عام مفتوح.',
  providersStep1Title: 'أنشئ مؤسسة مزود',
  providersStep1Body: 'وثّق البريد، وبعدين أنشئ شركة مزود. خلّيها منفصلة عن أي مؤسسة مشتري عندك.',
  providersStep2Title: 'كمّل الملف وأدرجه',
  providersStep2Body: 'ضيف القدرات والفئات. الإدراج بيخلّيك مؤهل للمطابقة — مش تحقق ومش منح شغل.',
  providersStep3Title: 'استلم فرص مطابقة',
  providersStep3Body: 'لما العمليات تنشر فرصة مطابقة، المزودون المدرجون المؤهلون يقدروا يفتحوا الملخص العام ويردوا.',
  providersStep4Title: 'قدّم وعدّل العروض',
  providersStep4Body: 'ابعت عرضًا تجاريًا، وعدّله عند الحاجة، وسيب مسار إصدارات واضح للتفاوض والمراجعة.',
  providersFitTitle: 'إيه اللي المزود الناجح بيجهّزه',
  providersPoint1: 'سجّل القدرات وأهلية الفئة بوضوح',
  providersPoint2: 'رد بعروض تجارية بإصدارات',
  providersPoint3: 'تتبّع المعاملات والعمولات والمدفوعات بصدق',
  providersPoint4: 'خلّي بيانات الشركة دقيقة للمطابقة والثقة',
  providersNote: 'إدراج المزود مش تحقق ومش ضمان منح. المطابقة تعتمد على توافق الفئة ونشر العمليات.',
  providersCtaTitle: 'انضم كمزود مدرج',
  providersCtaLede: 'أنشئ شركة المزود، كمّل الملف، واستعد لفرص مطابقة.',

  aboutEyebrow: 'عن بلينكيرا',
  aboutTitle: 'عن بلينكيرا',
  aboutLede: 'بلينكيرا سوق B2B مُدار ووسيط تجاري بيركّز على تحويل الأفكار لتوريد قابل للتنفيذ.',
  aboutImageAlt: 'عمليات صناعية تمثل وساطة بلينكيرا',
  aboutStoryTitle: 'إيه اللي بلينكيرا بتبنيه',
  aboutBody1:
    'بفصل مساحات المشتري والمزود والعمليات عشان كل طرف يفضل في مساره — مع عزل مؤسسات على مستوى الخادم.',
  aboutBody2:
    'الذكاء الاصطناعي بيساعد في الاكتشاف والتنظيم والمطابقة والتقييم. البشر بينشروا الفرص ويعتمدوا المنح. مش بنقدّم منطق وهمي على إنه ذكاء اصطناعي حي ولا بنختلق نجاح دفع.',
  aboutBody3:
    'المنتج مصمم لجدية تجارية حقيقية: ملخصات خاصة، فرص مطابقة، عروض قابلة للمقارنة، وإفصاح وسيط شفاف قبل الاتفاقات الملزمة.',
  aboutPillarsTitle: 'إزاي بنشتغل',
  aboutPillarsLede: 'الثقة من أدوار واضحة، ووسم صادق للذكاء الاصطناعي، وسيطرة بشرية على النشر والمنح.',
  aboutPillar1Title: 'فصل الأدوار',
  aboutPillar1Body: 'العملاء والمزودون وموظفو بلينكيرا بيشتغلوا في مساحات مختلفة بصلاحيات مختلفة.',
  aboutPillar2Title: 'إشراف بشري',
  aboutPillar2Body: 'النشر والمنح تحت مراجعة بشرية. الذكاء الاصطناعي بيستشير؛ ومش بيقرر الفائز لوحده.',
  aboutPillar3Title: 'صدق تجاري',
  aboutPillar3Body: 'الشروط المسودة ومدفوعات الصندوق والمحللات المعلّمة بتفضل معلّمة. مش بنزوّر بنية حية.',
  aboutWorkspacesTitle: 'ثلاث مساحات',
  aboutWorkspacesBody: 'المشترون بيبعتوا مشاريع. المزودون بيردوا على الفرص. عمليات بلينكيرا بتشغّل الوساطة بينهم.',
  aboutWorkspaceAlt: 'لوجستيات تمثل مساحات السوق المنفصلة',
  aboutAiTitle: 'ذكاء اصطناعي بوسم واضح',
  aboutAiBody:
    'التحليل ممكن يستخدم تطويرًا حتميًا أو NLP محلي أو OpenAI عند الضبط. النتائج معلّمة وتحتاج موافقة بشرية قبل النشر.',
  aboutAiAlt: 'سياق هندسي للتقييم بمساعدة الذكاء الاصطناعي',
  aboutNote: 'بلينكيرا وسيط. الأطراف المتعاقدة بتتوضّح قبل أي اتفاق ملزم.',
  aboutCtaTitle: 'استكشف المسار المناسب ليك',
  aboutCtaLede: 'اتعلم إزاي المشتري بيورّد، وإزاي المزود بيرد، أو ابدأ بمسار الوساطة.',

  contactEyebrow: 'تواصل',
  contactTitle: 'تواصل مع بلينكيرا',
  contactLede: 'استخدم القناة الصح لدورك. مش بنعرض فورم عام بيبوّظ إنه بيبعت إيميل لو التسليم مش مضبوط.',
  contactImageAlt: 'مكتب عمليات يمثل قنوات الدعم',
  contactSupport: 'فتح الدعم',
  contactJoin: 'إنشاء حساب',
  contactOps: 'بوابة العمليات',
  contactChannelsTitle: 'اختَر قناة',
  contactChannelsLede: 'المستخدمون المسجّلون بيلاقوا دعم جوه المنتج. الجدد بيبدأوا بحساب. الموظفون بيستخدموا العمليات.',
  contactChannel1Title: 'الدعم داخل المنتج',
  contactChannel1Body: 'المشترون والمزودون بعد تسجيل الدخول يقدروا يفتحوا الدعم من مساحتهم للتذاكر والمتابعة.',
  contactChannel2Title: 'جديد على بلينكيرا',
  contactChannel2Body: 'أنشئ الحساب اللي يناسب مسارك — مشتري أو مزود — وبعدين ادخل المساحة دي بس.',
  contactChannel3Title: 'فريق بلينكيرا',
  contactChannel3Body: 'العمليات والمالية وإدارة المنصة بيستخدموا بوابة الموظفين بعضوية المنصة.',
  contactExpectTitle: 'إيه اللي تتوقعه',
  contactBody: 'قنوات الدعم والعمليات بتفضل جوه واجهات موثّقة عشان التحكم في الوصول وعزل المؤسسات يفضلوا سليمين.',
  contactExpect1: 'مفيش نجاح وهمي «اتبعتت الرسالة» لو بنية الإيميل غير متاحة.',
  contactExpect2: 'عزل المساحات متفرض على الخادم، مش في الواجهة بس.',
  contactExpect3: 'لو محتاج مساعدة تختار مسار، ابدأ بالأسئلة الشائعة أو كيف يعمل.',
  contactNote: 'صفحات التسويق بتشرح المنتج. المساعدة الخاصة بالحساب بتحصل بعد تسجيل الدخول.',

  faqEyebrow: 'الأسئلة الشائعة',
  faqTitle: 'الأسئلة الشائعة',
  faqLede: 'إجابات واضحة عن طريقة عمل بلينكيرا النهاردة — من غير مبالغة في بنية لسه مش جاهزة.',
  faqImageAlt: 'سياق فريق مهني لأسئلة السوق',
  faq1Q: 'هل بلينكيرا سوق فريلانسر؟',
  faq1A: 'لا. هي وساطة B2B للشركات والمزودين المهنيين عبر فئات كتير.',
  faq2Q: 'هل الذكاء الاصطناعي بيقرر الفائز لوحده؟',
  faq2A: 'لا. الذكاء الاصطناعي بيستشير. العمليات والمشتري هما اللي بيقرروا النشر والمنح.',
  faq3Q: 'هل المدفوعات حية؟',
  faq3A: 'تسجيل دفع صندوق موجود. Paymob الحي (أو بديله) لسه مش مضبوط — ومش بنزوّر حالات مدفوعة.',
  faq4Q: 'أقدر أبقى مشتري ومزود معًا؟',
  faq4A: 'أيوه عبر مؤسسات منفصلة. خلّي كل مساحة شركة مستقلة.',
  faq5Q: 'إمتى المزودون بيشوفوا مشروعي؟',
  faq5A: 'بعد ما تعتمد التحليل داخليًا وتجهّز عمليات بلينكيرا فرصة وتنشرها مع مطابقة أهلية.',
  faq6Q: 'هل تفاصيلي الخاصة بتظهر للمزودين؟',
  faq6A: 'لا. المزودون المطابقون بيشوفوا ملخص الفرصة العام. حقول المشتري الخاصة محمية.',
  faq7Q: 'إيه معنى إدراج مزود؟',
  faq7A: 'الإدراج بيخلّي المزود مؤهل لمطابقة الفئة. مش تحقق ومش منح شغل.',
  faq8Q: 'هل بلينكيرا طرف التعاقد؟',
  faq8A: 'بلينكيرا وسيط. الأطراف المتعاقدة بتتوضّح قبل أي اتفاق ملزم.',
  faqCtaTitle: 'لسه بتقرر؟',
  faqCtaLede: 'أنشئ حساب لمسارك، أو افتح الدعم بعد تسجيل الدخول.',

  legalEyebrow: 'قانوني',
  termsTitle: 'شروط الخدمة',
  termsLede: 'مسودة شروط منتج لمنصة بلينكيرا. مش بديل عن استشارة قانونية.',
  termsSection1Title: 'دور المنصة',
  termsSection1Body:
    'بلينكيرا بتوفّر برمجيات ومسارات وساطة بتربط المشترين والمزودين. النتائج التجارية تعتمد على المراجعة البشرية والفرص المنشورة والاتفاقات المسجّلة.',
  termsSection2Title: 'الحسابات والمؤسسات',
  termsSection2Body:
    'الحسابات لازم تستخدم معلومات مؤسسة دقيقة. التضليل أو الإساءة أو محاولة تجاوز التحكم في الوصول ممكن تؤدي للإيقاف.',
  termsSection3Title: 'الفرص والعروض',
  termsSection3Body:
    'النشر والتصفية والمنح بيفضلوا تحت السيطرة البشرية. مساعدة الذكاء الاصطناعي استشارية ومش آلية منح تلقائي.',
  termsSection4Title: 'الشروط التجارية والعمولات',
  termsSection4Body:
    'سياسات العمولة قابلة للتهيئة وبإصدارات. الجداول المعروضة في العروض التجريبية تجريبية إلا لو فيه سياسة متفاوض عليها.',
  termsSection5Title: 'المدفوعات والسجلات',
  termsSection5Body:
    'حالات الدفع بتعكس البنية المضبوطة بس. مزودو الدفع الصندوق أو غير المكتملين بيتم وسمهم. بلينكيرا مش بتدّعي نجاح ضمان من غير ترتيبات مرخّصة.',
  termsNote: 'مسودة للتوضيح المنتج. استبدلها بشروط معتمدة من مستشار قانوني قبل الاعتماد الإنتاجي.',

  privacyTitle: 'سياسة الخصوصية',
  privacyLede: 'ملخص خصوصية مسودة لطريقة تعامل بلينكيرا مع بيانات الحساب والمشروع. مش نصيحة قانونية.',
  privacySection1Title: 'إيه اللي بنعالجه',
  privacySection1Body:
    'بنعالج هوية الحساب وعضوية المؤسسة وملخصات المشاريع والعروض والرسائل والسجلات المالية اللازمة لتشغيل السوق.',
  privacySection2Title: 'التحكم في الوصول',
  privacySection2Body:
    'الوصول محدود بالمؤسسة ومتحقق على الخادم. ملاحظات العمليات الداخلية مش ظاهرة للعميل بشكل افتراضي.',
  privacySection3Title: 'معالجة الذكاء الاصطناعي',
  privacySection3Body:
    'مزودو الذكاء الاصطناعي ممكن يعالجوا المدخلات عند الضبط. البدائل الحتمية أو NLP المحلي معلّمة. متبعتش أسرار جوه ملخصات المشروع.',
  privacySection4Title: 'الاحتفاظ والغرض',
  privacySection4Body:
    'البيانات بتتحتفظ لتشغيل مسارات الوساطة ومراجعة الإجراءات التجارية ودعم أمان الحساب. صفحات التسويق مش بتختلق ممارسات بيانات إضافية.',
  privacySection5Title: 'ضوابطك',
  privacySection5Body:
    'استخدم إعدادات أمان الحساب وضوابط عضوية المؤسسة والدعم داخل المنتج لأسئلة الوصول بعد تسجيل الدخول.',
  privacyNote: 'مسودة للتوضيح المنتج. استبدلها بسياسة خصوصية معتمدة من مستشار قانوني قبل الاعتماد الإنتاجي.'
};

for (const [filePath, marketing] of [
  [enPath, enMarketing],
  [arPath, arMarketing]
]) {
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  data.Marketing = marketing;
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`updated ${filePath.pathname} keys=${Object.keys(marketing).length}`);
}
