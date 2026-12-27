'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  calculateDraftProposalTotals, calculateProposalTotals, proposalDraftSchema, structuredProposalSchema
} from '@blinkera/domain/provider-commercial';
import {
  EcoClientError, LoadState, Section, errorText, styles as s, useEco, useEcoAction,
  type EcoResult
} from './common';
import {
  ActionError, Check, CommercialStatus, Field, Money, ProposalAttachments, ProviderFees,
  SelectField, linesOf, list, rec, str, trimDecimal, type Opportunity
} from './commercial-common';

const textFields = [
  'title', 'summary', 'understanding', 'solution', 'technicalSpecifications',
  'deliverySchedule', 'paymentTerms', 'warranty', 'assumptions', 'exclusions', 'alternatives'
] as const;
type TextField = typeof textFields[number];

type Line = {
  offeringId: string | null;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
};

type Form = Record<TextField, string> & {
  lines: Line[];
  currency: string;
  deliveryCost: string;
  taxAmount: string;
  leadTimeDays: string;
  validUntil: string;
  questions: string;
  revisionReason: string;
};

type Offering = { id: string; title: string; unit: string; currency: string; price: string };
type Loaded = {
  form: Form;
  proposalId: string | null;
  version: number | null;
  latestVersion: number | null;
  status: string | null;
  previouslySubmitted: boolean;
  blocked: boolean;
  opportunity: Opportunity | null;
  offerings: Offering[];
};

const emptyLine = (): Line => ({ offeringId: null, description: '', quantity: '1', unit: '', unitPrice: '' });

function emptyForm(): Form {
  return {
    title: '', summary: '', understanding: '', solution: '', technicalSpecifications: '',
    deliverySchedule: '', paymentTerms: '', warranty: '', assumptions: '', exclusions: '',
    alternatives: '', lines: [emptyLine()], currency: '', deliveryCost: '0.00', taxAmount: '0.00',
    leadTimeDays: '', validUntil: '', questions: '', revisionReason: ''
  };
}

function parseLines(value: unknown): Line[] | null {
  let input = value;
  if (typeof input === 'string') {
    try { input = JSON.parse(input) as unknown; } catch { return null; }
  }
  if (!Array.isArray(input) || !input.length) return null;
  return input.slice(0, 50).map((item) => {
    const line = rec(item);
    return {
      offeringId: typeof line.offeringId === 'string' && line.offeringId ? line.offeringId : null,
      description: str(line.description),
      quantity: trimDecimal(line.quantity),
      unit: str(line.unit),
      unitPrice: str(line.unitPrice)
    };
  });
}

function applyValues(form: Form, values: Record<string, unknown>): Form {
  const next: Form = { ...form, lines: form.lines.map((l) => ({ ...l })) };
  for (const key of textFields) {
    if (typeof values[key] === 'string') next[key] = values[key] as string;
  }
  for (const key of ['currency', 'deliveryCost', 'taxAmount', 'leadTimeDays', 'revisionReason'] as const) {
    if (typeof values[key] === 'string' || typeof values[key] === 'number') next[key] = str(values[key]);
  }
  if (typeof values.validUntil === 'string') next.validUntil = values.validUntil.slice(0, 10);
  if (Array.isArray(values.questions)) next.questions = list(values.questions).join('\n');
  else if (typeof values.questions === 'string') {
    const raw = values.questions;
    let parsed: unknown = null;
    if (raw.trim().startsWith('[')) {
      try { parsed = JSON.parse(raw) as unknown; } catch { parsed = null; }
    }
    next.questions = Array.isArray(parsed) ? list(parsed).join('\n') : raw;
  }
  const lines = parseLines(values.lines);
  if (lines) next.lines = lines;
  return next;
}

type Props = {
  opportunityId: string;
  initial?: Record<string, unknown>;
  onSaved?: (proposalId: string) => void;
  onCancel?: () => void;
};

export function ProposalEditor(props: Props) {
  const { organizationId } = useEco();
  return <ProposalEditorLoader key={`${organizationId ?? ''}:${props.opportunityId}`} {...props} />;
}

