'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import {
  Details, EcoClientError, Empty, LoadState, Status, errorText, fileUrl, formatDate,
  statusLabel, styles as s, useEco, useEcoAction, useEcoData,
  type EcoLocale, type EcoResult
} from './common';

export type Rec = Record<string, unknown>;
export type Opportunity = EcoResult<'listEcoOpportunities'>[number];
export type Deal = EcoResult<'getEcoDeal'>;
export type Fee = Opportunity['fees'][number];
export type Account = {
  userId: string;
  activeOrganizationId: string | null;
  organizations: Array<{ id: string; name: string; slug: string; kind: string; role: string }>;
};

export function rec(value: unknown): Rec {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Rec : {};
}
export function str(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return '';
}
export function list(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}
export function linesOf(value: string): string[] {
  return value.split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
}
export function normalizeDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/٫/g, '.');
}
export function trimDecimal(value: unknown): string {
  const text = str(value);
  if (!/^\d+\.\d+$/.test(text)) return text;
  return text.replace(/0+$/, '').replace(/\.$/, '');
}
export function money(amount: unknown, currency: unknown): string {
  const value = str(amount);
  if (!value) return '—';
  return `${value} ${str(currency)}`.trim();
}
export function dateTime(value: string | null | undefined, locale: EcoLocale): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
  }).format(d);
}
export function localDateTime(value: string): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const arabic: Record<string, string> = {
  issued: 'فاتورة صادرة', pending_review: 'بانتظار المراجعة', closed: 'مغلق',
  awarded: 'تمت الترسية', unpublished: 'غير منشور', eligible: 'مؤهل',
  created: 'تم الإنشاء', revised: 'تمت المراجعة والتعديل', status_changed: 'تغيير الحالة',
  'proposal.submitted': 'تقديم العرض', 'proposal.draft_saved': 'حفظ مسودة العرض',
  'proposal.review': 'بدء مراجعة العرض', 'proposal.shortlist': 'إدراج العرض في القائمة المختصرة',
  'proposal.reject': 'رفض العرض', 'proposal.withdraw': 'سحب العرض',
  'agreement.amended': 'إعداد تعديل على الاتفاقية', 'agreement.drafted': 'إعداد مسودة اتفاقية',
  'agreement.accept': 'قبول الاتفاقية', 'agreement.reject': 'رفض الاتفاقية',
  'agreement.cancel': 'إلغاء الاتفاقية', 'agreement.complete': 'تأكيد اكتمال الاتفاقية',
  'negotiation.closed': 'إغلاق التفاوض',
  capabilities: 'القدرات', offerings: 'المنتجات والخدمات', experience: 'سجل الأعمال',
  portfolio: 'معرض الأعمال', documents: 'المستندات', locations: 'المواقع',
  clarification: 'استفسار', technical: 'سؤال تقني', response: 'رد',
  recorded: 'مقبولة من الطرفين'
};
const english: Record<string, string> = { recorded: 'Accepted by both parties' };

export function label(value: string | null | undefined, locale: EcoLocale): string {
  if (!value) return locale === 'ar' ? 'غير محدد' : 'Not specified';
  if (locale === 'ar' && arabic[value]) return arabic[value]!;
  if (locale === 'en' && english[value]) return english[value]!;
  return statusLabel(value, locale);
}

export function CommercialStatus({ value }: { value: string | null | undefined }) {
  const { locale } = useEco();
  if (value && (arabic[value] || english[value])) {
    const tone = value === 'recorded' ? s.positive : value === 'pending_review' || value === 'issued' ? s.warning : '';
    return <span className={`${s.status} ${tone}`}>{label(value, locale)}</span>;
  }
  return <Status value={value} />;
}

export function authorLabel(kind: string, t: (en: string, ar: string) => string) {
  if (kind === 'provider') return t('Provider', 'المورد');
  if (kind === 'customer') return t('Buyer', 'المشتري');
  if (kind === 'platform') return t('Blinkera Operations', 'فريق عمليات Blinkera');
  return kind;
}

