'use client';

import { useMemo, useRef, useState } from 'react';
import {
  ArrowRightIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  PlusIcon,
  SparklesIcon
} from '@heroicons/react/24/outline';
import { CheckCircleIcon as CheckCircleSolidIcon } from '@heroicons/react/24/solid';
import { SubmitButton } from '@/components/SubmitButton';
import { Link } from '@/i18n/navigation';
import { startDiscoveryAction } from '@/lib/server/discovery-actions';

interface DetailDimension {
  id: string;
  label: string;
  hint: string;
  insertPrefix: string;
  detect: (text: string) => boolean;
}

interface StudioExample {
  title: string;
  preview: string;
  text: string;
}

/**
 * Returns only what the client actually wrote.
 * Lines that are just an empty template label (e.g. "Budget:") are ignored,
 * so inserting a template never fakes progress on the richness meter.
 */
function meaningfulText(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => {
      const labelled = line.match(/^\s*[^:\n]{1,80}:\s*(.*)$/);
      if (labelled) return labelled[1]!.trim().length > 0;
      return line.trim().length > 0;
    })
    .join('\n');
}

/**
 * Only lines with real substance count toward a detail. A bare keyword such as
 * "egypt" or "2 week" is not enough; the line's value needs at least 4 words.
 */
function substantiveText(text: string): string {
  return meaningfulText(text)
    .split(/\r?\n/)
    .filter((line) => {
      const labelled = line.match(/^\s*[^:\n]{1,80}:\s*(.*)$/);
      const value = labelled ? labelled[1]! : line;
      return value.trim().split(/\s+/).filter(Boolean).length >= 4;
    })
    .join('\n');
}

function hasNumbersOrCurrency(t: string): boolean {
  return /\d[\d,.\s]*\s*(?:\b(?:egp|usd|sar|aed|eur|k|m|million|thousand)\b|جنيه|ألف|الف|مليون|دولار|ريال)|\b(?:budget|cost|capital)\b|ميزانية|تكلفة|رأس مال/i.test(t);
}

function hasTimeline(t: string): boolean {
  return /\b(?:weeks?|months?|quarters?|years?|q[1-4]|launch|deadline|timeline)\b|أسبوع|اسبوع|شهر|شهور|سنة|موعد|ميعاد|جدول|تسليم|افتتاح/i.test(t);
}

function hasLocation(t: string): boolean {
  return /\b(?:cairo|alexandria|giza|egypt|dubai|riyadh|saudi|uae|gcc|mena|europe|uk|usa|online|remote)\b|القاهرة|الجيزة|الإسكندرية|الاسكندرية|مصر|دبي|الرياض|السعودية|الخليج|الإمارات|أونلاين|اونلاين|محل|فرع|موقع|منطقة|المعادي|مدينة نصر|التجمع|الشيخ زايد/i.test(t);
}

function hasScaleOrQuantity(t: string): boolean {
  return /\d+\s*(?:units?|pcs|pieces?|sqm|m2|users?|branches?|skus?|colorways?|items?|seats?|meals?|employees?|clients?)\b|\b(?:moq|quantity|volume|capacity)\b|كمية|حجم|مساحة|عدد|\d+\s*(?:قطعة|وحدة|متر|فرع|مستخدم|منتج|وجبة|لون|موديل|موظف|عميل)/i.test(t);
}

function hasScope(t: string): boolean {
  return /\b(?:manufacture|build|develop|design|produce|supply|open|launch|create|make|need|want|require|deliver|install|provide|source|materials?|packaging|features?|integrations?|website|app|platform|software|equipment|fit-?out|construction|marketing|quality|standards?|products?|services?|shirts?|cotton|fabric)\b|عايز|محتاج|أعمل|اعمل|أصنع|نصنع|أبني|ابني|أفتح|نفتح|تصنيع|توريد|تصميم|تطوير|خامة|تغليف|تطبيق|منصة|مواصفات|معدات|تشطيب|جودة|براند|هوية|تسويق|خدمة|خدمات/i.test(t);
}

