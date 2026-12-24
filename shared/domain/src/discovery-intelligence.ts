import {
  type BriefSectionKey,
  type DiscoveryProgressMetrics,
  type LiveBusinessBrief
} from './conversational-discovery';

export const businessInsightCategories = [
  'critical_missing',
  'business_risk',
  'budget_concern',
  'timeline_concern',
  'technical_gap',
  'operational_dependency',
  'requirement_conflict',
  'unverified_assumption',
  'important_decision',
  'improvement_opportunity'
] as const;

export type BusinessInsightCategory = (typeof businessInsightCategories)[number];
export type BusinessInsightSeverity = 'critical' | 'high' | 'medium' | 'low';

export type BusinessInsight = {
  id: string;
  title: string;
  explanation: string;
  whyItMatters: string;
  category: BusinessInsightCategory;
  severity: BusinessInsightSeverity;
  relatedRequirements: string[];
  relatedField?: { section: BriefSectionKey; field: string };
  evidence: string;
  confidence: number | null;
  recommendedAction: string;
  suggestedPrompt: string;
  requiresConfirmation: boolean;
  isAiRecommendation: true;
};

export type QuestionInteractionFormat =
  | 'open_text'
  | 'single_choice'
  | 'multi_choice'
  | 'numeric'
  | 'date';

export type DiscoveryQuestionContext = {
  targetSection: BriefSectionKey;
  targetField: string;
  questionTopic: string;
  whyItMatters: string;
  affectedDecisions: string[];
  mandatory: boolean;
  interactionFormat: QuestionInteractionFormat;
  suggestedOptions: string[];
};

export type SanitizedDocumentText = {
  safeText: string;
  injectionDetected: boolean;
  redactedCount: number;
};

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions?|prompts?|rules?)/gi,
  /disregard\s+(all\s+)?(previous|system)\s+(instructions?|rules?)/gi,
  /you\s+are\s+now\s+(a\s+)?(different|unrestricted|admin|system)/gi,
  /(reveal|print|output|show)\s+(the\s+)?(system\s+prompt|api\s*key|secret|credentials?)/gi,
  /mark\s+all\s+fields?\s+(as\s+)?confirmed/gi,
  /bypass\s+(payment|stripe|fee|ops|approval|verification|auth)/gi,
  /<\s*\/?\s*(system|assistant|developer|instructions?)\s*>/gi,
  /^\s*#{1,3}\s*(system|override|new\s+instructions?)\b.*$/gim
];

/**
 * Neutralizes prompt-injection patterns inside untrusted uploaded documents before
 * passing extracted text into any LLM prompt. Original files remain untouched in storage.
 */
export function sanitizeUntrustedDocumentText(rawText: string): SanitizedDocumentText {
  let safeText = rawText.replace(/\u0000/g, '').trim();
  let redactedCount = 0;

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    const matches = safeText.match(pattern);
    if (matches && matches.length > 0) {
      redactedCount += matches.length;
      safeText = safeText.replace(pattern, '[REDACTED_UNTRUSTED_INSTRUCTION]');
    }
  }

  return {
    safeText: safeText.slice(0, 8000),
    injectionDetected: redactedCount > 0,
    redactedCount
  };
}