function ProposalEditorLoader(props: Props) {
  const { opportunityId, initial } = props;
  const { t, call, locale } = useEco();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [initialValues] = useState(initial);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [opportunities, workspace] = await Promise.all([
          call('listEcoOpportunities'),
          call('getProviderEcoWorkspace')
        ]);
        const opportunity = opportunities.find((o) => o.id === opportunityId) ?? null;
        let proposalId = opportunity?.proposalId ?? null;
        if (!opportunity) {
          const deals = await call('listEcoDeals');
          proposalId = deals.find((d) => d.opportunityId === opportunityId)?.id ?? null;
        }
        if (!opportunity && !proposalId) {
          throw new EcoClientError(locale === 'ar' ? 'لم يتم العثور على الفرصة.' : 'Opportunity not found.');
        }
        let form = emptyForm();
        let version: number | null = null;
        let latestVersion: number | null = null;
        let status: string | null = null;
        let previouslySubmitted = false;
        let blocked = false;

        if (proposalId) {
          const deal = await call('getEcoDeal', proposalId);
          if (deal.viewer !== 'provider') {
            throw new EcoClientError(locale === 'ar' ? 'يمكن للمورد فقط تعديل هذا العرض.' : 'Only the provider can edit this proposal.');
          }
          const latest = deal.versions[0];
          const current = latest && latest.versionNumber > deal.proposal.currentVersion && latest.detail && !latest.detail.submittedAt
            ? latest
            : deal.versions.find((v) => v.versionNumber === deal.proposal.currentVersion) ?? latest;
          version = deal.proposal.currentVersion;
          latestVersion = latest?.versionNumber ?? version;
          status = deal.proposal.status;
          previouslySubmitted = deal.versions.some((v) => Boolean(v.detail?.submittedAt)) ||
            deal.events.some((e) => e.eventType === 'submitted');
          blocked = deal.agreements.some((a) => a.status === 'recorded');
          if (current) {
            if (current.detail) {
              const savedDetails = rec(current.detail.details);
              form = applyValues(form, {
                ...savedDetails,
                currency: typeof savedDetails.currency === 'string' ? savedDetails.currency : current.detail.currency,
                deliveryCost: savedDetails.deliveryCost === '' ? '' : current.detail.deliveryCost,
                taxAmount: savedDetails.taxAmount === '' ? '' : current.detail.taxAmount,
                validUntil: current.detail.validUntil ?? '',
                lines: Array.isArray(savedDetails.draftLines) ? savedDetails.draftLines : current.lines,
                revisionReason: current.detail.submittedAt ? '' : str(savedDetails.revisionReason)
              });
            } else {
              const lead = /^(\d+) days$/.exec(current.deliveryTimeline);
              form = applyValues(form, {
                title: current.title,
                summary: current.summary,
                currency: current.currency,
                paymentTerms: current.commercialTerms,
                deliverySchedule: current.deliveryTimeline,
                leadTimeDays: lead?.[1] ?? '',
                lines: [{
                  offeringId: null,
                  description: current.title,
                  quantity: '1',
                  unit: '',
                  unitPrice: current.priceAmount
                }]
              });
            }
          }
        } else {
          const commercial = workspace.bundle.records.commercial[0]?.data;
          const currencies = list(commercial?.currencies);
          form.currency = opportunity?.criteria.currency || currencies[0] || '';
          if (initialValues) form = applyValues(form, initialValues);
        }

        const offerings: Offering[] = workspace.bundle.records.offerings.map((o) => ({
          id: o.id,
          title: str(o.data.title) || o.id,
          unit: str(o.data.unit),
          currency: str(o.data.currency),
          price: str(o.data.priceMin)
        }));
        if (!cancelled) {
          setLoaded({ form, proposalId, version, latestVersion, status, previouslySubmitted, blocked, opportunity, offerings });
        }
      } catch (err) {
        if (!cancelled) setError(errorText(err, locale));
      }
    })();
    return () => { cancelled = true; };
  }, [call, locale, opportunityId, attempt, initialValues]);

  const reload = () => {
    setLoaded(null);
    setError(null);
    setAttempt((a) => a + 1);
  };

  if (error) return <LoadState error={error} retry={reload} />;
  if (!loaded) return <LoadState loading />;
  return (
    <ProposalForm
      {...props}
      loaded={loaded}
      reload={reload}
      cancelLabel={t('Cancel', 'إلغاء')}
    />
  );
}

