import { z } from 'zod';
import {
  applyBriefPatches,
  briefFieldProvenances,
  briefFieldStatuses,
  calculateDiscoveryMetrics,
  deriveBriefRequirements,
  detectUserHelpIntent,
  extractStructuredPatchesFromMessage,
  isValidBriefFieldPath,
  upsertDynamicCriteria,
  type BriefContradiction,
  type BriefPatchItem,
  type BriefSectionKey,
  type DiscoveryProgressMetrics,
  type DynamicCriterionInput,
  type LiveBusinessBrief
} from '@blinkera/domain/conversational-discovery';
import {
  buildQuestionContext,
  generateBusinessInsights,
  sanitizeUntrustedDocumentText,
  type BusinessInsight,
  type DiscoveryQuestionContext
} from '@blinkera/domain/discovery-intelligence';
import { readAiEnvironment, sanitizeAiErrorMessage, type AiEnvironment } from './config';
import { clipStringArray, clipText } from './json-normalize';
import { generateLiveJson, isLiveLlmConfigured, isLiveLlmProvider } from './live-llm';
import { estimateUsdCost } from './pricing';
import { getPrompt, promptVersionLabel } from './prompt-registry';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

export type DiscoveryChatHistoryItem = {
  role: 'user' | 'assistant' | 'system';
  content: string;
};

const ARABIC_SCRIPT = /[\u0600-\u06FF]/;
const LATIN_SCRIPT = /[A-Za-z]/;

/** Reply in Arabic when the customer writes Arabic, even if the page locale is English. */
export function resolveDiscoveryReplyLocale(
  sessionLocale: string,
  latestUserMessage: string,
  messages: DiscoveryChatHistoryItem[] = []
): 'en' | 'ar' {
  if (ARABIC_SCRIPT.test(latestUserMessage)) return 'ar';
  const conversationHasArabic = messages.some(
    (message) => message.role === 'user' && ARABIC_SCRIPT.test(message.content)
  );
  if (conversationHasArabic && !LATIN_SCRIPT.test(latestUserMessage)) return 'ar';
  if (LATIN_SCRIPT.test(latestUserMessage) && sessionLocale !== 'ar') return 'en';
  return sessionLocale === 'ar' ? 'ar' : 'en';
}

export type RunConversationalDiscoveryInput = {
  locale: 'en' | 'ar' | string;
  currentBrief: LiveBusinessBrief;
  messages: DiscoveryChatHistoryItem[];
  latestUserMessage: string;
  attachmentContext?: {
    attachmentId: string;
    fileName: string;
    extractedText: string;
  } | null;
  researchContext?: string | null;
};

export type ConversationalDiscoveryResult = {
  status: 'ok';
  adapter: 'deterministic_dev' | 'openai' | 'gemini';
  requestedProvider: AiEnvironment['provider'];
  fallbackReason: string | null;
  aiError: string | null;
  promptVersion: string;
  reply: string;
  followUpChips: string[];
  questionContext: DiscoveryQuestionContext;
  insights: BusinessInsight[];
  documentInjectionDetected?: boolean;
  brief: LiveBusinessBrief;
  metrics: DiscoveryProgressMetrics;
  changedFields: string[];
  newContradictions: BriefContradiction[];
  recommendedAction: 'continue_chat' | 'confirm_brief' | 'ready_for_blueprint';
};

const llmPatchSchema = z.object({
  section: z.enum([
    'overview',
    'productOrService',
    'budgetAndResources',
    'executionRequirements',
    'timeline',
    'additionalInfo'
  ]),
  field: z.string().min(2).max(40),
  value: z.string().min(1).max(2000),
  status: z.enum(briefFieldStatuses),
  provenance: z.enum(briefFieldProvenances),
  confidence: z.number().int().min(0).max(100).optional(),
  intentionalCorrection: z.boolean().optional()
});

const llmDynamicCriterionSchema = z.object({
  key: z.string().min(2).max(64),
  label: z.string().min(2).max(120),
  labelAr: z.string().max(120).optional(),
  description: z.string().max(400).optional(),
  value: z.string().max(4000).optional(),
  status: z.enum(briefFieldStatuses).optional(),
  provenance: z.enum(briefFieldProvenances).optional(),
  importance: z.enum(['critical', 'high', 'medium', 'low']).optional(),
  mandatory: z.boolean().optional(),
  notApplicable: z.boolean().optional(),
  confidence: z.number().int().min(0).max(100).optional(),
  dependencies: z.array(z.string().max(64)).max(6).optional()
});

const llmChatResponseSchema = z.object({
  reply: z.string().min(4).max(4000),
  briefTitle: z.string().max(160).optional(),
  whyItMatters: z.string().max(500).optional(),
  detectedIntents: z.array(z.string().max(64)).max(8).default([]),
  extractedUpdates: z.array(llmPatchSchema).max(20).default([]),
  dynamicCriteria: z.array(llmDynamicCriterionSchema).max(12).default([]),
  consultantAdvice: z.string().max(1500).nullable().optional(),
  assumptions: z.array(z.string().max(300)).max(8).default([]),
  conversationSummary: z.string().max(2500).optional(),
  readinessRecommendation: z
    .object({
      readyToFinalize: z.boolean(),
      missingReason: z.string().max(500).nullable().optional()
    })
    .optional(),
  followUpChips: z.array(z.string().max(120)).max(6).default([])
});