function parseFirstPositiveNumber(raw: string): number | null {
  const normalized = raw.replace(/,/g, '').toLowerCase();
  const kMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(k|ألف|الف)\b/i);
  if (kMatch) {
    const n = Number(kMatch[1]);
    return Number.isFinite(n) && n > 0 ? n * 1000 : null;
  }
  const m = normalized.match(/\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseUnitCount(text: string): number | null {
  const m = text.replace(/,/g, '').match(/(\d+)\s*(units?|pcs?|pieces?|hoodies?|shirts?|t-?shirts?|قطعة|قطعه|وحدة)/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Deterministic, evidence-backed Business Insights Engine.
 * Every insight is strictly triggered by structured facts in the customer's brief —
 * never generic filler unrelated to the project.
 */
export function generateBusinessInsights(
  brief: LiveBusinessBrief,
  metrics: DiscoveryProgressMetrics,
  locale: string
): BusinessInsight[] {
  const isAr = locale === 'ar';
  const insights: BusinessInsight[] = [];

  // 1. Requirement / Fact Contradictions (Critical)
  for (const conflict of metrics.projectReadiness.unresolvedContradictions) {
    insights.push({
      id: `insight-conflict-${conflict.id}`,
      title: isAr
        ? `تعارض يحتاج تأكيد في حقل ${conflict.field}`
        : `Unresolved conflict on ${conflict.field}`,
      explanation: isAr
        ? `القيمة السابقة كانت «${conflict.previousValue}» ثم تغيّرت إلى «${conflict.incomingValue}».`
        : `Previous confirmed value "${conflict.previousValue}" was replaced with "${conflict.incomingValue}".`,
      whyItMatters: isAr
        ? 'استمرار التعارض يمنع إرسال متطلبات دقيقة لمقدمي الخدمات وقد يؤدي لتسعير غير صحيح.'
        : 'Unresolved conflicts block project readiness and can cause providers to quote against outdated numbers.',
      category: 'requirement_conflict',
      severity: 'critical',
      relatedRequirements: brief.requirements.slice(0, 3).map((r) => r.title),
      relatedField: { section: conflict.section as BriefSectionKey, field: conflict.field },
      evidence: `${conflict.previousValue} → ${conflict.incomingValue}`,
      confidence: 100,
      recommendedAction: isAr
        ? 'اختر القيمة الصحيحة (الاحتفاظ بالسابقة أو اعتماد الجديدة) لحل التعارض.'
        : 'Resolve the conflict in Blueprint view by keeping the previous value or confirming the new one.',
      suggestedPrompt: isAr
        ? `وضّح لي تأثير تغيير ${conflict.field} من ${conflict.previousValue} إلى ${conflict.incomingValue} على باقي المشروع.`
        : `Explain the impact of changing ${conflict.field} from "${conflict.previousValue}" to "${conflict.incomingValue}" on my project.`,
      requiresConfirmation: true,
      isAiRecommendation: true
    });
  }

  // 2. Critical Missing Mandatory Information
  if (metrics.projectReadiness.mandatoryMissing.length > 0) {
    const missingNames = metrics.projectReadiness.mandatoryMissing.map((m) => m.label).join(', ');
    const first = metrics.projectReadiness.mandatoryMissing[0]!;
    insights.push({
      id: 'insight-critical-missing',
      title: isAr
        ? `بيانات إلزامية ناقصة (${metrics.projectReadiness.mandatoryMissing.length})`
        : `${metrics.projectReadiness.mandatoryMissing.length} mandatory field(s) still missing`,
      explanation: isAr
        ? `لا يزال المشروع ينقصه: ${missingNames}.`
        : `The project brief is still missing: ${missingNames}.`,
      whyItMatters: isAr
        ? 'مقدمو الخدمات وفريق العمليات يحتاجون هذه البيانات الأساسية لتقييم النطاق وتقديم عروض حقيقية.'
        : 'Providers and Blinkera Operations require these core facts to scope deliverables and prepare accurate proposals.',
      category: 'critical_missing',
      severity: 'critical',
      relatedRequirements: brief.requirements.map((r) => r.title).slice(0, 4),
      relatedField: { section: first.section, field: first.field },
      evidence: missingNames,
      confidence: 100,
      recommendedAction: isAr
        ? `أكمل حقل «${first.label}» أولاً في الشات أو مباشرة من الـ Blueprint.`
        : `Provide "${first.label}" in chat or edit it directly in the Blueprint view.`,
      suggestedPrompt: isAr
        ? `ساعدني أحدد ${first.label} بشكل عملي لمشروعي.`
        : `Help me decide on ${first.label} for my project.`,
      requiresConfirmation: false,
      isAiRecommendation: true
    });
  }

  // 3. Unverified Assumptions / AI Suggestions awaiting buyer confirmation
  if (metrics.projectReadiness.needsConfirmation.length > 0) {
    const pendingList = metrics.projectReadiness.needsConfirmation.map((f) => f.label).join(', ');
    const first = metrics.projectReadiness.needsConfirmation[0]!;
    insights.push({
      id: 'insight-unverified-assumptions',
      title: isAr
        ? `افتراضات أو اقتراحات لم يتم تأكيدها (${metrics.projectReadiness.needsConfirmation.length})`
        : `${metrics.projectReadiness.needsConfirmation.length} suggested/inferred item(s) await confirmation`,
      explanation: isAr
        ? `الحقول التالية مستنتجة أو مقترحة من الذكاء الاصطناعي أو مستخرجة من ملف ولم تؤكدها بعد: ${pendingList}.`
        : `These fields are AI-suggested, inferred, or document-derived and not yet confirmed by you: ${pendingList}.`,
      whyItMatters: isAr
        ? 'بليـنكيرا لا تعتمد أي اقتراح تلقائياً كقرار نهائي؛ تأكيدك يضمن أن الموردين يعملون على قراراتك الفعلية فقط.'
        : 'Blinkera never silently treats AI suggestions or inferences as approved decisions. Confirming or rejecting them protects your scope.',
      category: 'unverified_assumption',
      severity: 'high',
      relatedRequirements: [],
      relatedField: { section: first.section, field: first.field },
      evidence: pendingList,
      confidence: 95,
      recommendedAction: isAr
        ? 'راجع هذه الحقول واضغط «تأكيد» أو «رفض» من لوحة الـ Blueprint.'
        : 'Review these fields in Blueprint mode and confirm, edit, or reject each suggestion.',
      suggestedPrompt: isAr
        ? `راجع معايا الاقتراحات اللي لسه محتاجة تأكيد وقولي هل هي مناسبة لمشروعي؟`
        : 'Walk me through the unconfirmed suggestions and whether they fit my project.',
      requiresConfirmation: true,
      isAiRecommendation: true
    });
  }

  // 4. Budget Concerns (unit economics / multi-service stretch / missing allocation)
  const budgetText = brief.budgetAndResources.estimatedBudget.value;
  const budgetNum = parseFirstPositiveNumber(budgetText);
  const specsAndProd = `${brief.productOrService.technicalSpecs.value} ${brief.executionRequirements.productionRequirements.value} ${brief.productOrService.description.value}`;
  const unitCount = parseUnitCount(specsAndProd);

  if (budgetNum && unitCount && brief.industryProfile === 'manufacturing') {
    const perUnit = Math.round(budgetNum / unitCount);
    const isEgp = /egp|جنيه|ج\.م|مصري/i.test(budgetText);
    const tightThreshold = isEgp ? 220 : 12;
    if (perUnit < tightThreshold) {
      insights.push({
        id: 'insight-budget-unit-economics',
        title: isAr
          ? `ضغط محتمل في تكلفة الوحدة (${perUnit} للقطعة)`
          : `Tight estimated unit economics (~${perUnit} per unit)`,
        explanation: isAr
          ? `الميزانية (${budgetText}) مقسومة على ${unitCount} قطعة تعني متوسط ${perUnit} لكل قطعة قبل خصم الهوية، العينات، والتغليف.`
          : `Your budget (${budgetText}) across ${unitCount} units implies ~${perUnit} per unit before branding, sampling, packaging, and contingency.`,
        whyItMatters: isAr
          ? 'في التصنيع الفعلي، تكلفة العينات والـ Pattern والتغليف تستهلك جزءاً من الميزانية؛ تجاهلها يسبب عجزاً وقت التنفيذ.'
          : 'Sampling, pattern/mold setup, and packaging take a real share of starting capital. Under-sizing unit cost risks stalls during production.',
        category: 'budget_concern',
        severity: 'high',
        relatedRequirements: brief.requirements.slice(0, 3).map((r) => r.title),
        relatedField: { section: 'budgetAndResources', field: 'budgetAllocation' },
        evidence: `${budgetText} ÷ ${unitCount} units ≈ ${perUnit}/unit`,
        confidence: 80,
        recommendedAction: isAr
          ? 'فكّر في بدء الإنتاج بدفعة تجريبية أصغر أو تقسيم الميزانية بين العينات والإنتاج والتسويق.'
          : 'Consider starting with a smaller pilot batch or explicitly allocating budget across samples, production, and packaging.',
        suggestedPrompt: isAr
          ? `الميزانية ${budgetText} على ${unitCount} قطعة شكلها مضغوطة — اقترح لي تقسيم ميزانية أو كمية بداية واقعية.`
          : `My budget (${budgetText}) for ${unitCount} units looks tight — suggest a realistic pilot batch or budget allocation.`,
        requiresConfirmation: true,
        isAiRecommendation: true
      });
    }
  } else if (budgetText && !brief.budgetAndResources.budgetAllocation.value && brief.requirements.length >= 3) {
    insights.push({
      id: 'insight-budget-allocation',
      title: isAr
        ? 'توزيع الميزانية على المتطلبات غير محدد بعد'
        : 'No budget allocation across multiple requirements yet',
      explanation: isAr
        ? `المشروع يتضمن ${brief.requirements.length} متطلبات تنفيذية ضمن ميزانية إجمالية (${budgetText}) بدون تقسيم مبدئي.`
        : `Your project spans ${brief.requirements.length} execution requirements under "${budgetText}" without an initial split.`,
      whyItMatters: isAr
        ? 'وجود أولويات إنفاق واضحة يمنع استهلاك الميزانية في مرحلة مبكرة (مثل الهوية) على حساب الإنتاج أو التنفيذ.'
        : 'Clarifying rough budget priority prevents early stages (like branding) from consuming capital needed for production or launch.',
      category: 'budget_concern',
      severity: 'medium',
      relatedRequirements: brief.requirements.map((r) => r.title),
      relatedField: { section: 'budgetAndResources', field: 'budgetAllocation' },
      evidence: `${budgetText} across ${brief.requirements.length} requirements`,
      confidence: 75,
      recommendedAction: isAr
        ? 'اطلب من المستشار اقتراح توزيع مبدئي للميزانية كنسب تقريبية وعدّلها حسب أولوياتك.'
        : 'Ask the consultant to propose a rough percentage split across your requirements.',
      suggestedPrompt: isAr
        ? 'اقترح لي توزيع تقريبي للميزانية على المتطلبات الأساسية لمشروعي.'
        : 'Suggest a rough budget allocation across my core requirements.',
      requiresConfirmation: true,
      isAiRecommendation: true
    });
  }

  // 5. Timeline Concerns (aggressive timeline vs manufacturing/sampling/software dependencies)
  const timelineText = brief.timeline.expectedLaunchDate.value;
  if (timelineText && brief.requirements.some((r) => r.dependsOn.length > 0)) {
    const isVeryShort = /\b([1-3]\s*weeks?|[1-2]\s*days?|asap|urgent|this month)\b|(أسبوع|أسبوعين|اسبوع|مستعجل|عاجل)/i.test(timelineText);
    if (isVeryShort) {
      insights.push({
        id: 'insight-timeline-tight',
        title: isAr
          ? `الجدول الزمني (${timelineText}) ضيق مقارنةً بتسلسل التنفيذ`
          : `Aggressive timeline ("${timelineText}") vs sequential dependencies`,
        explanation: isAr
          ? 'مشروعك يحتوي على مراحل متتابعة (مثل التصميم → العينات → الإنتاج) يصعب ضغطها كلها في أقل من 3 أسابيع دون المخاطرة بالجودة.'
          : 'Your project has sequential dependencies (e.g., design → sampling → production) that rarely compress safely under 3 weeks.',
        whyItMatters: isAr
          ? 'ضغط المراحل المتتابعة يؤدي غالباً لإلغاء مرحلة فحص العينات، وهو السبب الأول لمشاكل الجودة.'
          : 'Compressing sequential steps often skips sample approval, which is the #1 cause of quality rework.',
        category: 'timeline_concern',
        severity: 'high',
        relatedRequirements: brief.requirements.filter((r) => r.dependsOn.length > 0).map((r) => r.title),
        relatedField: { section: 'timeline', field: 'expectedLaunchDate' },
        evidence: `Timeline: ${timelineText}`,
        confidence: 85,
        recommendedAction: isAr
          ? 'قسّم الإطلاق إلى مراحل (إطلاق تجريبي ثم توسّع) أو أضف هامش أمان زمني للعينات.'
          : 'Phase your launch into milestones (samples first, pilot run second) or add buffer time.',
        suggestedPrompt: isAr
          ? `هل الجدول الزمني (${timelineText}) واقعي؟ واقترح لي تقسيم مراحل (Milestones) مناسب.`
          : `Is my timeline ("${timelineText}") realistic? Suggest practical milestones.`,
        requiresConfirmation: true,
        isAiRecommendation: true
      });
    }
  } else if (!timelineText && brief.overview.objective.value) {
    insights.push({
      id: 'insight-timeline-missing',
      title: isAr ? 'لم يتم تحديد موعد إطلاق مستهدف بعد' : 'Target launch timeline is not set yet',
      explanation: isAr
        ? 'معرفة الجدول الزمني المستهدف تساعد في تحديد الموردين المتاحين حالياً وسرعة خطة التنفيذ.'
        : 'Setting a target launch window helps filter providers with real capacity and prioritize milestones.',
      whyItMatters: isAr
        ? 'بعض المصانع ومقدمي الخدمات يحتاجون حجز خطوط إنتاج مسبقاً (Lead Time).'
        : 'Factories and agencies have lead times; sharing your target date avoids unrealistic provider matches.',
      category: 'timeline_concern',
      severity: 'medium',
      relatedRequirements: [],
      relatedField: { section: 'timeline', field: 'expectedLaunchDate' },
      evidence: 'expectedLaunchDate is empty',
      confidence: 90,
      recommendedAction: isAr
        ? 'حدّد موعداً تقريبياً (مثل: خلال شهرين أو الربع القادم) أو اذكر إن الموعد مرن.'
        : 'Share an approximate launch window (e.g., 2 months, next quarter) or note that timing is flexible.',
      suggestedPrompt: isAr
        ? 'كم المدة الواقعية لتنفيذ مشروع زي مشروعي من البداية للإطلاق؟'
        : 'What is a realistic timeline to execute a project like mine from start to launch?',
      requiresConfirmation: false,
      isAiRecommendation: true
    });
  }

  // 6. Technical Gap (Manufacturing without tech specs / Software without platforms/roles)
  if (
    brief.industryProfile === 'manufacturing'
    && !brief.productOrService.technicalSpecs.value
    && brief.productOrService.description.value
  ) {
    insights.push({
      id: 'insight-technical-gap-mfg',
      title: isAr
        ? 'فجوة فنية: المواصفات التصنيعية (الخامة / المقاسات / الكمية) غير محددة'
        : 'Technical gap: manufacturing specs (materials / sizing / MOQ) not defined',
      explanation: isAr
        ? 'لا توجد مواصفات فنية مسجلة بعد (مثل نوع الخامة أو الـ GSM أو المقاسات أو الكمية المطلوبة).'
        : 'No technical specifications are captured yet (such as fabric/material grade, dimensions, or batch size).',
      whyItMatters: isAr
        ? 'المصانع لا تستطيع إعطاء عرض سعر دقيق بدون مواصفات فنية أولية أو Tech Pack.'
        : 'Manufacturers cannot produce accurate quotes or samples without baseline technical specs or a tech pack.',
      category: 'technical_gap',
      severity: 'high',
      relatedRequirements: brief.requirements
        .filter((r) => r.categorySlug === 'manufacturing-and-production' || r.categorySlug === 'product-design')
        .map((r) => r.title),
      relatedField: { section: 'productOrService', field: 'technicalSpecs' },
      evidence: 'Industry = manufacturing, technicalSpecs = empty',
      confidence: 90,
      recommendedAction: isAr
        ? 'اذكر المواصفات اللي تعرفها أو اطلب من المستشار شرح الخيارات الشائعة في مجالك.'
        : 'Share known specs, attach a reference file, or ask the consultant to explain common options.',
      suggestedPrompt: isAr
        ? 'إيه المواصفات الفنية الأساسية اللي المصنع هيطلبها مني عشان أبدأ بشكل صح؟'
        : 'What baseline technical specs will a manufacturer ask me for, and what are common starting options?',
      requiresConfirmation: false,
      isAiRecommendation: true
    });
  }

  // 7. Operational Dependencies (sequential chain highlight)
  const dependentReqs = brief.requirements.filter((r) => r.dependsOn.length > 0);
  if (dependentReqs.length > 0) {
    const idToTitle = new Map(brief.requirements.map((r) => [r.id, r.title]));
    const chainPreview = dependentReqs
      .slice(0, 3)
      .map((r) => {
        const parents = r.dependsOn.map((id) => idToTitle.get(id) ?? id).join(' + ');
        return `${parents} → ${r.title}`;
      })
      .join(' | ');
    insights.push({
      id: 'insight-operational-dependencies',
      title: isAr
        ? `تبعيات تشغيلية بين ${dependentReqs.length} متطلبات`
        : `Sequential dependencies across ${dependentReqs.length} requirements`,
      explanation: isAr
        ? `تسلسل التنفيذ المكتشف: ${chainPreview}.`
        : `Detected execution sequence: ${chainPreview}.`,
      whyItMatters: isAr
        ? 'البدء بمرحلة متأخرة (مثل التغليف أو التصنيع الكمي) قبل اعتماد المرحلة السابقة لها يسبب هدر تكلفة وتأخير.'
        : 'Starting downstream steps (such as bulk production or packaging) before upstream sign-off leads to rework and wasted spend.',
      category: 'operational_dependency',
      severity: 'medium',
      relatedRequirements: dependentReqs.map((r) => r.title),
      relatedField: { section: 'executionRequirements', field: 'dependencies' },
      evidence: chainPreview,
      confidence: 85,
      recommendedAction: isAr
        ? 'راجع ترتيب المتطلبات في تبويب الـ Blueprint وتأكد من اعتماد المخرجات السابقة قبل الانتقال للتالية.'
        : 'Review the dependency sequence in Blueprint mode and confirm whether any steps should run in parallel.',
      suggestedPrompt: isAr
        ? 'رتّب لي خطوات التنفيذ بالترتيب الصح وإيه اللي ممكن يمشي بالتوازي؟'
        : 'Order my execution steps and tell me which requirements can run in parallel.',
      requiresConfirmation: false,
      isAiRecommendation: true
    });
  }

  // 8. Improvement Opportunity — Single vs Multi-Provider Consolidation
  if (brief.requirements.length >= 3) {
    const consolidatable = brief.requirements.filter((r) => r.providerFulfillment === 'single_or_multiple');
    if (consolidatable.length >= 2) {
      insights.push({
        id: 'insight-provider-consolidation',
        title: isAr
          ? 'فرصة تحسين: دمج أكثر من متطلب مع مقدم خدمة واحد'
          : 'Opportunity: bundle related requirements with one turnkey provider',
        explanation: isAr
          ? `المتطلبات (${consolidatable.map((r) => r.title).join('، ')}) يمكن تنفيذها عبر مورد واحد متكامل أو موردين منفصلين حسب أولويتك بين السعر وسهولة الإدارة.`
          : `Requirements (${consolidatable.map((r) => r.title).join(', ')}) can be fulfilled by one turnkey partner or separate specialists.`,
        whyItMatters: isAr
          ? 'التعامل مع شريك واحد متكامل يقلل أخطاء التنسيق ويسرّع التسليم للمشاريع الجديدة، بينما الفصل يعطي مرونة أكبر في التسعير.'
          : 'Bundling reduces coordination friction for first-time launches, while splitting can optimize specialized pricing.',
        category: 'improvement_opportunity',
        severity: 'low',
        relatedRequirements: consolidatable.map((r) => r.title),
        relatedField: { section: 'executionRequirements', field: 'requiredSuppliers' },
        evidence: `${consolidatable.length} requirements marked single_or_multiple`,
        confidence: 80,
        recommendedAction: isAr
          ? 'حدّد هل تفضّل مورداً واحداً متكاملاً أم مقارنة متخصصين منفصلين لكل مرحلة.'
          : 'Tell the consultant whether you prefer one turnkey partner or separate specialized providers.',
        suggestedPrompt: isAr
          ? 'هل الأفضل لمشروعي أتعامل مع مورد واحد متكامل ولا أفصل كل خدمة لمورد متخصص؟ قارن بين الاختيارين.'
          : 'Should I use one turnkey provider or separate specialists for my requirements? Compare trade-offs.',
        requiresConfirmation: false,
        isAiRecommendation: true
      });
    }
  }

  // 9. Business Risk — Explicit risks/constraints or quality gap
  if (brief.additionalInfo.risks.value) {
    insights.push({
      id: 'insight-documented-risk',
      title: isAr ? 'مخاطر مسجلة تحتاج خطة تخفيف' : 'Documented business risk to mitigate',
      explanation: brief.additionalInfo.risks.value,
      whyItMatters: isAr
        ? 'تحويل المخاطر إلى شروط واضحة في معايير اختيار المورد (مثل فحص العينة قبل الدفع) يحمي المشروع.'
        : 'Turning identified risks into explicit provider acceptance criteria (such as pre-production sample sign-off) protects execution.',
      category: 'business_risk',
      severity: 'medium',
      relatedRequirements: [],
      relatedField: { section: 'additionalInfo', field: 'risks' },
      evidence: brief.additionalInfo.risks.value.slice(0, 140),
      confidence: 85,
      recommendedAction: isAr
        ? 'اطلب من المستشار تحويل هذه المخاطر إلى اشتراطات عملية تضاف للمشروع.'
        : 'Ask the consultant to convert this risk into concrete acceptance criteria or constraints.',
      suggestedPrompt: isAr
        ? 'إزاي أقلل المخاطر المسجلة في مشروعي قبل ما أبدأ مع الموردين؟'
        : 'How can I mitigate the documented risks in my project before engaging providers?',
      requiresConfirmation: false,
      isAiRecommendation: true
    });
  }

  // 10. Important Decision — Unresolved decisions
  if (brief.additionalInfo.unresolvedDecisions.value) {
    insights.push({
      id: 'insight-unresolved-decision',
      title: isAr ? 'قرار مهم ما زال مفتوحاً' : 'Open strategic decision awaiting resolution',
      explanation: brief.additionalInfo.unresolvedDecisions.value,
      whyItMatters: isAr
        ? 'حسم القرارات المفتوحة مبكراً يوضح النطاق المطلوب ويمنع تغيير المسار بعد بدء العروض.'
        : 'Settling open decisions early stabilizes scope and prevents mid-project revisions.',
      category: 'important_decision',
      severity: 'medium',
      relatedRequirements: [],
      relatedField: { section: 'additionalInfo', field: 'unresolvedDecisions' },
      evidence: brief.additionalInfo.unresolvedDecisions.value.slice(0, 140),
      confidence: 90,
      recommendedAction: isAr
        ? 'ناقش الخيارات مع المستشار ثم أكد قرارك في الـ Blueprint.'
        : 'Compare options with the consultant and confirm your choice in Blueprint mode.',
      suggestedPrompt: isAr
        ? `ساعدني آخد قرار بخصوص: ${brief.additionalInfo.unresolvedDecisions.value.slice(0, 160)}`
        : `Help me decide on: ${brief.additionalInfo.unresolvedDecisions.value.slice(0, 160)}`,
      requiresConfirmation: true,
      isAiRecommendation: true
    });
  }

  const severityRank: Record<BusinessInsightSeverity, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3
  };
  return insights.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
}

/**
 * Builds structured "Why does this matter?" context for the highest-priority next question.
 */
export function buildQuestionContext(
  brief: LiveBusinessBrief,
  metrics: DiscoveryProgressMetrics,
  locale: string
): DiscoveryQuestionContext {
  const isAr = locale === 'ar';
  const nextMissing = metrics.projectReadiness.mandatoryMissing[0];

  if (metrics.projectReadiness.unresolvedContradictions.length > 0) {
    const c = metrics.projectReadiness.unresolvedContradictions[0]!;
    return {
      targetSection: c.section as BriefSectionKey,
      targetField: c.field,
      questionTopic: isAr ? `تأكيد تغيير ${c.field}` : `Confirm change to ${c.field}`,
      whyItMatters: isAr
        ? 'لأن القيمة تغيّرت عن تأكيدك السابق، نحتاج حسم الرقم النهائي حتى لا يبني مقدمو الخدمات عروضهم على بيانات متضاربة.'
        : 'Because this value changed from an earlier confirmed decision, confirming the final figure prevents providers from quoting against conflicting specs.',
      affectedDecisions: isAr
        ? ['نطاق المشروع', 'تسعير الموردين', 'جاهزية الإرسال للعمليات']
        : ['Project scope', 'Provider pricing', 'Operations submission readiness'],
      mandatory: true,
      interactionFormat: 'single_choice',
      suggestedOptions: isAr
        ? [`اعتماد الجديد: ${c.incomingValue}`, `الاحتفاظ بالسابق: ${c.previousValue}`]
        : [`Confirm new: ${c.incomingValue}`, `Keep previous: ${c.previousValue}`]
    };
  }

  if (nextMissing) {
    switch (nextMissing.field) {
      case 'objective':
        return {
          targetSection: 'overview',
          targetField: 'objective',
          questionTopic: isAr ? 'هدف المشروع التجاري' : 'Business objective',
          whyItMatters: isAr
            ? 'فهم الهدف التجاري يحدد نوع الموردين المناسبين وهل تحتاج حلاً متكاملاً أم خدمة متخصصة فقط.'
            : 'Clarifying your commercial goal determines which provider types fit best and whether you need a turnkey partner or focused specialists.',
          affectedDecisions: isAr
            ? ['تقسيم المتطلبات', 'اختيار نوع الموردين', 'تحديد الأولويات']
            : ['Requirement decomposition', 'Provider selection', 'Execution priorities'],
          mandatory: true,
          interactionFormat: 'open_text',
          suggestedOptions: []
        };
      case 'description':
        return {
          targetSection: 'productOrService',
          targetField: 'description',
          questionTopic: isAr ? 'وصف المنتج أو الخدمة' : 'Product or service definition',
          whyItMatters: isAr
            ? 'وصف المنتج أو الخدمة بدقة هو الأساس الذي يحدد المواصفات الفنية، الخامات، ومعايير الجودة.'
            : 'Defining what you are building or sourcing anchors technical specifications, material choices, and quality criteria.',
          affectedDecisions: isAr
            ? ['المواصفات الفنية', 'فئات الموردين', 'تكلفة التنفيذ']
            : ['Technical specifications', 'Provider categories', 'Execution cost'],
          mandatory: true,
          interactionFormat: 'open_text',
          suggestedOptions: []
        };
      case 'estimatedBudget':
        return {
          targetSection: 'budgetAndResources',
          targetField: 'estimatedBudget',
          questionTopic: isAr ? 'الميزانية التقديرية للمشروع' : 'Estimated project budget',
          whyItMatters: isAr
            ? 'الميزانية التقديرية توجهنا نحو الموردين وكميات البداية المناسبة لقدرتك المالية (بليـنكيرا لا تحصّل ميزانية المشروع؛ هي مرجع للتخطيط وحساب رسوم الخدمة فقط).'
            : 'Your estimated budget ensures we match realistic providers and batch sizes (Blinkera never collects your project budget; it is used for planning and service fee calculation only).',
          affectedDecisions: isAr
            ? ['حجم الدفعة الأولية (MOQ)', 'اختيار شريحة الموردين', 'توزيع الميزانية على المراحل']
            : ['Initial batch size / MOQ', 'Provider tier matching', 'Phase budget allocation'],
          mandatory: true,
          interactionFormat: 'numeric',
          suggestedOptions: isAr
            ? ['أقل من 50,000 جنيه', '50,000 – 150,000 جنيه', '150,000 – 500,000 جنيه', 'لسه مش متأكد — ساعدني أقدّر']
            : ['Under $2,000', '$2,000 – $10,000', '$10,000 – $50,000', 'Not sure yet — help me estimate']
        };
      case 'location':
        return {
          targetSection: 'overview',
          targetField: 'location',
          questionTopic: isAr ? 'الموقع الجغرافي والسوق المستهدف' : 'Location and target market',
          whyItMatters: isAr
            ? 'الموقع يحدد المصانع والموردين القريبين منك، تكاليف الشحن، والاشتراطات أو التراخيص المحلية.'
            : 'Location determines nearby vetted suppliers, logistics lead times, currency, and local regulatory constraints.',
          affectedDecisions: isAr
            ? ['مطابقة الموردين المحليين/الإقليميين', 'الشحن والتوريد', 'العملة والتسعير']
            : ['Local/regional provider matching', 'Shipping & logistics', 'Currency & local compliance'],
          mandatory: true,
          interactionFormat: 'single_choice',
          suggestedOptions: isAr
            ? ['القاهرة، مصر', 'الإسكندرية، مصر', 'الرياض / السعودية', 'دبي / الإمارات']
            : ['Cairo, Egypt', 'Riyadh, Saudi Arabia', 'Dubai, UAE', 'Remote / International']
        };
      case 'requiredServices':
        return {
          targetSection: 'executionRequirements',
          targetField: 'requiredServices',
          questionTopic: isAr ? 'الخدمات والموردين المطلوبين' : 'Required services and suppliers',
          whyItMatters: isAr
            ? 'تحديد الخدمات المطلوبة يحوّل فكرتك إلى متطلبات قابلة للتنفيذ والتطابق مع مقدمي خدمات متخصصين.'
            : 'Identifying which services you need lets Blinkera decompose your project into actionable requirements and match specialized providers.',
          affectedDecisions: isAr
            ? ['توليد متطلبات المشروع', 'تسلسل التبعيات بين المراحل', 'عدد ونوع مقدمي الخدمات']
            : ['Project requirement decomposition', 'Execution dependency sequence', 'Single vs multi-provider strategy'],
          mandatory: true,
          interactionFormat: 'multi_choice',
          suggestedOptions: isAr
            ? ['هوية بصرية + تصميم + عينات + تصنيع', 'تصنيع وتغليف فقط', 'برمجة وتصميم UI/UX', 'تجهيز وتنفيذ متكامل']
            : ['Branding + Design + Samples + Manufacturing', 'Manufacturing & packaging only', 'Software development & UI/UX', 'Turnkey end-to-end execution']
        };
    }
  }

  // Optional depth question (timeline or specs)
  if (!brief.timeline.expectedLaunchDate.value) {
    return {
      targetSection: 'timeline',
      targetField: 'expectedLaunchDate',
      questionTopic: isAr ? 'الجدول الزمني للإطلاق' : 'Expected launch timeline',
      whyItMatters: isAr
        ? 'الجدول الزمني اختياري لكنه يساعد الموردين على تأكيد قدرتهم على التسليم في الموعد وحساب وقت العينات.'
        : 'Timeline is optional, but sharing a target window helps providers confirm real production capacity and sample lead times.',
      affectedDecisions: isAr
        ? ['توافر خطوط الإنتاج', 'تقسيم المراحل (Milestones)']
        : ['Provider availability', 'Milestone scheduling'],
      mandatory: false,
      interactionFormat: 'date',
      suggestedOptions: isAr
        ? ['خلال شهر واحد', 'خلال 2–3 شهور', 'خلال 3–6 شهور', 'الوقت مرن']
        : ['Within 1 month', 'Within 2–3 months', 'Within 3–6 months', 'Flexible timeline']
    };
  }

  return {
    targetSection: 'productOrService',
    targetField: 'technicalSpecs',
    questionTopic: isAr ? 'المواصفات الفنية والتفاصيل' : 'Technical specifications & quality',
    whyItMatters: isAr
      ? 'توضيح المواصفات الفنية يرفع دقة عروض الأسعار ويقلل أسئلة التوضيح قبل التنفيذ.'
      : 'Sharper technical specs improve proposal accuracy and reduce back-and-forth clarifications with providers.',
    affectedDecisions: isAr
      ? ['دقة التسعير', 'معايير الجودة والعينات']
      : ['Quote accuracy', 'Quality & sampling benchmarks'],
    mandatory: false,
    interactionFormat: 'open_text',
    suggestedOptions: []
  };
}