export function Field({
  label: title, value, onChange, type = 'text', required, maxLength, minLength,
  hint, disabled, wide, error, rows, placeholder, dir
}: {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'textarea' | 'date' | 'datetime-local' | 'decimal' | 'integer';
  required?: boolean;
  maxLength?: number;
  minLength?: number;
  hint?: ReactNode;
  disabled?: boolean;
  wide?: boolean;
  error?: string;
  rows?: number;
  placeholder?: string;
  dir?: 'ltr' | 'rtl' | 'auto';
}) {
  const id = useId();
  const numeric = type === 'decimal' || type === 'integer';
  const common = {
    id,
    value,
    required,
    disabled,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': hint || error ? `${id}-hint` : undefined
  };
  return (
    <div className={`${s.field} ${wide ? s.wide : ''}`}>
      <label htmlFor={id}>{title}{required ? ' *' : ''}</label>
      {type === 'textarea' ? (
        <textarea {...common} dir={dir ?? 'auto'} rows={rows ?? 3} maxLength={maxLength} minLength={minLength}
          placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input {...common} type={numeric ? 'text' : type}
          inputMode={type === 'decimal' ? 'decimal' : type === 'integer' ? 'numeric' : undefined}
          dir={numeric || type === 'date' || type === 'datetime-local' ? 'ltr' : dir ?? 'auto'}
          maxLength={maxLength} minLength={minLength} placeholder={placeholder}
          onChange={(e) => onChange(numeric ? normalizeDigits(e.target.value) : e.target.value)} />
      )}
      {hint || error ? (
        <span id={`${id}-hint`} className={s.hint} style={error ? { color: '#9b2822' } : undefined}>
          {error || hint}
        </span>
      ) : null}
    </div>
  );
}

export function SelectField({
  label: title, value, onChange, children, disabled, required
}: {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className={s.field}>
      <label htmlFor={id}>{title}</label>
      <select id={id} value={value} disabled={disabled} required={required} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </div>
  );
}