function summarizeOlderMessages(messages: DiscoveryChatHistoryItem[]): string | null {
  if (messages.length <= 14) return null;
  const older = messages.slice(0, messages.length - 12);
  const buyerHighlights = older
    .filter((m) => m.role === 'user')
    .map((m) => m.content.trim().replace(/\s+/g, ' ').slice(0, 400))
    .slice(-10);
  if (buyerHighlights.length === 0) return null;
  return `Earlier buyer messages (${older.length} turns): ${buyerHighlights.join(' | ')}`;
}

function prepareMessageForLlm(rawMessage: string): {
  text: string;
  wasCondensed: boolean;
  originalLength: number;
} {
  const MAX_DIRECT_CHARS = 24_000;
  if (rawMessage.length <= MAX_DIRECT_CHARS) {
    return { text: rawMessage, wasCondensed: false, originalLength: rawMessage.length };
  }
  const head = rawMessage.slice(0, 16_000);
  const tail = rawMessage.slice(-7_000);
  return {
    text: `${head}\n\n[... middle excerpt omitted for model window; ${rawMessage.length} total characters — full message preserved in database ...]\n\n${tail}`,
    wasCondensed: true,
    originalLength: rawMessage.length
  };
}

export function buildWelcomeDiscoveryMessage(locale: string): string {
  if (locale === 'ar') {
    return 'احكيلي إيه اللي عايز تبنيه أو إيه احتياج شركتك بكلامك العادي، حتى لو لسه معندكش كل التفاصيل. هرتّبلك المتطلبات وأوضحلك إيه اللي ناقص خطوة بخطوة.';
  }
  return "Tell me what you're trying to build or what your business needs. You can explain everything in your own words, even if you don't have all the details yet. I'll help organize your requirements and identify what's missing.";
}