function getStudioContent(isAr: boolean): {
  placeholder: string;
  template: string;
  dimensions: DetailDimension[];
  examples: StudioExample[];
} {
  if (isAr) {
    return {
      placeholder:
        'احكيلنا بكلامك إنت: عايز تعمل إيه، إيه اللي محتاجه بالظبط، الحجم والكمية، الميزانية التقريبية، المكان والسوق، وإمتى عايزه يتنفّذ. كل ما تكون أدق، كل ما نفهمك أحسن. أي مجال مرحب بيه.',
      template:
        'الهدف والفكرة: \nالمطلوب بالتفصيل: \nالحجم / الكمية: \nالميزانية التقريبية: \nالمكان والسوق: \nالميعاد المستهدف: \nأي قيود أو تفاصيل تانية: ',
      dimensions: [
        { id: 'goal', label: 'الهدف والفكرة', hint: 'عايز تحقق إيه ولمين؟', insertPrefix: 'الهدف والفكرة: ', detect: (t) => t.trim().length >= 35 },
        { id: 'scope', label: 'المطلوب بالتفصيل', hint: 'منتجات، خدمات، أو تسليمات محددة', insertPrefix: 'المطلوب بالتفصيل: ', detect: hasScope },
        { id: 'scale', label: 'الحجم والكمية', hint: 'عدد القطع، المساحة، الفروع، المستخدمين', insertPrefix: 'الحجم / الكمية: ', detect: hasScaleOrQuantity },
        { id: 'budget', label: 'الميزانية', hint: 'إجمالي الميزانية أو تكلفة الوحدة', insertPrefix: 'الميزانية التقريبية: ', detect: hasNumbersOrCurrency },
        { id: 'location', label: 'المكان والسوق', hint: 'المدينة، الدولة، أو القنوات', insertPrefix: 'المكان والسوق: ', detect: hasLocation },
        { id: 'timeline', label: 'الميعاد المستهدف', hint: 'إمتى عايز تبدأ أو تستلم؟', insertPrefix: 'الميعاد المستهدف: ', detect: hasTimeline }
      ],
      examples: [
        {
          title: 'تصنيع بولو قطن (1,200 قطعة)',
          preview: 'براند ملابس في القاهرة والخليج، 6 ألوان، تغليف فاخر.',
          text: 'عايز أعمل أول تشغيلة لبراند ملابس رجالي في القاهرة والخليج: 1,200 قطعة بولو قطن مصري تقيل (320 GSM) بـ 6 ألوان ومقاسات S-XXL. محتاج مصنع تريكو وتقفيل، تصميم Tech Pack وعينات، وتغليف فاخر. الميزانية حوالي 950,000 جنيه والميعاد المستهدف خلال 8 أسابيع.'
        },
        {
          title: 'كافيه في القاهرة الجديدة (110 متر)',
          preview: 'تشطيب داخلي، معدات كافيه، وهوية بصرية.',
          text: 'عايز أفتح كافيه Specialty Coffee في القاهرة الجديدة بمساحة 110 متر. محتاج تصميم وتشطيب داخلي، معدات إسبريسو ومطبخ، وهوية وأكواب مطبوعة. الميزانية حوالي 1.8 مليون جنيه والافتتاح خلال 3 شهور.'
        },
        {
          title: 'منصة B2B لطلبات الموردين',
          preview: 'تطبيق موبايل وويب يربط المطاعم بالموردين.',
          text: 'عايز أبني منصة B2B (تطبيق iOS/Android ولوحة تحكم ويب) تربط المطاعم في مصر بموردي الأغذية بالجملة، مع كتالوج أسعار، تتبّع طلبات، وفواتير إلكترونية. الميزانية حوالي 450,000 جنيه للنسخة الأولى والإطلاق خلال 12 أسبوع.'
        }
      ]
    };
  }

  return {
    placeholder:
      'Tell us in your own words: what you want to build or get done, what exactly you need, the scale, your budget, where it happens, and when you need it. The more detail you give, the better we match you. Any industry is welcome.',
    template:
      'Goal & idea: \nWhat I need (in detail): \nScale / quantity: \nBudget: \nLocation & market: \nTarget timeline: \nAny other details or constraints: ',
    dimensions: [
      { id: 'goal', label: 'Goal & idea', hint: 'What do you want to achieve, and for whom?', insertPrefix: 'Goal & idea: ', detect: (t) => t.trim().length >= 35 },
      { id: 'scope', label: 'What you need in detail', hint: 'Products, services, or deliverables', insertPrefix: 'What I need: ', detect: hasScope },
      { id: 'scale', label: 'Scale & quantity', hint: 'Units, sqm, branches, users, or volume', insertPrefix: 'Scale / quantity: ', detect: hasScaleOrQuantity },
      { id: 'budget', label: 'Budget', hint: 'Total budget or target unit cost', insertPrefix: 'Budget: ', detect: hasNumbersOrCurrency },
      { id: 'location', label: 'Location & market', hint: 'City, country, or sales channels', insertPrefix: 'Location & market: ', detect: hasLocation },
      { id: 'timeline', label: 'Target timeline', hint: 'When do you need to start or deliver?', insertPrefix: 'Target timeline: ', detect: hasTimeline }
    ],
    examples: [
      {
        title: 'Cotton polo production run (1,200 units)',
        preview: 'Menswear brand for Cairo & GCC, 6 colorways, premium packaging.',
        text: 'Manufacture a first production run of 1,200 heavyweight knit polo shirts (320 GSM Egyptian cotton, 6 colorways, S–XXL) for a menswear brand targeting Cairo and GCC. Need knitting/cutting/linking, tech pack & samples, and premium packaging. Budget is around EGP 950,000 and target delivery is in 8 weeks.'
      },
      {
        title: 'Specialty cafe in New Cairo (110 sqm)',
        preview: 'Interior fit-out, espresso & kitchen equipment, brand identity.',
        text: 'Open a specialty coffee shop in New Cairo, 110 sqm. Need interior design and fit-out, commercial espresso and kitchen equipment, brand identity, and printed cups. Budget is around EGP 1.8M and target opening is within 3 months.'
      },
      {
        title: 'B2B ordering platform for restaurants',
        preview: 'Mobile app and web dashboard linking restaurants to suppliers.',
        text: 'Build a B2B ordering platform (iOS/Android app and web admin) connecting restaurants in Egypt with wholesale food suppliers, with live catalog pricing, order tracking, and digital invoices. Budget is around EGP 450,000 for the MVP, with a 12-week target launch.'
      }
    ]
  };
}