export function Check({
  checked, onChange, children, disabled
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className={s.check}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function Facts({ items }: { items: Array<[ReactNode, ReactNode]> }) {
  return (
    <dl className={s.details}>
      {items.map(([key, value], index) => (
        <div key={index}>
          <dt>{key}</dt>
          <dd>{value === null || value === undefined || value === '' ? '—' : value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Text({ value }: { value: unknown }) {
  const text = str(value);
  return text ? <span className={s.prewrap} dir="auto">{text}</span> : <span>—</span>;
}

export function Items({ value }: { value: unknown }) {
  const items = list(value);
  if (!items.length) return <span>—</span>;
  return <ul className={s.detailList}>{items.map((item, i) => <li key={i} dir="auto">{item}</li>)}</ul>;
}

export function ActionError({ error }: { error: string | null }) {
  return error ? <div className={s.error} role="alert">{error}</div> : null;
}

export function Money({ amount, currency }: { amount: unknown; currency: unknown }) {
  return <bdi dir="ltr">{money(amount, currency)}</bdi>;
}

export function useAccount() {
  const { custom, organizationId } = useEco();
  return useEcoData(() => custom<Account>('account'), [organizationId]);
}

function feeCents(value: string): bigint {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new Error('Invalid fee amount.');
  const [whole = '0', fraction = ''] = value.split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}
function feeDecimal(cents: bigint): string {
  return `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`;
}

export function ProviderFees({
  opportunity, onChanged
}: {
  opportunity: Opportunity;
  onChanged: () => unknown;
}) {
  const { t, call, locale, organizationId } = useEco();
  const account = useAccount();
  const current = account.data?.organizations.find((o) => o.id === organizationId);
  const canFinance = Boolean(current?.role.split(',').some((r) => ['owner', 'admin', 'finance'].includes(r.trim())));
  const billing = useEcoData(async () => {
    if (!canFinance) return null;
    return call('getEcoProviderBilling');
  }, [canFinance, organizationId]);
  const action = useEcoAction();
  const [confirmed, setConfirmed] = useState<Record<string, string>>({});

  const subscriptions = (billing.data?.plans ?? []).filter((p) =>
    (p.model === 'subscription' || p.model === 'hybrid') &&
    (!p.categorySlug || p.categorySlug === opportunity.category)
  );

  const modelLabel = (model: string) => {
    switch (model) {
      case 'subscription': return t('Subscription', 'اشتراك');
      case 'qualified_access': return t('Qualified opportunity access', 'الوصول إلى فرصة مؤهلة');
      case 'connection': return t('Connection fee', 'رسوم الربط');
      case 'hybrid': return t('Hybrid plan', 'خطة مختلطة');
      default: return t('Platform fee', 'رسوم المنصة');
    }
  };

  async function confirmFee(
    planId: string, opportunityId: string | null, amount: string, currency: string, key: string,
    component: 'qualified_access' | 'connection' | null = null
  ) {
    const signature = `${amount}|${currency}`;
    if (confirmed[key] !== signature) return;
    const result = await action.run(
      () => call('confirmEcoProviderFee', {
        planId, opportunityId, ...(component ? { component } : {}),
        confirmed: true, expectedAmount: amount, expectedCurrency: currency
      }),
      t('Fee invoice created. The fee remains unpaid until payment is confirmed.', 'تم إنشاء فاتورة الرسوم. تظل الرسوم غير مدفوعة حتى تأكيد الدفع.')
    );
    setConfirmed((prev) => ({ ...prev, [key]: '' }));
    if (result.ok) {
      await Promise.all([billing.reload(), onChanged()]);
    } else {
      await Promise.all([billing.reload(), onChanged()]);
    }
  }

  async function checkout(invoiceId: string) {
    await action.run(async () => {
      const result = await call('checkoutEcoProviderInvoice', invoiceId, locale);
      if (!result.checkoutUrl) throw new EcoClientError(t('The payment provider did not return a checkout link.', 'لم يُرجع مزود الدفع رابط الدفع.'));
      const url = new URL(result.checkoutUrl);
      if (url.protocol !== 'https:') throw new EcoClientError(t('The checkout link is invalid.', 'رابط الدفع غير صالح.'));
      window.location.assign(url.toString());
    });
  }

  function controls(
    key: string, planId: string, opportunityId: string | null, amount: string, currency: string,
    invoiceId: string | null, status: string,
    connection = false, component: 'qualified_access' | 'connection' | null = null
  ) {
    if (status === 'paid' || status === 'covered') return null;
    if (!canFinance) {
      return <p className={s.hint}>{t('An owner, administrator, or finance member can confirm and pay this fee.', 'يمكن للمالك أو المسؤول أو عضو فريق المالية تأكيد هذه الرسوم ودفعها.')}</p>;
    }
    if (invoiceId) {
      return status === 'issued' ? (
        <div className={s.actions}>
          <button type="button" className={`${s.button} ${s.primary}`} disabled={action.busy} onClick={() => void checkout(invoiceId)}>
            {t('Pay invoice online', 'دفع الفاتورة إلكترونيًا')}
          </button>
          <a className={s.button} href={`/${locale}/provider/workspace/billing`}>{t('Provider billing', 'فواتير المورد')}</a>
        </div>
      ) : (
        <p className={s.hint}>{t('Review this invoice in provider billing.', 'راجع هذه الفاتورة في صفحة فواتير المورد.')} <a href={`/${locale}/provider/workspace/billing`}>{t('Open billing', 'فتح الفواتير')}</a></p>
      );
    }
    const signature = `${amount}|${currency}`;
    const closedConnection = connection && opportunity.status === 'closed' &&
      ['shortlisted', 'accepted'].includes(opportunity.proposalStatus ?? '');
    const unavailable = opportunityId !== null && opportunity.status !== 'published' && !closedConnection;
    return (
      <div className={s.stack} style={{ gap: 8, marginTop: 8 }}>
        <Check checked={confirmed[key] === signature} disabled={action.busy || unavailable}
          onChange={(v) => setConfirmed((prev) => ({ ...prev, [key]: v ? signature : '' }))}>
          {t('I confirm this provider fee of ', 'أؤكد رسوم المورد هذه بقيمة ')}
          <Money amount={amount} currency={currency} />
          {t(' and authorize Blinkera to issue an invoice.', ' وأسمح لـ Blinkera بإصدار فاتورة.')}
        </Check>
        <div>
          <button type="button" className={`${s.button} ${s.primary}`}
            disabled={action.busy || unavailable || confirmed[key] !== signature}
            onClick={() => void confirmFee(planId, opportunityId, amount, currency, key, component)}>
            {t('Confirm fee and create invoice', 'تأكيد الرسوم وإنشاء الفاتورة')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={s.stack}>
      <p className={s.muted}>
        {t(
          'Provider fees are charged separately from buyer fees. The buyer and provider agree on the project and pay each other directly.',
          'تُحصّل رسوم المورد بشكل منفصل عن رسوم المشتري. يتفق المشتري والمورد على المشروع ويتم الدفع بينهما مباشرة.'
        )}
      </p>
      <ActionError error={action.error} />
      <LoadState loading={account.loading} error={account.error} retry={account.reload} />
      <LoadState loading={billing.loading && canFinance} error={billing.error} retry={billing.reload} />
      {opportunity.match.eligibility === 'ineligible' ? (
        <p className={s.notice}>{t('No fee is charged for an ineligible opportunity.', 'لا تُفرض رسوم على فرصة غير مؤهلة.')}</p>
      ) : !opportunity.fees.length && !subscriptions.length ? (
        <p className={s.muted}>{t('No opportunity-specific provider fees apply.', 'لا تنطبق رسوم مورد خاصة بهذه الفرصة.')}</p>
      ) : null}
      <ul className={s.rows}>
        {opportunity.fees.map((fee) => {
          let amount = fee.amount;
          let invalid = false;
          if (fee.model === 'hybrid') {
            try {
              const components = Array.isArray(fee.components) ? fee.components as unknown[] : [];
              amount = feeDecimal(components.reduce<bigint>((sum, c) => sum + feeCents(str(rec(c).amount)), 0n));
            } catch {
              invalid = true;
            }
          }
          const invoice = billing.data?.charges.find((c) => c.invoiceId === fee.invoiceId);
          return (
            <li className={s.row} key={`${fee.id}:${fee.component ?? 'base'}`}>
              <div className={s.rowHead}>
                <div>
                  <strong dir="auto">{fee.name}</strong>
                  <div className={s.meta}>
                    <span>{modelLabel(fee.component ?? fee.model)}</span>
                    <span>{fee.model === 'connection' || fee.component === 'connection'
                      ? t('Required before the final agreement', 'مطلوبة قبل الاتفاقية النهائية')
                      : t('Required before submitting a proposal', 'مطلوبة قبل تقديم العرض')}</span>
                  </div>
                </div>
                <div className={s.actions}>
                  <strong><Money amount={invoice?.amount ?? amount} currency={invoice?.currency ?? fee.currency} /></strong>
                  <CommercialStatus value={fee.status} />
                </div>
              </div>
              {fee.model === 'hybrid' && Array.isArray(fee.components) && fee.components.length ? (
                <ul className={s.detailList}>
                  {(fee.components as unknown[]).map((c, i) => (
                    <li key={i}>{modelLabel(str(rec(c).kind))}: <Money amount={rec(c).amount} currency={fee.currency} /></li>
                  ))}
                </ul>
              ) : null}
              {invalid ? (
                <div className={s.error} role="alert">{t('The fee amount could not be read. Refresh and try again.', 'تعذّرت قراءة قيمة الرسوم. حدّث الصفحة وحاول مرة أخرى.')}</div>
              ) : controls(
                `fee:${fee.id}:${fee.component ?? 'base'}`, fee.id, opportunity.id, amount, fee.currency,
                fee.invoiceId, fee.status,
                fee.model === 'connection' || fee.component === 'connection', fee.component
              )}
            </li>
          );
        })}
        {subscriptions.map((plan) => {
          const charge = billing.data?.charges.find((c) =>
            c.planId === plan.id && c.opportunityId === null &&
            (c.status === 'issued' || (c.status === 'paid' && c.expiresAt && new Date(c.expiresAt).getTime() > Date.now()))
          );
          return (
            <li className={s.row} key={`sub:${plan.id}`}>
              <div className={s.rowHead}>
                <div>
                  <strong dir="auto">{plan.name}</strong>
                  <div className={s.meta}>
                    <span>{t('Subscription', 'اشتراك')}</span>
                    <span>{plan.billingPeriod === 'yearly' ? t('Yearly', 'سنوي') : t('Monthly', 'شهري')}</span>
                    {charge?.expiresAt ? <span>{t('Expires', 'ينتهي')} {formatDate(charge.expiresAt, locale)}</span> : null}
                  </div>
                </div>
                <div className={s.actions}>
                  <strong><Money amount={charge?.amount ?? plan.amount} currency={charge?.currency ?? plan.currency} /></strong>
                  <CommercialStatus value={charge?.status ?? 'unpaid'} />
                </div>
              </div>
              {controls(`sub:${plan.id}`, plan.id, null, plan.amount, plan.currency, charge?.invoiceId ?? null, charge?.status ?? 'unpaid')}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Clarifications({
  opportunityId, providerOrganizationId, onChanged, replyOnly = false
}: {
  opportunityId: string;
  providerOrganizationId?: string;
  onChanged?: () => unknown;
  replyOnly?: boolean;
}) {
  const { t, call, locale, organizationId } = useEco();
  const data = useEcoData(() => providerOrganizationId
    ? call('listEcoQuestions', opportunityId, providerOrganizationId)
    : call('listEcoQuestions', opportunityId), [opportunityId, providerOrganizationId, organizationId]);
  const action = useEcoAction();
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<'clarification' | 'technical'>('clarification');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  const [readError, setReadError] = useState<string | null>(null);
  const [workspaceFiles, setWorkspaceFiles] = useState<Array<{ id: string; fileName: string }>>([]);
  const [filesError, setFilesError] = useState<string | null>(null);

  const viewer = data.data?.viewer;
  useEffect(() => {
    if (viewer !== 'provider') return;
    let cancelled = false;
    void (async () => {
      try {
        const recipients = await call('listProviderFileRecipients');
        const buyer = recipients.find((r) => r.opportunityId === opportunityId);
        if (!buyer) return;
        const workspace = await call('getProviderEcoWorkspace');
        if (!cancelled) {
          setWorkspaceFiles(workspace.bundle.files
            .filter((f) => f.entityType !== 'documents' && f.visibility === 'shared' && f.sharedOrganizationIds.includes(buyer.id))
            .map((f) => ({ id: f.id, fileName: f.fileName })));
        }
      } catch {
        // File recipient discovery requires manager access. Other members can still ask questions.
        if (!cancelled) setWorkspaceFiles([]);
      }
    })();
    return () => { cancelled = true; };
  }, [viewer, call, opportunityId]);

  async function send() {
    const result = await action.run(async () => {
      if (body.trim().length < 2) throw new EcoClientError(t('Enter at least 2 characters.', 'أدخل حرفين على الأقل.'));
      return call('postEcoQuestion', {
        opportunityId,
        ...(providerOrganizationId ? { providerOrganizationId } : {}),
        kind: replyTo ? 'response' : kind,
        body: body.trim(),
        parentId: replyTo,
        fileIds: files
      });
    }, t('Message sent.', 'تم إرسال الرسالة.'));
    if (result.ok) {
      setBody('');
      setReplyTo(null);
      setFiles([]);
      await data.reload();
      await onChanged?.();
    }
  }

  async function markRead() {
    setReadError(null);
    try {
      if (providerOrganizationId) await call('markEcoQuestionsRead', opportunityId, providerOrganizationId);
      else await call('markEcoQuestionsRead', opportunityId);
      await data.reload();
    } catch (error) {
      setReadError(errorText(error, locale));
    }
  }

  const questions = data.data?.questions ?? [];
  const unread = questions.filter((q) => q.authorKind !== viewer && !q.readAt).length;
  const roots = questions.filter((q) => !q.parentId || !questions.some((p) => p.id === q.parentId));

  function renderQuestion(q: typeof questions[number], visited: Set<string>): ReactNode {
    if (visited.has(q.id)) return null;
    const next = new Set(visited);
    next.add(q.id);
    const children = questions.filter((c) => c.parentId === q.id);
    return (
      <div key={q.id} className={`${s.message} ${q.authorKind === viewer ? s.messageOwn : ''}`}>
        <div className={s.rowHead}>
          <div className={s.meta}>
            <strong>{authorLabel(q.authorKind, t)}</strong>
            <span>{label(q.kind, locale)}</span>
            <span>{dateTime(q.createdAt, locale)}</span>
            {q.authorKind !== viewer && !q.readAt ? <span className={`${s.status} ${s.warning}`}>{t('Unread', 'غير مقروء')}</span> : null}
          </div>
          <button type="button" className={s.linkButton} onClick={() => setReplyTo(q.id)}>{t('Reply', 'رد')}</button>
        </div>
        <p className={s.prewrap} dir="auto">{q.body}</p>
        {q.fileIds.length ? (
          <ul className={s.detailList}>
            {q.fileIds.map((id, i) => (
              <li key={id}>
                <a href={fileUrl(id)} target="_blank" rel="noreferrer">
                  {workspaceFiles.find((f) => f.id === id)?.fileName ?? `${t('Attachment', 'مرفق')} ${i + 1}`}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        {children.length ? (
          <div className={s.messages} style={{ marginInlineStart: 12, marginBottom: 0 }}>
            {children.map((c) => renderQuestion(c, next))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className={s.stack}>
      <LoadState loading={data.loading && !data.data} error={data.error} retry={data.reload} />
      {data.data ? (
        <>
          {viewer === 'provider' ? (
            <p className={s.muted}>{t('Blinkera Operations and the buyer can answer clarification questions. Negotiation opens after your proposal is shortlisted.', 'يمكن لفريق عمليات Blinkera وللمشتري الإجابة عن أسئلة الاستيضاح. يبدأ التفاوض بعد إدراج عرضك في القائمة المختصرة.')}</p>
          ) : null}
          {unread ? (
            <div><button type="button" className={s.button} onClick={() => void markRead()}>{t(`Mark ${unread} as read`, `تحديد ${unread} كمقروء`)}</button></div>
          ) : null}
          <ActionError error={readError} />
          {questions.length ? (
            <div className={s.messages}>{roots.map((q) => renderQuestion(q, new Set()))}</div>
          ) : <Empty>{t('No questions yet.', 'لا توجد أسئلة بعد.')}</Empty>}
          {replyOnly && !replyTo ? (
            <p className={s.notice}>{t('Select Reply to answer a provider question. Negotiation opens after Blinkera Operations shortlists the proposal.', 'اختر «رد» للإجابة عن سؤال المورد. يبدأ التفاوض بعد إدراج فريق عمليات Blinkera للعرض في القائمة المختصرة.')}</p>
          ) : null}
          <form className={s.form} style={replyOnly && !replyTo ? { display: 'none' } : undefined} onSubmit={(e) => { e.preventDefault(); void send(); }}>
            {replyTo ? (
              <div className={s.notice}>
                <div className={s.rowHead}>
                  <span>{t('Replying to', 'الرد على')}: <span dir="auto">{questions.find((q) => q.id === replyTo)?.body}</span></span>
                  <button type="button" className={s.linkButton} onClick={() => setReplyTo(null)}>{t('Cancel reply', 'إلغاء الرد')}</button>
                </div>
              </div>
            ) : (
              <SelectField label={t('Question type', 'نوع السؤال')} value={kind} onChange={(v) => setKind(v === 'technical' ? 'technical' : 'clarification')}>
                <option value="clarification">{t('Clarification', 'استفسار')}</option>
                <option value="technical">{t('Technical question', 'سؤال تقني')}</option>
              </SelectField>
            )}
            <Field label={replyTo ? t('Your answer', 'إجابتك') : t('Your question', 'سؤالك')} type="textarea"
              value={body} onChange={setBody} required minLength={2} maxLength={2000} disabled={action.busy} />
            {workspaceFiles.length ? (
              <details>
                <summary>{t('Attach shared files', 'إرفاق ملفات مشاركة')}</summary>
                <div className={s.choices}>
                  {workspaceFiles.map((f) => (
                    <Check key={f.id} checked={files.includes(f.id)}
                      disabled={!files.includes(f.id) && files.length >= 10}
                      onChange={(v) => {
                        setFilesError(null);
                        setFiles((prev) => v ? [...prev, f.id] : prev.filter((id) => id !== f.id));
                      }}>
                      {f.fileName}
                    </Check>
                  ))}
                </div>
              </details>
            ) : null}
            <ActionError error={filesError} />
            <ActionError error={action.error} />
            <div><button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || body.trim().length < 2}>
              {action.busy ? t('Sending…', 'جارٍ الإرسال…') : replyTo ? t('Send answer', 'إرسال الإجابة') : t('Send question', 'إرسال السؤال')}
            </button></div>
          </form>
        </>
      ) : null}
    </div>
  );
}

export function ProposalAttachments({
  proposalId, opportunityId, onChanged
}: {
  proposalId: string;
  opportunityId: string;
  onChanged?: () => unknown;
}) {
  const { t, call, upload, organizationId } = useEco();
  const data = useEcoData(async () => {
    const deal = await call('getEcoDeal', proposalId);
    if (deal.viewer !== 'provider') {
      return { deal, metadata: [] as EcoResult<'getProviderEcoWorkspace'>['bundle']['files'], manager: false, buyer: null as string | null };
    }
    const workspace = await call('getProviderEcoWorkspace');
    let buyer: string | null = null;
    if (workspace.manager) {
      const recipients = await call('listProviderFileRecipients');
      buyer = recipients.find((r) => r.opportunityId === opportunityId)?.id ?? null;
    }
    return {
      deal,
      metadata: workspace.bundle.files.filter((f) => f.entityType === 'proposal' && f.entityId === proposalId),
      manager: workspace.manager,
      buyer
    };
  }, [proposalId, opportunityId, organizationId]);
  const action = useEcoAction();
  const [file, setFile] = useState<File | null>(null);
  const [purpose, setPurpose] = useState('document');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [acknowledged, setAcknowledged] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const inputId = useId();

  async function refresh() {
    await data.reload();
    await onChanged?.();
  }

  async function send() {
    if (!file || !data.data) return;
    const buyer = data.data.buyer;
    const result = await action.run(async () => {
      if (visibility === 'shared' && !buyer) throw new EcoClientError(t('The buyer for this opportunity is unavailable for file sharing.', 'مشتري هذه الفرصة غير متاح لمشاركة الملفات.'));
      return upload(file, {
        entityType: 'proposal',
        entityId: proposalId,
        purpose,
        visibility,
        sharedOrganizationIds: visibility === 'shared' && buyer ? [buyer] : []
      });
    }, t('Attachment uploaded.', 'تم رفع المرفق.'));
    if (result.ok) {
      setFile(null);
      setAcknowledged(false);
      setInputKey((k) => k + 1);
      await refresh();
    }
  }

  async function change(id: string, next: 'private' | 'shared' | null) {
    const buyer = data.data?.buyer;
    const result = await action.run(async () => {
      if (next === null) return call('updateProviderFile', id, null);
      if (next === 'shared' && !buyer) throw new EcoClientError(t('The buyer is unavailable for file sharing.', 'المشتري غير متاح لمشاركة الملفات.'));
      return call('updateProviderFile', id, {
        visibility: next,
        sharedOrganizationIds: next === 'shared' && buyer ? [buyer] : []
      });
    }, next === null ? t('Attachment deleted.', 'تم حذف المرفق.') : t('Attachment updated.', 'تم تحديث المرفق.'));
    if (result.ok) {
      setDeleteId(null);
      await refresh();
    }
  }

  const d = data.data;
  return (
    <div className={s.stack}>
      <LoadState loading={data.loading && !d} error={data.error} retry={data.reload} />
      <ActionError error={action.error} />
      {d ? (
        <>
          {d.deal.files.length ? (
            <ul className={s.rows}>
              {d.deal.files.map((f) => {
                const meta = d.metadata.find((m) => m.id === f.id);
                return (
                  <li className={s.row} key={f.id}>
                    <div className={s.rowHead}>
                      <a href={fileUrl(f.id)} target="_blank" rel="noreferrer" dir="auto">{f.fileName}</a>
                      <div className={s.actions}>
                        {meta ? <Status value={meta.visibility} /> : null}
                        {d.manager && d.deal.proposal.status === 'draft' ? (
                          <>
                            {meta?.visibility === 'shared' ? (
                              <button type="button" className={s.button} disabled={action.busy} onClick={() => void change(f.id, 'private')}>{t('Mark as private', 'تحديد كخاص')}</button>
                            ) : d.buyer ? (
                              <button type="button" className={s.button} disabled={action.busy} onClick={() => void change(f.id, 'shared')}>{t('Mark as shared', 'تحديد كمشارك')}</button>
                            ) : null}
                            <button type="button" className={`${s.button} ${s.danger}`} disabled={action.busy} onClick={() => setDeleteId(f.id)}>{t('Delete', 'حذف')}</button>
                          </>
                        ) : d.manager && d.buyer && meta?.visibility === 'private' ? (
                          <button type="button" className={s.button} disabled={action.busy} onClick={() => void change(f.id, 'shared')}>{t('Share with this buyer', 'مشاركة مع هذا المشتري')}</button>
                        ) : null}
                      </div>
                    </div>
                    {deleteId === f.id ? (
                      <div className={s.notice}>
                        <p>{t('Delete this attachment permanently?', 'هل تريد حذف هذا المرفق نهائيًا؟')}</p>
                        <div className={s.actions} style={{ marginTop: 8 }}>
                          <button type="button" className={`${s.button} ${s.danger}`} disabled={action.busy} onClick={() => void change(f.id, null)}>{t('Confirm deletion', 'تأكيد الحذف')}</button>
                          <button type="button" className={s.button} onClick={() => setDeleteId(null)}>{t('Cancel', 'إلغاء')}</button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : <Empty>{t('No proposal attachments.', 'لا توجد مرفقات للعرض.')}</Empty>}
          {d.deal.viewer === 'provider' && d.manager ? (
            <form className={s.form} onSubmit={(e) => { e.preventDefault(); void send(); }}>
              <p className={s.notice}>
                {t(
                  'Private files are available only to your organization and Blinkera Operations. The buyer can access files you mark as shared once the proposal is shortlisted or accepted.',
                  'الملفات الخاصة متاحة لمؤسستك ولفريق عمليات Blinkera فقط. ويمكن للمشتري الوصول إلى الملفات التي تحددها كمشاركة بعد إدراج العرض في القائمة المختصرة أو قبوله.'
                )}
              </p>
              <div className={s.grid}>
                <div className={s.field}>
                  <label htmlFor={inputId}>{t('File', 'الملف')}</label>
                  <input key={inputKey} id={inputId} type="file" required disabled={action.busy}
                    accept=".png,.jpg,.jpeg,.webp,.pdf,.mp4,.webm,.txt"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                  <span className={s.hint}>{t('PNG, JPEG, WebP, PDF, MP4, WebM, or text. Maximum 4 MB.', 'PNG أو JPEG أو WebP أو PDF أو MP4 أو WebM أو ملف نصي. الحد الأقصى 4 ميجابايت.')}</span>
                </div>
                <SelectField label={t('Attachment type', 'نوع المرفق')} value={purpose} onChange={setPurpose} disabled={action.busy}>
                  <option value="document">{t('Document', 'مستند')}</option>
                  <option value="datasheet">{t('Datasheet', 'ورقة بيانات')}</option>
                  <option value="catalog">{t('Catalog', 'كتالوج')}</option>
                  <option value="certificate">{t('Certificate', 'شهادة')}</option>
                  <option value="image">{t('Image', 'صورة')}</option>
                  <option value="video">{t('Video', 'فيديو')}</option>
                </SelectField>
                <SelectField label={t('Attachment visibility', 'إمكانية الوصول إلى المرفق')} value={visibility}
                  onChange={(v) => setVisibility(v === 'shared' ? 'shared' : 'private')} disabled={action.busy}>
                  <option value="private">{t('Private', 'خاص')}</option>
                  {d.buyer ? <option value="shared">{t('Shared with this buyer', 'مشارك مع هذا المشتري')}</option> : null}
                </SelectField>
              </div>
              <Check checked={acknowledged} onChange={setAcknowledged} disabled={action.busy}>
                {t('I confirm that this file may be provided with the proposal.', 'أؤكد السماح بتقديم هذا الملف مع العرض.')}
              </Check>
              <div><button type="submit" className={s.button} disabled={!file || !acknowledged || action.busy}>
                {action.busy ? t('Uploading…', 'جارٍ الرفع…') : t('Upload attachment', 'رفع المرفق')}
              </button></div>
            </form>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function AuditDetails({ value }: { value: unknown }) {
  return <Details value={value} />;
}