function buildConsultantHelpReply(
  topic: 'gsm' | 'moq' | 'budget' | 'manufacturing' | 'timeline' | 'general',
  locale: string
): { reply: string; chips: string[]; suggestedPatches: BriefPatchItem[] } {
  const isAr = locale === 'ar';

  if (topic === 'gsm') {
    return {
      reply: isAr
        ? 'الـ GSM معناها «جرام لكل متر مربع» وبتقيس تقُل وخامة القماش:\n• 160–180 GSM: قطن خفيف للاستخدام الصيفي اليومي.\n• 200–220 GSM: خامة متوسطة مناسبة لمعظم التيشيرتات الكاجوال.\n• 240–280 GSM: خامة تقيلة فاخرة شائعة جدًا في الـ Oversized Streetwear.\n\nتحب نبدأ باقتراح 220–240 GSM (هسيبها كـ «اقتراح» لحد ما تأكدها)، ولا تفضّل خامة أخف؟'
        : 'GSM stands for "grams per square meter" and measures fabric weight and feel:\n• 160–180 GSM: lightweight everyday summer cotton.\n• 200–220 GSM: midweight standard casual T-shirts.\n• 240–280 GSM: heavyweight structured drape — very common for oversized streetwear.\n\nWould you like me to note 220–240 GSM cotton as a starting suggestion (you can change or confirm it anytime), or do you prefer lighter fabric?',
      chips: isAr
        ? ['220–240 GSM (Oversized متوسط لتقيل)', '180–200 GSM (صيفي خفيف)', '260+ GSM (تقيل فاخر)']
        : ['220–240 GSM (structured oversized)', '180–200 GSM (lightweight summer)', '260+ GSM (heavyweight streetwear)'],
      suggestedPatches: [
        {
          section: 'productOrService',
          field: 'technicalSpecs',
          value: 'Suggested starting fabric weight: 220–240 GSM combed cotton (needs buyer confirmation)',
          status: 'suggested',
          provenance: 'ai_suggested',
          confidence: 55
        }
      ]
    };
  }

  if (topic === 'moq') {
    return {
      reply: isAr
        ? 'الـ MOQ معناها «أقل كمية طلب» بيقبلها المصنع عشان يشغّل خط الإنتاج (غالبًا بتتحسب لكل لون أو تصميم).\nلبراند جديد بميزانية محدودة، الأفضل تبدأ بدفعة تجريبية صغيرة (مثلًا 50–150 قطعة) بعد اعتماد العينات عشان تقلّل المخاطرة.\n\nهل يناسبك نكتب «دفعة تجريبية صغيرة بعد العينات» كهدف أولي؟'
        : 'MOQ means "Minimum Order Quantity" — the smallest batch a factory will produce per design or color.\nFor a new brand, starting with a small pilot batch after sample approval reduces upfront risk.\n\nWould you like to target a small pilot batch after samples first, or do you have a specific unit count in mind?',
      chips: isAr
        ? ['ابدأ بالعينات ثم دفعة تجريبية صغيرة', 'حوالي 100–300 قطعة', 'أكثر من 500 قطعة']
        : ['Samples first, then small pilot batch', 'Around 100–300 units', '500+ units'],
      suggestedPatches: []
    };
  }

  if (topic === 'budget') {
    return {
      reply: isAr
        ? 'ولا يهمك لو لسه مش محدد رقم نهائي. الميزانية التقديرية بتساعدنا نختار نموذج التنفيذ المناسب (عينات وإنتاج محدود ولا تصنيع كامل). تقدر تكتب نطاق تقريبي والعملة (مثلًا: 50,000 جنيه أو 5,000 دولار)، ومش بنعتبره التزام نهائي.'
        : 'No problem if you do not have an exact figure yet. An approximate budget range with currency (for example, EGP 50,000 or USD 5,000) helps us recommend realistic scope and vendor types rather than over-scoping. What rough starting range feels comfortable?',
      chips: isAr
        ? ['حوالي 50,000 جنيه', 'حوالي 150,000 جنيه', 'أكثر من 500,000 جنيه', 'لسه محتاج تحديد نطاق مبدئي']
        : ['Around EGP 50,000', 'Around EGP 150,000', 'EGP 500,000+', 'Around USD 5,000'],
      suggestedPatches: []
    };
  }

  if (topic === 'manufacturing') {
    return {
      reply: isAr
        ? 'في مشاريع التصنيع، الخطوات عادةً بتتقسم لمراحل منفصلة عشان كل مزوّد خدمة يقدّم عرض واضح:\n1. التصميم والـ Tech Pack (المقاسات والخامات).\n2. عمل عينات (Sampling) للتأكد من الجودة.\n3. الإنتاج الفعلي + التغليف.\n\nتحب نبدأ بالعينات والتصميم الأول قبل الإنتاج الكامل؟'
        : 'Manufacturing projects work best when separated into clear stages so providers can quote accurately:\n1. Design & technical pack (measurements, materials).\n2. Sampling & prototyping to validate quality.\n3. Production run & packaging.\n\nWould you like to start with design + sampling before committing to full production?',
      chips: isAr
        ? ['نعم، عينات الأول ثم إنتاج', 'عندي التصميم وجاهز للعينات', 'بدور على جاهز (Wholesale) بدل التصنيع']
        : ['Yes, design + samples then production', 'I have designs, need sampling & factory', 'Prefer ready-made wholesale instead'],
      suggestedPatches: []
    };
  }

  if (topic === 'timeline') {
    return {
      reply: isAr
        ? 'مفيش مشكلة لو الميعاد مرن. تحديد إن الإطلاق مستعجل (خلال أسابيع) أو مرن (خلال 2–3 شهور) بيساعدنا نختار مزوّدين عندهم طاقة متاحة. تحب الإطلاق يكون إمتى تقريبًا؟'
        : 'Flexible timing is totally fine. Knowing whether you want to launch urgently (within weeks) or comfortably (2–3 months) helps match providers with available capacity. What timeframe are you aiming for?',
      chips: isAr
        ? ['مستعجل (خلال شهر)', 'خلال 2–3 شهور', 'مرن بدون ميعاد محدد']
        : ['Urgent (within 1 month)', 'Within 2–3 months', 'Flexible timeline'],
      suggestedPatches: []
    };
  }

  return {
    reply: isAr
      ? 'مفيش مشكلة خالص — خلينا نبدأ بخطوة واحدة بسيطة. إيه المنتج أو الخدمة اللي بتفكّر فيها، أو إيه المجال اللي حابب تبدأ فيه (ملابس، أكل ومشروبات، برمجة، أثاث، خدمات للشركات...)؟'
      : 'That is completely fine — let us start with one simple question. What product, service, or industry are you leaning toward (for example: clothing brand, food & beverage, software/app, furniture, or sourcing for an existing company)?',
    chips: isAr
      ? ['براند ملابس في مصر', 'مشروع أكل / كافيه', 'تطبيق أو منصة إلكترونية', 'توريد لمشروع قائم']
      : ['Launch a clothing brand', 'Food / cafe business', 'Build a software app or platform', 'Source suppliers for an existing company'],
    suggestedPatches: []
  };
}