export function DiscoveryStartStudio({
  locale,
  pageTitle,
  pageLede,
  startButtonLabel,
  manualFormLabel
}: {
  locale: string;
  pageTitle: string;
  pageLede: string;
  startButtonLabel: string;
  manualFormLabel: string;
}) {
  const isAr = locale === 'ar';
  const content = useMemo(() => getStudioContent(isAr), [isAr]);
  const [ideaText, setIdeaText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const writtenText = useMemo(() => meaningfulText(ideaText), [ideaText]);
  const substantive = useMemo(() => substantiveText(ideaText), [ideaText]);

  const dimensionResults = useMemo(
    () =>
      content.dimensions.map((dim) => ({
        ...dim,
        covered: dim.detect(substantive)
      })),
    [content, substantive]
  );

  const coveredCount = dimensionResults.filter((d) => d.covered).length;
  const totalDims = dimensionResults.length;
  const richnessPct = Math.round((coveredCount / totalDims) * 100);
  const wordCount = writtenText.trim() ? writtenText.trim().split(/\s+/).length : 0;
  const missing = dimensionResults.filter((d) => !d.covered);

  const richnessLabel = (() => {
    if (wordCount === 0) return isAr ? 'ابدأ بالكتابة' : 'Start writing';
    if (coveredCount <= 1) return isAr ? 'بداية جيدة — أضف تفاصيل أكتر' : 'Early draft — add more detail';
    if (coveredCount <= 3) return isAr ? 'أساس كويس' : 'Good foundation';
    if (coveredCount <= 5) return isAr ? 'ملف قوي ومفصّل' : 'Detailed brief';
    return isAr ? 'كل البنود الأساسية موجودة' : 'All key details present';
  })();

  function focusEditor() {
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function appendPromptLine(prefix: string) {
    setIdeaText((prev) => {
      const alreadyThere = prev.split(/\r?\n/).some((line) => line.trim() === prefix.trim());
      if (alreadyThere) {
        focusEditor();
        return prev;
      }
      const trimmed = prev.trimEnd();
      const next = trimmed ? `${trimmed}\n${prefix}` : prefix;
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.setSelectionRange(next.length, next.length);
        }
      });
      return next;
    });
  }

  function insertFullTemplate() {
    setIdeaText((prev) => {
      if (prev.includes(content.template.trim())) {
        focusEditor();
        return prev;
      }
      const trimmed = prev.trim();
      const next = trimmed ? `${trimmed}\n\n${content.template}` : content.template;
      focusEditor();
      return next;
    });
  }

  function loadExample(text: string) {
    setIdeaText(text);
    focusEditor();
  }

  return (
    <section className="ds-studio" aria-label={pageTitle}>
      <div className="ds-hero">
        <div className="ds-hero-badge">
          <img src="/brand/blinkera-mark.png" alt="" className="ds-hero-mark" />
          <span>{isAr ? 'استوديو استكشاف الأعمال' : 'Blinkera AI Discovery Studio'}</span>
        </div>
        <h1 className="ds-hero-title">{pageTitle}</h1>
        <p className="ds-hero-lede">{pageLede}</p>
      </div>

      <div className="ds-grid">
        {/* LEFT: Writing canvas */}
        <form action={startDiscoveryAction} className="ds-canvas-card">
          <input type="hidden" name="locale" value={locale} />

          <div className="ds-canvas-top">
            <div className="ds-canvas-label-group">
              <span className="ds-canvas-label">
                {isAr ? 'اكتب مشروعك بكل التفاصيل اللي في بالك' : 'Describe your project in full detail'}
              </span>
              <span className="ds-canvas-sub">
                {isAr
                  ? 'مفيش حد أقصى للكلام — اكتب بطريقتك بالعربي أو الإنجليزي'
                  : 'No word limit — write naturally in English or Arabic'}
              </span>
            </div>
            <button type="button" className="ds-template-btn" onClick={insertFullTemplate}>
              <DocumentTextIcon className="h-4 w-4" aria-hidden />
              <span>{isAr ? 'أضف قالب إرشادي' : 'Insert guided template'}</span>
            </button>
          </div>

          <textarea
            ref={textareaRef}
            name="ideaText"
            value={ideaText}
            onChange={(e) => setIdeaText(e.target.value)}
            rows={8}
            dir="auto"
            className="ds-textarea"
            placeholder={content.placeholder}
          />

          {missing.length > 0 ? (
            <div className="ds-quick-chips">
              <span className="ds-quick-label">{isAr ? 'إضافة سريعة:' : 'Quick add:'}</span>
              {missing.slice(0, 4).map((dim) => (
                <button
                  key={dim.id}
                  type="button"
                  className="ds-quick-chip"
                  onClick={() => appendPromptLine(dim.insertPrefix)}
                >
                  <PlusIcon className="h-3.5 w-3.5" aria-hidden />
                  <span>{dim.label}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="ds-all-covered">
              <CheckCircleSolidIcon className="h-4 w-4 text-[#1b5e3c] shrink-0" aria-hidden />
              <span>
                {isAr
                  ? 'تمام! غطّينا البنود الأساسية — المستشار هيكمل معاك التفاصيل الباقية.'
                  : 'All 6 key details covered — the consultant will refine the rest with you.'}
              </span>
            </div>
          )}

          <div className="ds-canvas-footer">
            <div className="ds-canvas-stats">
              <span className="ds-word-count">
                {wordCount} {isAr ? 'كلمة' : wordCount === 1 ? 'word' : 'words'}
              </span>
              <span className="ds-dot" aria-hidden>·</span>
              <Link href="/projects/new" className="ds-manual-link">
                {manualFormLabel}
              </Link>
            </div>

            <SubmitButton className="primary ds-submit-cta">
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <span>{startButtonLabel}</span>
                <ArrowRightIcon className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden />
              </span>
            </SubmitButton>
          </div>
        </form>

        {/* RIGHT: Guide + examples */}
        <aside className="ds-guide-card" aria-label={isAr ? 'دليل التفاصيل' : 'Detail guide'}>
          <div className="ds-guide-head">
            <div className="ds-guide-title-row">
              <SparklesIcon className="h-4 w-4 text-accent shrink-0" aria-hidden />
              <h2 className="ds-guide-title">
                {isAr ? 'إيه التفاصيل اللي هتساعدنا نفهمك؟' : 'What to include for best results'}
              </h2>
            </div>
            <p className="ds-guide-lede">
              {isAr
                ? 'اضغط على أي بند لإضافته للكتابة. مجالك هيتحدد تلقائياً من كلامك.'
                : 'Click any item to add it to your brief. Your industry is detected automatically from what you write.'}
            </p>
          </div>

          <div className="ds-richness-box">
            <div className="ds-richness-head">
              <span className="ds-richness-label">{richnessLabel}</span>
              <strong className="ds-richness-score">
                {coveredCount}/{totalDims}
              </strong>
            </div>
            <div className="ds-richness-bar">
              <div
                className="ds-richness-fill"
                style={{ width: `${richnessPct}%` }}
              />
            </div>
          </div>

          <ul className="ds-checklist">
            {dimensionResults.map((dim) => (
              <li key={dim.id}>
                <button
                  type="button"
                  className={dim.covered ? 'ds-check-item is-covered' : 'ds-check-item'}
                  onClick={() => {
                    if (!dim.covered) appendPromptLine(dim.insertPrefix);
                  }}
                >
                  {dim.covered ? (
                    <CheckCircleSolidIcon className="h-4 w-4 shrink-0 text-[#1b5e3c]" aria-hidden />
                  ) : (
                    <CheckCircleIcon className="h-4 w-4 shrink-0 text-muted-soft" aria-hidden />
                  )}
                  <div className="ds-check-text">
                    <span className="ds-check-label">{dim.label}</span>
                    <span className="ds-check-hint">{dim.hint}</span>
                  </div>
                  {!dim.covered ? (
                    <PlusIcon className="ms-auto h-3.5 w-3.5 shrink-0 text-muted-soft" aria-hidden />
                  ) : null}
                </button>
              </li>
            ))}
          </ul>

          <div className="ds-examples">
            <span className="ds-example-kicker">
              {isAr ? 'أمثلة من مجالات مختلفة' : 'Examples from different industries'}
            </span>
            {content.examples.map((example) => (
              <button
                key={example.title}
                type="button"
                className="ds-example-card"
                onClick={() => loadExample(example.text)}
              >
                <span className="ds-example-title">{example.title}</span>
                <span className="ds-example-preview">{example.preview}</span>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </section>
  );
}