function ProposalForm({
  opportunityId, onSaved, onCancel, loaded, reload, cancelLabel
}: Props & { loaded: Loaded; reload: () => void; cancelLabel: string }) {
  const { t, call, href, locale } = useEco();
  const router = useRouter();
  const [form, setForm] = useState<Form>(loaded.form);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmed, setConfirmed] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(loaded.proposalId);
  const [savedVersion, setSavedVersion] = useState<number | null>(loaded.version);
  const [savedLatestVersion, setSavedLatestVersion] = useState<number | null>(loaded.latestVersion);
  const [savedStatus, setSavedStatus] = useState<string | null>(loaded.status);
  const [previouslySubmitted, setPreviouslySubmitted] = useState(loaded.previouslySubmitted);
  const [opportunity, setOpportunity] = useState(loaded.opportunity);
  const [feeError, setFeeError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const action = useEcoAction();
  const consumed = useRef(false);

  useEffect(() => {
    if (consumed.current) return;
    consumed.current = true;
    const key = `blinkera-proposal-draft:${opportunityId}`;
    try {
      const raw = window.sessionStorage.getItem(key);
      if (raw === null) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw) as unknown;
      } catch {
        window.sessionStorage.removeItem(key);
        setAiNotice(t('The assistant draft could not be read. Your existing proposal is unchanged.', 'تعذّرت قراءة مسودة المساعد. لم يتغير عرضك الحالي.'));
        return;
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        window.sessionStorage.removeItem(key);
        setAiNotice(t('The assistant draft could not be read. Your existing proposal is unchanged.', 'تعذّرت قراءة مسودة المساعد. لم يتغير عرضك الحالي.'));
        return;
      }
      const values = Object.fromEntries(
        Object.entries(parsed as Record<string, unknown>).filter(([, v]) => typeof v === 'string')
      );
      setForm((prev) => applyValues(prev, values));
      window.sessionStorage.removeItem(key);
      setAiNotice(t(
        'The assistant draft has been applied. Review and edit it before saving or submitting.',
        'تم تطبيق مسودة المساعد. راجعها وعدّلها قبل الحفظ أو التقديم.'
      ));
    } catch {
      setAiNotice(t('Browser storage is unavailable, so an assistant draft could not be loaded.', 'تخزين المتصفح غير متاح، لذلك تعذّر تحميل مسودة المساعد.'));
    }
  }, [opportunityId, t]);

  const labels: Record<TextField, [string, string, number, boolean]> = {
    title: [t('Proposal title', 'عنوان العرض'), '', 160, true],
    summary: [t('Summary', 'الملخص'), '', 1200, true],
    understanding: [t('Understanding of requirements', 'فهم المتطلبات'), '', 3000, true],
    solution: [t('Proposed solution', 'الحل المقترح'), '', 3000, true],
    technicalSpecifications: [t('Technical specifications', 'المواصفات التقنية'), '', 3000, false],
    deliverySchedule: [t('Delivery schedule', 'جدول التسليم'), '', 2000, true],
    paymentTerms: [t('Payment terms', 'شروط الدفع'), '', 2000, true],
    warranty: [t('Warranty', 'الضمان'), '', 1000, false],
    assumptions: [t('Assumptions', 'الافتراضات'), '', 2000, false],
    exclusions: [t('Exclusions', 'الاستثناءات'), '', 2000, false],
    alternatives: [t('Alternatives', 'البدائل'), '', 2000, false]
  };

  function fieldName(key: string): string {
    if ((textFields as readonly string[]).includes(key)) return labels[key as TextField][0];
    const names: Record<string, string> = {
      lines: t('Line items', 'بنود العرض'),
      description: t('Description', 'الوصف'),
      quantity: t('Quantity', 'الكمية'),
      unit: t('Unit', 'الوحدة'),
      unitPrice: t('Unit price', 'سعر الوحدة'),
      offeringId: t('Product or service', 'المنتج أو الخدمة'),
      currency: t('Currency', 'العملة'),
      deliveryCost: t('Delivery cost', 'تكلفة التوصيل'),
      taxAmount: t('Tax amount', 'قيمة الضريبة'),
      leadTimeDays: t('Lead time (days)', 'مدة التنفيذ (أيام)'),
      validUntil: t('Valid until', 'صالح حتى'),
      questions: t('Questions', 'الأسئلة'),
      revisionReason: t('Revision reason', 'سبب التعديل')
    };
    return names[key] ?? key;
  }

  function update<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
      setConfirmed(false);
      setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function updateLine(index: number, patch: Partial<Line>) {
    setForm((prev) => ({ ...prev, lines: prev.lines.map((line, i) => i === index ? { ...line, ...patch } : line) }));
    setConfirmed(false);
    setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) =>
      key !== 'lines' && !Object.keys(patch).some((p) => key === `lines.${index}.${p}`)
    )));
  }

  let totals: ReturnType<typeof calculateProposalTotals> | null = null;
  let totalsError = '';
  const moneyPattern = /^\d{1,12}(\.\d{1,2})?$/;
  const quantityPattern = /^\d{1,10}(\.\d{1,3})?$/;
  const calculable = form.lines.every((l) => quantityPattern.test(l.quantity.trim()) && moneyPattern.test(l.unitPrice.trim())) &&
    moneyPattern.test(form.deliveryCost.trim()) && moneyPattern.test(form.taxAmount.trim());
  if (calculable) {
    try {
      totals = calculateProposalTotals({
        lines: form.lines.map((l) => ({ quantity: l.quantity.trim(), unitPrice: l.unitPrice.trim() })),
        deliveryCost: form.deliveryCost.trim(),
        taxAmount: form.taxAmount.trim()
      });
    } catch {
      totalsError = t('The proposal total is too large.', 'إجمالي العرض كبير جدًا.');
    }
  }

  const opportunityClosed = !opportunity || opportunity.status !== 'published' ||
    opportunity.closed || opportunity.expired ||
    Boolean(opportunity.proposalDeadline && new Date(opportunity.proposalDeadline).getTime() < Date.now());
  const locked = loaded.blocked || opportunityClosed ||
    Boolean(savedStatus && !['draft', 'submitted', 'under_review', 'shortlisted'].includes(savedStatus)) ||
    opportunity?.match.eligibility === 'ineligible';
  const isRevision = Boolean(savedId && (previouslySubmitted || savedStatus !== 'draft'));
  async function refreshFees() {
    try {
      const all = await call('listEcoOpportunities');
      setOpportunity(all.find((o) => o.id === opportunityId) ?? null);
      setFeeError(null);
    } catch (err) {
      setFeeError(errorText(err, locale));
    }
  }

  async function save(submit: boolean) {
    if (locked) return;
    const result = await action.run(async () => {
      const local: Record<string, string> = {};
      const lead = form.leadTimeDays.trim();
      if ((submit || lead) && !/^\d+$/.test(lead)) {
        local.leadTimeDays = t('Enter a whole number of days.', 'أدخل عدد أيام صحيحًا.');
      }
      if (submit && isRevision && form.revisionReason.trim().length < 3) {
        local.revisionReason = t('Explain the reason for this revision (at least 3 characters).', 'وضّح سبب هذا التعديل (3 أحرف على الأقل).');
      }
      if (submit && !confirmed) {
        throw new EcoClientError(t('Confirm the proposal before submitting.', 'أكّد العرض قبل تقديمه.'));
      }
      const input = {
        opportunityId,
        ...Object.fromEntries(textFields.map((key) => [key, form[key]])),
        lines: form.lines.map((l) => ({
          offeringId: l.offeringId,
          description: l.description,
          quantity: l.quantity.trim(),
          unit: l.unit,
          unitPrice: l.unitPrice.trim()
        })),
        currency: form.currency.trim().toUpperCase(),
        deliveryCost: form.deliveryCost.trim(),
        taxAmount: form.taxAmount.trim(),
        leadTimeDays: /^\d+$/.test(lead) ? Number(lead) : !submit && !lead ? null : -1,
        validUntil: form.validUntil,
        questions: linesOf(form.questions),
        submit,
        ...(savedVersion !== null ? { expectedVersion: savedVersion } : {}),
        ...(savedLatestVersion !== null ? { expectedLatestVersion: savedLatestVersion } : {}),
        revisionReason: form.revisionReason.trim()
      };
      const parsed = submit ? structuredProposalSchema.safeParse(input) : proposalDraftSchema.safeParse(input);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const key = issue.path.join('.');
          if (!local[key]) {
            local[key] = locale === 'ar'
              ? `تحقق من قيمة حقل ${fieldName(String(issue.path[issue.path.length - 1] ?? key))}.`
              : issue.message;
          }
        }
      }
      if (form.validUntil) {
        const end = new Date(`${form.validUntil}T23:59:59Z`);
        if (Number.isNaN(end.getTime()) || end.toISOString().slice(0, 10) !== form.validUntil || end.getTime() <= Date.now()) {
          local.validUntil = t('Enter a future validity date.', 'أدخل تاريخ صلاحية مستقبليًا.');
        }
      }
      if (parsed.success) {
        try {
          calculateDraftProposalTotals(proposalDraftSchema.parse({ ...parsed.data, submit: false }));
        } catch {
          local.lines = t('The proposal total is too large.', 'إجمالي العرض كبير جدًا.');
        }
      }
      setErrors(local);
      if (Object.keys(local).length || !parsed.success) {
        const first = Object.keys(local)[0];
        if (first) {
          const element = document.querySelector<HTMLElement>(`[data-proposal-field="${CSS.escape(first)}"] input, [data-proposal-field="${CSS.escape(first)}"] textarea, [data-proposal-field="${CSS.escape(first)}"] select`);
          element?.focus();
        }
        throw new EcoClientError(t('Check the highlighted fields.', 'راجع الحقول المحددة.'));
      }
      try {
        return await call('saveEcoProposal', parsed.data);
      } catch (err) {
        if (err instanceof EcoClientError) {
          if (err.field) setErrors((prev) => ({ ...prev, [err.field!]: err.message }));
          if (/has changed|Reload the latest/i.test(err.message)) setConflict(true);
        }
        throw err;
      }
    }, submit ? t('Proposal submitted to Blinkera Operations.', 'تم تقديم العرض إلى فريق عمليات Blinkera.') : t('Proposal draft saved.', 'تم حفظ مسودة العرض.'));

    if (result.ok) {
      const saved: EcoResult<'saveEcoProposal'> = result.data;
      setSavedId(saved.proposalId);
      setSavedVersion(saved.versionNumber);
      setSavedLatestVersion(saved.latestVersion);
      setSavedStatus(saved.status);
      if (submit) setPreviouslySubmitted(true);
      setConfirmed(false);
      setForm((prev) => ({ ...prev, revisionReason: '' }));
      if (onSaved) onSaved(saved.proposalId);
      else router.push(href(`/provider-deals/${saved.proposalId}`));
    }
  }

  const renderText = (key: TextField) => {
    const [title, , max, required] = labels[key];
    return (
      <div key={key} data-proposal-field={key} className={key === 'title' ? undefined : s.wide}>
        <Field label={title} value={form[key]} onChange={(v) => update(key, v)}
          type={key === 'title' ? 'text' : 'textarea'} maxLength={max} required={required}
          error={errors[key]} />
      </div>
    );
  };

  const errorEntries = Object.entries(errors);

  return (
    <div className={s.stack}>
      <Section
        title={isRevision ? t('Revise proposal', 'تعديل العرض') : savedId ? t('Edit proposal draft', 'تعديل مسودة العرض') : t('Create proposal', 'إنشاء عرض')}
        description={opportunity?.title}
        actions={<>
          {savedStatus ? <CommercialStatus value={savedStatus} /> : null}
          {savedVersion ? <span className={s.muted}>{t('Version', 'الإصدار')} {savedVersion}</span> : null}
        </>}
      >
        <div className={s.stack}>
          {aiNotice ? <div className={s.notice} role="status">{aiNotice}</div> : null}
          {locked ? (
            <div className={s.notice}>
              {loaded.blocked
                ? t('This proposal has an accepted agreement. Changes must be made through an agreement amendment.', 'لهذا العرض اتفاقية مقبولة. يجب إجراء التغييرات من خلال تعديل الاتفاقية.')
                : opportunity?.match.eligibility === 'ineligible'
                  ? t('Your profile does not meet the mandatory requirements for this opportunity.', 'ملفك لا يستوفي المتطلبات الإلزامية لهذه الفرصة.')
                  : t('This proposal cannot be edited in its current state.', 'لا يمكن تعديل هذا العرض في حالته الحالية.')}
              {savedId ? <> <a href={href(`/provider-deals/${savedId}`)}>{t('View proposal', 'عرض التفاصيل')}</a></> : null}
            </div>
          ) : null}
          {isRevision && !locked ? (
            <div className={s.notice}>
              {t(
                'Saving a draft keeps your current proposal active. When you submit the revision, Blinkera Operations reviews it again, and pending agreement drafts are cancelled.',
                'يبقى عرضك الحالي كما هو عند حفظ مسودة. عند تقديم التعديل، يعيد فريق عمليات Blinkera مراجعته، وتُلغى مسودات الاتفاقيات المعلقة.'
              )}
            </div>
          ) : null}

          <form className={s.form} noValidate onSubmit={(e) => { e.preventDefault(); void save(false); }}>
            <fieldset disabled={locked || action.busy} className={s.form} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <div className={s.grid}>
                <div className={s.wide}>{renderText('title')}</div>
                {renderText('summary')}
                {renderText('understanding')}
                {renderText('solution')}
                {renderText('technicalSpecifications')}
              </div>

              <h3>{t('Products, services, and pricing', 'المنتجات والخدمات والأسعار')}</h3>
              {form.lines.map((line, index) => (
                <div className={s.editor} key={index} style={{ margin: 0 }}>
                  <div className={s.rowHead}>
                    <h4>{t('Item', 'البند')} {index + 1}</h4>
                    <button type="button" className={`${s.button} ${s.danger}`} disabled={form.lines.length === 1}
                      onClick={() => {
                        update('lines', form.lines.filter((_, i) => i !== index));
                        setErrors({});
                      }}>
                      {t('Remove item', 'حذف البند')}
                    </button>
                  </div>
                  <div className={s.grid}>
                    <div data-proposal-field={`lines.${index}.offeringId`}>
                      <SelectField label={t('Catalog product or service (optional)', 'منتج أو خدمة من الكتالوج (اختياري)')}
                        value={line.offeringId ?? ''}
                        onChange={(v) => {
                          const offering = loaded.offerings.find((o) => o.id === v);
                          updateLine(index, {
                            offeringId: v || null,
                            ...(offering ? {
                              description: line.description || offering.title.slice(0, 500),
                              unit: line.unit || offering.unit.slice(0, 60)
                            } : {})
                          });
                        }}>
                        <option value="">{t('Custom item', 'بند مخصص')}</option>
                        {line.offeringId && !loaded.offerings.some((o) => o.id === line.offeringId) ? (
                          <option value={line.offeringId}>{t('Previously selected item (unavailable)', 'عنصر محدد سابقًا (غير متاح)')}</option>
                        ) : null}
                        {loaded.offerings.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
                      </SelectField>
                    </div>
                    <div data-proposal-field={`lines.${index}.description`}>
                      <Field label={t('Description', 'الوصف')} value={line.description} required maxLength={500}
                        onChange={(v) => updateLine(index, { description: v })} error={errors[`lines.${index}.description`]} />
                    </div>
                  </div>
                  <div className={s.grid3} style={{ marginTop: 12 }}>
                    <div data-proposal-field={`lines.${index}.quantity`}>
                      <Field label={t('Quantity', 'الكمية')} type="decimal" value={line.quantity} required
                        onChange={(v) => updateLine(index, { quantity: v })} error={errors[`lines.${index}.quantity`]} />
                    </div>
                    <div data-proposal-field={`lines.${index}.unit`}>
                      <Field label={t('Unit', 'الوحدة')} value={line.unit} maxLength={60}
                        onChange={(v) => updateLine(index, { unit: v })} error={errors[`lines.${index}.unit`]} />
                    </div>
                    <div data-proposal-field={`lines.${index}.unitPrice`}>
                      <Field label={t('Unit price', 'سعر الوحدة')} type="decimal" value={line.unitPrice} required
                        onChange={(v) => updateLine(index, { unitPrice: v })} error={errors[`lines.${index}.unitPrice`]} />
                    </div>
                  </div>
                  <p className={s.muted} style={{ marginTop: 10 }}>
                    {t('Line total', 'إجمالي البند')}: {totals ? <Money amount={totals.lines[index]} currency={form.currency.toUpperCase()} /> : '—'}
                  </p>
                </div>
              ))}
              {errors.lines ? <div className={s.error}>{errors.lines}</div> : null}
              <div>
                <button type="button" className={s.button} disabled={form.lines.length >= 50}
                  onClick={() => update('lines', [...form.lines, emptyLine()])}>
                  {t('Add line item', 'إضافة بند')}
                </button>
              </div>

              <div className={s.grid3}>
                <div data-proposal-field="currency">
                  <Field label={t('Currency', 'العملة')} value={form.currency} required maxLength={3} dir="ltr"
                    onChange={(v) => update('currency', v.toUpperCase())} error={errors.currency}
                    hint={t('Three-letter currency code', 'رمز العملة من ثلاثة أحرف')} />
                </div>
                <div data-proposal-field="deliveryCost">
                  <Field label={t('Delivery cost', 'تكلفة التوصيل')} type="decimal" value={form.deliveryCost} required
                    onChange={(v) => update('deliveryCost', v)} error={errors.deliveryCost} />
                </div>
                <div data-proposal-field="taxAmount">
                  <Field label={t('Tax amount', 'قيمة الضريبة')} type="decimal" value={form.taxAmount} required
                    onChange={(v) => update('taxAmount', v)} error={errors.taxAmount} />
                </div>
              </div>
              <div className={s.notice} aria-live="polite">
                {totals ? (
                  <dl className={s.details}>
                    <div><dt>{t('Subtotal', 'المجموع الفرعي')}</dt><dd><Money amount={totals.subtotal} currency={form.currency.toUpperCase()} /></dd></div>
                    <div><dt>{t('Delivery cost', 'تكلفة التوصيل')}</dt><dd><Money amount={totals.deliveryCost} currency={form.currency.toUpperCase()} /></dd></div>
                    <div><dt>{t('Tax amount', 'قيمة الضريبة')}</dt><dd><Money amount={totals.taxAmount} currency={form.currency.toUpperCase()} /></dd></div>
                    <div><dt>{t('Total', 'الإجمالي')}</dt><dd><strong><Money amount={totals.total} currency={form.currency.toUpperCase()} /></strong></dd></div>
                  </dl>
                ) : <span>{totalsError || t('Enter valid quantities and amounts to calculate the total.', 'أدخل كميات ومبالغ صحيحة لحساب الإجمالي.')}</span>}
              </div>

              <h3>{t('Delivery and terms', 'التسليم والشروط')}</h3>
              <div className={s.grid}>
                <div data-proposal-field="leadTimeDays">
                  <Field label={t('Lead time (days)', 'مدة التنفيذ (أيام)')} type="integer" value={form.leadTimeDays} required
                    onChange={(v) => update('leadTimeDays', v)} error={errors.leadTimeDays} />
                </div>
                <div data-proposal-field="validUntil">
                  <Field label={t('Valid until', 'صالح حتى')} type="date" value={form.validUntil} required
                    onChange={(v) => update('validUntil', v)} error={errors.validUntil} />
                </div>
                {renderText('deliverySchedule')}
                {renderText('paymentTerms')}
                {renderText('warranty')}
                {renderText('assumptions')}
                {renderText('exclusions')}
                {renderText('alternatives')}
                <div className={s.wide} data-proposal-field="questions">
                  <Field label={t('Clarification questions', 'أسئلة استيضاحية')} type="textarea" value={form.questions}
                    onChange={(v) => update('questions', v)} error={errors.questions ?? Object.entries(errors).find(([k]) => k.startsWith('questions.'))?.[1]}
                    hint={t('One question per line. Questions are sent when you submit the proposal.', 'سؤال واحد في كل سطر. تُرسل الأسئلة عند تقديم العرض.')} />
                </div>
                {savedId ? (
                  <div className={s.wide} data-proposal-field="revisionReason">
                    <Field label={isRevision ? t('Reason for revision', 'سبب التعديل') : t('Change notes (optional)', 'ملاحظات التغيير (اختياري)')}
                      type="textarea" value={form.revisionReason} required={isRevision} maxLength={1000}
                      onChange={(v) => update('revisionReason', v)} error={errors.revisionReason} />
                  </div>
                ) : null}
              </div>

              <p className={s.hint}>
                {t(
                  'Blinkera Operations reviews submitted proposals before shortlisting them for the buyer. Project payment is made directly between the buyer and provider.',
                  'يراجع فريق عمليات Blinkera العروض المقدمة قبل إدراجها في القائمة المختصرة للمشتري. يتم دفع قيمة المشروع مباشرة بين المشتري والمورد.'
                )}
              </p>
              <Check checked={confirmed} onChange={setConfirmed}>
                {t('I have reviewed this proposal and confirm its submission to Blinkera Operations.', 'راجعت هذا العرض وأؤكد تقديمه إلى فريق عمليات Blinkera.')}
              </Check>
            </fieldset>

            {errorEntries.length ? (
              <div className={s.error} role="alert">
                <ul className={s.detailList}>
                  {errorEntries.map(([key, message]) => {
                    const parts = key.split('.');
                    const name = parts[0] === 'lines' && parts.length === 3
                      ? `${t('Item', 'البند')} ${Number(parts[1]) + 1} — ${fieldName(parts[2]!)}`
                      : fieldName(parts[0]!);
                    return <li key={key}>{name}: {message}</li>;
                  })}
                </ul>
              </div>
            ) : null}
            <ActionError error={action.error} />
            {conflict ? (
              <div><button type="button" className={s.button} onClick={reload}>{t('Discard changes and load latest version', 'تجاهل التغييرات وتحميل أحدث إصدار')}</button></div>
            ) : null}
            <div className={s.footerActions}>
              <div className={s.actions}>
                {!locked ? (
                  <>
                    <button type="submit" className={s.button} disabled={action.busy}>
                      {action.busy ? t('Saving…', 'جارٍ الحفظ…') : t('Save draft', 'حفظ المسودة')}
                    </button>
                    <button type="button" className={`${s.button} ${s.primary}`} disabled={action.busy || !confirmed}
                      onClick={() => void save(true)}>
                      {isRevision ? t('Submit revision', 'تقديم التعديل') : t('Submit proposal', 'تقديم العرض')}
                    </button>
                  </>
                ) : null}
              </div>
              {onCancel ? <button type="button" className={s.button} disabled={action.busy} onClick={onCancel}>{cancelLabel}</button> : null}
            </div>
          </form>
        </div>
      </Section>

      {opportunity ? (
        <Section title={t('Provider fees', 'رسوم المورد')}>
          <ActionError error={feeError} />
          <ProviderFees opportunity={opportunity} onChanged={refreshFees} />
        </Section>
      ) : null}
      {savedId ? (
        <Section title={t('Proposal attachments', 'مرفقات العرض')}>
          <ProposalAttachments proposalId={savedId} opportunityId={opportunityId} />
        </Section>
      ) : (
        <p className={s.muted}>{t('Save the proposal to add attachments.', 'احفظ العرض لإضافة المرفقات.')}</p>
      )}
    </div>
  );
}