function buildNextQuestionForBrief(
  brief: LiveBusinessBrief,
  metrics: DiscoveryProgressMetrics,
  changedFields: string[],
  newContradictions: BriefContradiction[],
  locale: string
): { reply: string; chips: string[]; recommendedAction: ConversationalDiscoveryResult['recommendedAction'] } {
  const isAr = locale === 'ar';

  // 1. Always surface contradictions first so the user clarifies before proceeding.
  if (newContradictions.length > 0) {
    const c = newContradictions[0];
    return {
      reply: isAr
        ? `لاحظت تغيير في (${c.field}): قبل كده كان "${c.previousValue}" ودلوقتي "${c.incomingValue}". حابب نعتمد "${c.incomingValue}" بشكل رسمي ولا نرجع للقيمة القديمة؟ تقدر تأكدها من الـ Business Brief على الجنب أو تكتبلي هنا.`
        : `I noticed a change to ${c.field}: previously it was "${c.previousValue}", and now you mentioned "${c.incomingValue}". Should we confirm "${c.incomingValue}" as the active requirement, or keep "${c.previousValue}"? You can also confirm or edit it directly in the Live Business Brief.`,
      chips: isAr
        ? [`اعتمد "${c.incomingValue}"`, `ارجع لـ "${c.previousValue}"`]
        : [`Confirm "${c.incomingValue}"`, `Keep "${c.previousValue}"`],
      recommendedAction: 'continue_chat'
    };
  }

  const capturedSummary = changedFields.length > 0
    ? (isAr
      ? `تم تحديث الـ Business Brief (${changedFields.length} حقول جديدة/محدّثة).`
      : `I've updated your Live Business Brief (${changedFields.length} field${changedFields.length > 1 ? 's' : ''} captured).`)
    : '';

  // 2. Ask the single highest-priority missing mandatory item.
  const nextMandatory = metrics.projectReadiness.mandatoryMissing[0];
  if (nextMandatory) {
    const prompts: Record<string, { en: string; ar: string; chipsEn: string[]; chipsAr: string[] }> = {
      objective: {
        en: 'What is the main goal you want this business or project to achieve?',
        ar: 'إيه الهدف الأساسي اللي عايز تحققه من المشروع أو البيزنس ده؟',
        chipsEn: ['Launch a new product brand', 'Find suppliers for an existing business', 'Build a new service or platform'],
        chipsAr: ['إطلاق براند منتج جديد', 'إيجاد موردين لشركة قائمة', 'بناء خدمة أو منصة جديدة']
      },
      description: {
        en: 'What exact product or service will you offer first?',
        ar: 'إيه بالظبط المنتج أو الخدمة اللي هتبدأ بيها؟',
        chipsEn: ['Physical consumer product', 'B2B manufacturing / raw materials', 'Digital / software service'],
        chipsAr: ['منتج ملموس للمستهلك', 'تصنيع أو خامات للشركات', 'خدمة رقمية أو برمجة']
      },
      location: {
        en: 'Where will you operate or need delivery (country / city), and do you prefer local suppliers or importing?',
        ar: 'فين مكان التشغيل أو التسليم (الدولة / المدينة)، وهل تفضّل موردين محليين ولا استيراد؟',
        chipsEn: ['Cairo, Egypt (local suppliers)', 'Egypt (open to import)', 'Saudi Arabia / UAE'],
        chipsAr: ['القاهرة، مصر (موردين محليين)', 'مصر (ممكن استيراد)', 'السعودية / الإمارات']
      },
      estimatedBudget: {
        en: 'What is your approximate starting budget (including currency)? This helps scope realistic providers and calculate Blinkera’s service fee transparently.',
        ar: 'إيه الميزانية المبدئية التقريبية للمشروع (مع العملة)؟ ده بيساعدنا نرشّح نطاق واقعي ونحسب رسوم خدمة بلينكيرا بشفافية.',
        chipsEn: ['EGP 50,000', 'EGP 150,000', 'USD 5,000', "I'm not sure yet"],
        chipsAr: ['50,000 جنيه', '150,000 جنيه', '5,000 دولار', 'مش متأكد لسه']
      },
      requiredServices: {
        en: 'Which services or providers do you need help with (for example: branding, product design, sampling, manufacturing, packaging, software, or logistics)?',
        ar: 'إيه الخدمات أو المزوّدين اللي محتاجهم بالظبط (مثلًا: براندينج، تصميم منتج، عينات، تصنيع، تغليف، برمجة، أو شحن)؟',
        chipsEn: ['Branding + Design + Samples + Manufacturing', 'Manufacturing & packaging only', 'Software development & UI/UX'],
        chipsAr: ['براندينج + تصميم + عينات + تصنيع', 'تصنيع وتغليف فقط', 'تطوير برمجيات وتصميم واجهات']
      }
    };
    const p = prompts[nextMandatory.field] ?? prompts.objective;
    return {
      reply: [capturedSummary, isAr ? p.ar : p.en].filter(Boolean).join('\n\n'),
      chips: isAr ? p.chipsAr : p.chipsEn,
      recommendedAction: 'continue_chat'
    };
  }

  // 3. All mandatory info captured! Check if timeline or technical specs would strengthen provider quotes.
  if (!brief.timeline.expectedLaunchDate.value) {
    return {
      reply: [
        capturedSummary,
        isAr
          ? 'كل المتطلبات الأساسية بقت جاهزة في الـ Business Brief! قبل ما ننتقل لمرحلة مراجعة المشروع، هل عندك ميعاد إطلاق أو تسليم مستهدف، ولا التوقيت مرن؟ (وتقدر كمان تؤكد الـ Brief وتكمل على طول).'
          : 'All mandatory details are now captured in your Live Business Brief! Before moving to review, do you have a target launch date or delivery timeline, or is timing flexible? (You can also confirm your brief and proceed anytime.)'
      ].filter(Boolean).join('\n\n'),
      chips: isAr
        ? ['خلال شهرين', 'خلال 3 شهور', 'التوقيت مرن — جاهز للمراجعة']
        : ['Within 2 months', 'Within 3 months', 'Flexible timeline — ready to review'],
      recommendedAction: metrics.projectReadiness.readyToProceed ? 'ready_for_blueprint' : 'confirm_brief'
    };
  }

  if (!brief.productOrService.technicalSpecs.value && brief.overview.industry.value.toLowerCase().includes('apparel')) {
    return {
      reply: [
        capturedSummary,
        isAr
          ? 'ممتاز جدًا! هل عندك مواصفات فنية مبدئية (زي نوع القماش أو الـ GSM أو الكمية الأولية)، ولا تحب أشرحلك الاختيارات المناسبة للـ Oversized T-shirts؟'
          : 'Great progress! Do you have any initial specifications in mind (such as fabric GSM, cotton type, or starter quantity), or would you like me to explain GSM and typical starter options?'
      ].filter(Boolean).join('\n\n'),
      chips: isAr
        ? ['اشرحلي يعني إيه GSM', 'ابدأ بالعينات + 100 قطعة', 'جاهز لتأكيد الـ Brief والمتابعة']
        : ['Explain what GSM means', 'Start with samples + 100 units', 'Ready to confirm brief & continue'],
      recommendedAction: metrics.projectReadiness.readyToProceed ? 'ready_for_blueprint' : 'confirm_brief'
    };
  }

  // 4. Ready!
  return {
    reply: [
      capturedSummary,
      isAr
        ? 'الـ Business Brief بتاعك جاهز للمراجعة! راجع الحقول والمتطلبات المستخرجة على الجنب (تقدر تعدّل أو تأكد أي بند)، ولما تكون جاهز اضغط على «تأكيد الـ Brief والانتقال للمشروع».'
        : 'Your Business Brief is ready for review! Check the structured sections and extracted requirements on the right (you can edit or confirm any item inline), and when ready click "Confirm Brief & Continue to Project".'
    ].filter(Boolean).join('\n\n'),
    chips: isAr
      ? ['عايز أضيف متطلب تاني', 'أضف تفاصيل الجودة والتغليف']
      : ['Add another requirement', 'Add packaging & quality notes'],
    recommendedAction: metrics.projectReadiness.readyToProceed ? 'ready_for_blueprint' : 'confirm_brief'
  };
}

/**
 * Runs one conversational Business Discovery turn:
 * 1. Extracts structured facts from the user's message (+ optional document context).
 * 2. Optionally calls live LLM (OpenAI/Gemini) for rich consultant reasoning & extraction.
 * 3. Validates every output with Zod, preserves provenance, detects contradictions,
 *    never silently promotes AI suggestions to customer_confirmed.
 * 4. Recalculates separate Information Completeness and Project Readiness metrics.
 */
export async function runConversationalDiscoveryTurn(
  input: RunConversationalDiscoveryInput,
  options: {
    environment?: Readonly<Record<string, string | undefined>>;
    usage?: AiUsageRecorder;
    organizationId?: string | null;
  } = {}
): Promise<ConversationalDiscoveryResult> {
  const env = readAiEnvironment(options.environment ?? process.env);
  const usage = options.usage ?? createMemoryAiUsageRecorder();
  const started = Date.now();
  const prompt = getPrompt('business-discovery.chat.v3');
  const promptVersion = promptVersionLabel('business-discovery.chat.v3');
  const locale = resolveDiscoveryReplyLocale(input.locale, input.latestUserMessage, input.messages);

  // Step 1: Sanitize untrusted document text (prompt-injection defense) before extraction or LLM.
  const sanitizedAttachment = input.attachmentContext?.extractedText
    ? sanitizeUntrustedDocumentText(input.attachmentContext.extractedText)
    : null;

  // Deterministic extraction from user message + sanitized attachment (tagged document_derived).
  const baselinePatches = extractStructuredPatchesFromMessage(input.latestUserMessage, input.currentBrief);
  const attachmentPatches: BriefPatchItem[] = sanitizedAttachment?.safeText
    ? extractStructuredPatchesFromMessage(sanitizedAttachment.safeText, input.currentBrief).map((p) => ({
        ...p,
        status: 'needs_clarification' as const,
        provenance: 'document_derived' as const,
        confidence: 70
      }))
    : [];

  const helpIntent = detectUserHelpIntent(input.latestUserMessage);
  const helpGuidance = helpIntent.needsHelp && helpIntent.topic
    ? buildConsultantHelpReply(helpIntent.topic, locale)
    : null;

  const combinedDeterministicPatches = [
    ...baselinePatches,
    ...attachmentPatches,
    ...(helpGuidance?.suggestedPatches ?? [])
  ];

  // Apply deterministic baseline first.
  const deterministicApplied = applyBriefPatches(input.currentBrief, combinedDeterministicPatches, {
    sourceAttachmentId: input.attachmentContext?.attachmentId ?? null
  });
  const deterministicBrief: LiveBusinessBrief = {
    ...deterministicApplied.brief,
    requirements: deriveBriefRequirements(deterministicApplied.brief)
  };
  const deterministicMetrics = calculateDiscoveryMetrics(deterministicBrief);
  const deterministicQuestionContext = buildQuestionContext(deterministicBrief, deterministicMetrics, locale);
  const deterministicInsights = generateBusinessInsights(deterministicBrief, deterministicMetrics, locale);

  const buildDeterministicFallback = (fallbackReason: string | null, aiError: string | null): ConversationalDiscoveryResult => {
    // If the user explicitly asked for explanation/help and didn't introduce a contradiction, lead with guidance.
    if (helpGuidance && deterministicApplied.newContradictions.length === 0 && baselinePatches.length === 0) {
      return {
        status: 'ok',
        adapter: 'deterministic_dev',
        requestedProvider: env.provider,
        fallbackReason,
        aiError,
        promptVersion,
        reply: helpGuidance.reply,
        followUpChips: helpGuidance.chips,
        questionContext: deterministicQuestionContext,
        insights: deterministicInsights,
        documentInjectionDetected: sanitizedAttachment?.injectionDetected ?? false,
        brief: deterministicBrief,
        metrics: deterministicMetrics,
        changedFields: deterministicApplied.changedFields,
        newContradictions: deterministicApplied.newContradictions,
        recommendedAction: deterministicMetrics.projectReadiness.readyToProceed ? 'ready_for_blueprint' : 'continue_chat'
      };
    }

    const next = buildNextQuestionForBrief(
      deterministicBrief,
      deterministicMetrics,
      deterministicApplied.changedFields,
      deterministicApplied.newContradictions,
      locale
    );
    return {
      status: 'ok',
      adapter: 'deterministic_dev',
      requestedProvider: env.provider,
      fallbackReason,
      aiError,
      promptVersion,
      reply: next.reply,
      followUpChips: next.chips,
      questionContext: deterministicQuestionContext,
      insights: deterministicInsights,
      documentInjectionDetected: sanitizedAttachment?.injectionDetected ?? false,
      brief: deterministicBrief,
      metrics: deterministicMetrics,
      changedFields: deterministicApplied.changedFields,
      newContradictions: deterministicApplied.newContradictions,
      recommendedAction: next.recommendedAction
    };
  };

  if (!isLiveLlmProvider(env.provider) || !isLiveLlmConfigured(env)) {
    const fallbackReason = env.provider === 'openai'
      ? 'OpenAI requested but OPENAI_API_KEY is not configured; using guided deterministic discovery.'
      : env.provider === 'gemini'
        ? 'Gemini requested but GEMINI_API_KEY is not configured; using guided deterministic discovery.'
        : null;
    await usage.record({
      provider: 'deterministic_dev',
      model: null,
      promptVersion,
      requestType: 'business_discovery_chat',
      inputTokens: null,
      outputTokens: null,
      estimatedCostUsd: null,
      durationMs: Date.now() - started,
      success: true,
      errorCode: fallbackReason ? `${env.provider}_credentials_missing` : null,
      organizationId: options.organizationId ?? null,
      projectId: null,
      createdAt: new Date()
    });
    return buildDeterministicFallback(fallbackReason, null);
  }

  try {
    const recentHistory = input.messages.slice(-12);
    const previousSummary = input.currentBrief.consultantState?.conversationSummary?.trim() || null;
    const olderConversationSummary = previousSummary ?? summarizeOlderMessages(input.messages);
    const preparedMessage = prepareMessageForLlm(input.latestUserMessage);
    // Keep interactive chat responsive while respecting Gemini's 10s minimum deadline:
    // fast per-model timeout so a 503/504 primary model fails over cleanly to a healthy fallback.
    const chatEnv: AiEnvironment = {
      ...env,
      timeoutMs: Math.max(12_000, Math.min(env.timeoutMs, 15_000)),
      maxRetries: 0
    };
    const live = await generateLiveJson({
      env: chatEnv,
      temperature: prompt.modelHints.temperature,
      system: `${prompt.systemInstructions.join(' ')} Write reply, followUpChips, whyItMatters, and consultantAdvice in ${locale === 'ar' ? 'Arabic' : 'English'} only.`,
      user: JSON.stringify({
        locale,
        replyLanguage: locale === 'ar' ? 'Arabic' : 'English',
        latestUserMessage: preparedMessage.text,
        messageMetadata: preparedMessage.wasCondensed
          ? { originalLength: preparedMessage.originalLength, condensed: true }
          : undefined,
        olderConversationSummary,
        conversationHistory: recentHistory,
        currentBrief: deterministicBrief,
        currentMetrics: deterministicMetrics,
        untrustedDocumentExcerpt: input.attachmentContext && sanitizedAttachment
          ? {
              fileName: input.attachmentContext.fileName,
              injectionWarning: sanitizedAttachment.injectionDetected,
              excerpt: sanitizedAttachment.safeText.slice(0, 6000)
            }
          : null,
        researchContext: input.researchContext?.slice(0, 1500) ?? null,
        outputContract: {
          reply: 'Natural, helpful consultant reply in the customer language (EN or AR). Acknowledge extracted facts, offer trade-off advice or explanations when helpful, and ask 0, 1, or at most 2 high-impact next questions.',
          whyItMatters: 'Optional 1-sentence explanation of why your next question or decision matters.',
          briefTitle: 'Optional short project title (<= 100 chars)',
          detectedIntents: ['e.g. product_manufacturing, budget_update, advice_request'],
          extractedUpdates: [
            {
              section: 'overview|productOrService|budgetAndResources|executionRequirements|timeline|additionalInfo',
              field: 'valid field name in that section',
              value: 'concise structured value',
              status: 'confirmed|suggested|inferred|needs_clarification|optional',
              provenance: 'customer_confirmed|ai_suggested|inferred|requires_confirmation|document_derived',
              confidence: 90,
              intentionalCorrection: false
            }
          ],
          dynamicCriteria: [
            {
              key: 'snake_case_criterion_key',
              label: 'Project-specific criterion name (EN)',
              labelAr: 'اسم المعيار بالعربية (اختياري)',
              description: 'Why this criterion matters for this specific project',
              value: 'captured value or empty string if still unknown',
              status: 'confirmed|suggested|inferred|missing|needs_clarification|optional',
              provenance: 'customer_confirmed|ai_suggested|inferred|unknown|requires_confirmation',
              importance: 'critical|high|medium|low',
              mandatory: true,
              notApplicable: false
            }
          ],
          consultantAdvice: 'Optional proactive consultant recommendation, risk callout, or trade-off comparison (null if none needed).',
          assumptions: ['Any explicit assumption behind your advice or scoping'],
          conversationSummary: 'Concise running summary preserving confirmed facts, decisions, corrections, and constraints.',
          readinessRecommendation: {
            readyToFinalize: false,
            missingReason: 'Concrete missing project details preventing finalization, or null ONLY when truly ready.'
          },
          followUpChips: ['Up to 4 short contextual reply options']
        }
      })
    });

    const raw = JSON.parse(live.content) as Record<string, unknown>;
    const rawUpdates = Array.isArray(raw.extractedUpdates) ? raw.extractedUpdates : [];
    const normalizedUpdates: BriefPatchItem[] = [];

    for (const item of rawUpdates.slice(0, 20)) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const section = clipText(obj.section, 40, '');
      const field = clipText(obj.field, 40, '');
      const value = clipText(obj.value, 2000, '');
      if (!isValidBriefFieldPath(section, field) || !value) continue;

      const rawProvenance = clipText(obj.provenance, 40, 'inferred');
      const provenance = (briefFieldProvenances as readonly string[]).includes(rawProvenance)
        ? (rawProvenance as BriefPatchItem['provenance'])
        : 'inferred';

      const rawStatus = clipText(obj.status, 40, 'inferred');
      let status: BriefPatchItem['status'] = (briefFieldStatuses as readonly string[]).includes(rawStatus)
        ? (rawStatus as BriefPatchItem['status'])
        : 'inferred';

      // Hard safety invariant: AI suggestions / inferences / document extractions can NEVER be silently marked confirmed.
      if (provenance === 'ai_suggested') {
        status = 'suggested';
      } else if (provenance === 'inferred') {
        status = 'inferred';
      } else if (provenance === 'document_derived' || provenance === 'requires_confirmation') {
        status = 'needs_clarification';
      }

      normalizedUpdates.push({
        section: section as BriefSectionKey,
        field,
        value,
        status,
        provenance,
        confidence: typeof obj.confidence === 'number' ? Math.min(100, Math.max(0, Math.round(obj.confidence))) : undefined,
        intentionalCorrection: obj.intentionalCorrection === true
      });
    }

    const rawCriteria = Array.isArray(raw.dynamicCriteria) ? raw.dynamicCriteria : [];
    const normalizedCriteria: DynamicCriterionInput[] = [];
    const validImportances = ['critical', 'high', 'medium', 'low'] as const;
    for (const item of rawCriteria.slice(0, 12)) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const key = clipText(obj.key, 64, '');
      const label = clipText(obj.label, 120, '');
      if (key.length < 2 || label.length < 2) continue;

      const rawProv = clipText(obj.provenance, 40, 'unknown');
      const provenance = (briefFieldProvenances as readonly string[]).includes(rawProv)
        ? (rawProv as BriefPatchItem['provenance'])
        : 'unknown';
      const rawSt = clipText(obj.status, 40, 'missing');
      const status = (briefFieldStatuses as readonly string[]).includes(rawSt)
        ? (rawSt as BriefPatchItem['status'])
        : 'missing';
      const rawImp = clipText(obj.importance, 16, 'medium');
      const importance = (validImportances as readonly string[]).includes(rawImp)
        ? (rawImp as 'critical' | 'high' | 'medium' | 'low')
        : 'medium';

      normalizedCriteria.push({
        key,
        label,
        labelAr: obj.labelAr ? clipText(obj.labelAr, 120) : undefined,
        description: obj.description ? clipText(obj.description, 400) : undefined,
        value: typeof obj.value === 'string' ? clipText(obj.value, 4000, '') : '',
        status,
        provenance,
        importance,
        mandatory: obj.mandatory === true || importance === 'critical',
        notApplicable: obj.notApplicable === true,
        confidence: typeof obj.confidence === 'number' ? Math.min(100, Math.max(0, Math.round(obj.confidence))) : undefined,
        dependencies: Array.isArray(obj.dependencies) ? clipStringArray(obj.dependencies, 6, 64) : undefined
      });
    }

    const rawReadinessRec =
      raw.readinessRecommendation && typeof raw.readinessRecommendation === 'object'
        ? (raw.readinessRecommendation as Record<string, unknown>)
        : null;

    const parsed = llmChatResponseSchema.safeParse({
      reply: clipText(raw.reply, 4000, ''),
      briefTitle: raw.briefTitle ? clipText(raw.briefTitle, 160) : undefined,
      whyItMatters: raw.whyItMatters ? clipText(raw.whyItMatters, 500) : undefined,
      detectedIntents: clipStringArray(raw.detectedIntents, 8, 64),
      extractedUpdates: normalizedUpdates,
      dynamicCriteria: normalizedCriteria,
      consultantAdvice: typeof raw.consultantAdvice === 'string' && raw.consultantAdvice.trim()
        ? clipText(raw.consultantAdvice, 1500)
        : null,
      assumptions: clipStringArray(raw.assumptions, 8, 300),
      conversationSummary: typeof raw.conversationSummary === 'string' && raw.conversationSummary.trim()
        ? clipText(raw.conversationSummary, 2500)
        : undefined,
      readinessRecommendation: rawReadinessRec
        ? {
            readyToFinalize: rawReadinessRec.readyToFinalize === true,
            missingReason: typeof rawReadinessRec.missingReason === 'string' && rawReadinessRec.missingReason.trim()
              ? clipText(rawReadinessRec.missingReason, 500)
              : null
          }
        : undefined,
      followUpChips: clipStringArray(raw.followUpChips, 6, 120)
    });

    if (!parsed.success) {
      throw new Error(`${live.provider} conversational discovery JSON failed schema validation.`);
    }

    const merged = applyBriefPatches(
      input.currentBrief,
      [...combinedDeterministicPatches, ...parsed.data.extractedUpdates],
      { sourceAttachmentId: input.attachmentContext?.attachmentId ?? null }
    );
    const withCriteria = upsertDynamicCriteria(merged.brief, parsed.data.dynamicCriteria, {
      sourceAttachmentId: input.attachmentContext?.attachmentId ?? null
    });
    const prevConsultantState = input.currentBrief.consultantState;
    const nextBrief: LiveBusinessBrief = {
      ...withCriteria.brief,
      title: parsed.data.briefTitle?.trim() || withCriteria.brief.title,
      requirements: deriveBriefRequirements(withCriteria.brief),
      consultantState: {
        detectedIntents: parsed.data.detectedIntents.length > 0
          ? parsed.data.detectedIntents
          : (prevConsultantState?.detectedIntents ?? []),
        consultantAdvice: parsed.data.consultantAdvice ?? prevConsultantState?.consultantAdvice ?? null,
        assumptions: parsed.data.assumptions.length > 0
          ? parsed.data.assumptions
          : (prevConsultantState?.assumptions ?? []),
        aiReadyToFinalize: parsed.data.readinessRecommendation?.readyToFinalize ?? false,
        aiMissingReason: parsed.data.readinessRecommendation
          ? (parsed.data.readinessRecommendation.readyToFinalize
              ? null
              : (parsed.data.readinessRecommendation.missingReason ?? null))
          : (prevConsultantState?.aiMissingReason ?? null),
        conversationSummary: parsed.data.conversationSummary?.trim()
          || prevConsultantState?.conversationSummary
          || ''
      }
    };
    const nextMetrics = calculateDiscoveryMetrics(nextBrief);
    const baseQuestionContext = buildQuestionContext(nextBrief, nextMetrics, locale);
    const questionContext: DiscoveryQuestionContext = parsed.data.whyItMatters
      ? { ...baseQuestionContext, whyItMatters: parsed.data.whyItMatters }
      : baseQuestionContext;
    const insights = generateBusinessInsights(nextBrief, nextMetrics, locale);
    const liveReplyIsArabic = ARABIC_SCRIPT.test(parsed.data.reply);
    const localizedFallback = locale === 'ar' && !liveReplyIsArabic
      ? buildDeterministicFallback(null, null)
      : null;

    const estimatedCostUsd = estimateUsdCost({
      model: live.model,
      inputTokens: live.inputTokens,
      outputTokens: live.outputTokens
    });
    await usage.record({
      provider: live.provider,
      model: live.model,
      promptVersion,
      requestType: 'business_discovery_chat',
      inputTokens: live.inputTokens,
      outputTokens: live.outputTokens,
      estimatedCostUsd,
      durationMs: Date.now() - started,
      success: true,
      errorCode: null,
      organizationId: options.organizationId ?? null,
      projectId: null,
      createdAt: new Date()
    });

    return {
      status: 'ok',
      adapter: live.provider,
      requestedProvider: env.provider,
      fallbackReason: null,
      aiError: null,
      promptVersion,
      reply: localizedFallback?.reply ?? parsed.data.reply,
      followUpChips: localizedFallback?.followUpChips ?? parsed.data.followUpChips,
      questionContext,
      insights,
      documentInjectionDetected: sanitizedAttachment?.injectionDetected ?? false,
      brief: nextBrief,
      metrics: nextMetrics,
      changedFields: [...merged.changedFields, ...withCriteria.changedCriteria],
      newContradictions: merged.newContradictions,
      recommendedAction: nextMetrics.projectReadiness.readyToProceed
        ? 'ready_for_blueprint'
        : nextMetrics.projectReadiness.status === 'needs_confirmation'
          ? 'confirm_brief'
          : 'continue_chat'
    };
  } catch (error) {
    const safeError = sanitizeAiErrorMessage(error).slice(0, 140) || 'live_llm_chat_failed';
    await usage.record({
      provider: env.provider,
      model: env.model,
      promptVersion,
      requestType: 'business_discovery_chat',
      inputTokens: null,
      outputTokens: null,
      estimatedCostUsd: null,
      durationMs: Date.now() - started,
      success: false,
      errorCode: safeError.slice(0, 80),
      organizationId: options.organizationId ?? null,
      projectId: null,
      createdAt: new Date()
    });
    return buildDeterministicFallback(
      `${env.provider} live AI was unavailable (${safeError}); your information was preserved using guided deterministic discovery.`,
      safeError
    );
  }
}
