'use client';

import { useTranslations } from 'next-intl';
import { localizeNotification } from '@/lib/i18n/notification-arabic';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  asList, asText, capacityFieldsFor, categoryArabic, EcoValidationError, entityDef,
  freshness, hasValue, isEcoEntityKey, providerTypeArabic, safeHttpUrl, validateEcoFields,
  type EcoData, type EcoEntityKey, type EcoField, type EcoValue
} from '@blinkera/domain/provider-ecosystem';
import {
  EcoClientError, Empty, LoadState, Section, Status, formatDate,
  statusLabel, styles as s, useEco, useEcoAction, useEcoData,
  type EcoLocale, type EcoResult
} from './common';

type Workspace = EcoResult<'getProviderEcoWorkspace'>;
type Pair = [string, string];

const extraLabels: Record<string, Pair> = {
  issued: ['Awaiting payment', 'بانتظار الدفع'],
  invited: ['Invited', 'تمت الدعوة'],
  customer: ['Buyer', 'مشتري'],
  platform: ['Platform', 'المنصة'],
  individual: ['Individual professional', 'محترف فردي'],
  organization: ['Organization', 'مؤسسة'],
  support: ['Support', 'الدعم'],
  catalog: ['Catalog', 'كتالوج'],
  datasheet: ['Datasheet', 'نشرة بيانات'],
  document: ['Document', 'مستند'],
  certificate: ['Certificate', 'شهادة'],
  logo: ['Logo', 'شعار'],
  cover: ['Cover image', 'صورة الغلاف'],
  image: ['Image', 'صورة'],
  before: ['Before image', 'صورة قبل'],
  after: ['After image', 'صورة بعد'],
  video: ['Video', 'فيديو']
};

function label(value: string | null | undefined, locale: EcoLocale) {
  if (value && extraLabels[value]) return extraLabels[value]![locale === 'ar' ? 1 : 0];
  return statusLabel(value, locale);
}

function Field({ label: title, hint, children }: {
  label: ReactNode;
  hint?: ReactNode;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={s.field}>
      <label htmlFor={id}>{title}</label>
      {children(id)}
      {hint ? <span className={s.hint}>{hint}</span> : null}
    </div>
  );
}

function Feedback({ error, success }: { error?: string | null; success?: string | null }) {
  return (
    <>
      {error ? <div className={s.error} role="alert">{error}</div> : null}
      {success ? <div className={s.success} role="status">{success}</div> : null}
    </>
  );
}

function localPath(path: string | null | undefined): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null;
  return path.replace(/^\/(en|ar)(?=\/|\?|$)/, '') || '/';
}

function entityName(entity: string, locale: EcoLocale) {
  if (entity === 'proposal') return locale === 'ar' ? 'مسودة عرض' : 'Proposal draft';
  if (isEcoEntityKey(entity)) return entityDef(entity)[locale];
  return label(entity, locale);
}

function isList(field?: EcoField) {
  return !!field && ['list', 'urls', 'categories', 'offerings'].includes(field.type);
}

function displayValue(value: unknown, field: EcoField | undefined, locale: EcoLocale): string {
  if (value === null || value === undefined || value === '') return locale === 'ar' ? 'غير محدد' : 'Not specified';
  if (typeof value === 'boolean') return value ? (locale === 'ar' ? 'نعم' : 'لا') : (locale === 'ar' ? 'لا' : 'نعم');
  if (Array.isArray(value)) {
    if (!value.length) return locale === 'ar' ? 'غير محدد' : 'Not specified';
    return value.map((v) => displayValue(v, field, locale)).join(locale === 'ar' ? '، ' : ', ');
  }
  const text = String(value);
  const option = field?.options?.find((o) => o.value === text);
  if (option) return option[locale];
  if (locale === 'ar') {
    if (field && ['category', 'categories'].includes(field.type)) return categoryArabic[text] ?? text;
    if (field?.key === 'providerTypeSlug' || field?.key === 'secondaryTypes') return providerTypeArabic[text] ?? text;
  }
  return text;
}

function workspaceSection(section: string) {
  switch (section) {
    case 'offerings': return 'catalog';
    case 'capabilities':
    case 'capacity':
    case 'availability': return 'capabilities';
    case 'experience': return 'experience';
    case 'portfolio': return 'portfolio';
    case 'documents': return 'verification';
    case 'commercial': return 'commercial';
    default: return 'profile';
  }
}

export function AccountSections({ section }: { section: string }) {
  const { organizationId, t } = useEco();
  let content: ReactNode;
  switch (section) {
    case 'overview': content = <Dashboard />; break;
    case 'assistant': content = <Assistant />; break;
    case 'reputation': content = <Reputation />; break;
    case 'billing': content = <Billing />; break;
    case 'settings': content = <Settings />; break;
    default: content = <Empty>{t('This section does not exist.', 'هذا القسم غير موجود.')}</Empty>;
  }
  return <div className={s.stack} key={`${organizationId ?? ''}:${section}`}>{content}</div>;
}

/* -------------------------------- Dashboard ------------------------------- */

function Dashboard() {
  const { call, t, locale, href } = useEco();
  const notificationText = useTranslations('Notifications');
  const dashboard = useEcoData(() => call('getEcoDashboard'), [call]);
  const workspace = useEcoData(() => call('getProviderEcoWorkspace'), [call]);
  const d = dashboard.data;

  if (!d) return <LoadState loading={dashboard.loading} error={dashboard.error} retry={dashboard.reload} />;

  const o = d.overview;
  const p = d.performance;
  const overview: Array<{ title: string; value: number; path: string }> = [
    { title: t('Active opportunities', 'الفرص النشطة'), value: o.activeOpportunities, path: '/provider/workspace/opportunities' },
    { title: t('New relevant opportunities', 'فرص جديدة ذات صلة'), value: o.newOpportunities, path: '/provider/workspace/opportunities' },
    { title: t('Submitted proposals', 'العروض المقدمة'), value: o.submittedProposals, path: '/provider/workspace/deals' },
    { title: t('Pending proposals', 'العروض قيد الانتظار'), value: o.pendingProposals, path: '/provider/workspace/deals' },
    { title: t('Shortlisted', 'ضمن القائمة المختصرة'), value: o.shortlisted, path: '/provider/workspace/deals' },
    { title: t('Open negotiations', 'المفاوضات المفتوحة'), value: o.negotiations, path: '/provider/workspace/deals' },
    { title: t('Active agreements', 'الاتفاقيات النشطة'), value: o.activeAgreements, path: '/provider/workspace/deals' },
    { title: t('Completed engagements', 'المشروعات المكتملة'), value: o.completedEngagements, path: '/provider/workspace/deals' },
    { title: t('Unread messages', 'الرسائل غير المقروءة'), value: o.unreadMessages, path: '/messages' },
    { title: t('Unread notifications', 'الإشعارات غير المقروءة'), value: o.unreadNotifications, path: '/notifications' }
  ];
  const percent = (v: number | null) => v === null ? null : `${v}%`;
  const performance: Array<{ title: string; value: string | null; note: string }> = [
    {
      title: t('Profile views', 'مشاهدات الملف'),
      value: String(p.profileViews),
      note: p.profileViews === 0 ? t('No profile views have been recorded yet.', 'لم تُسجّل أي مشاهدات للملف بعد.') : t('Recorded views of your public profile.', 'المشاهدات المسجلة لملفك العام.')
    },
    {
      title: t('Qualified opportunity views', 'مشاهدات الفرص المؤهلة'),
      value: String(p.qualifiedOpportunityViews),
      note: p.qualifiedOpportunityViews === 0 ? t('No qualified opportunity views have been recorded yet.', 'لم تُسجّل مشاهدات لفرص مؤهلة بعد.') : t('Opportunities you viewed for which you were eligible.', 'الفرص التي شاهدتها وكنت مؤهلًا لها.')
    },
    {
      title: t('Proposal submission rate', 'معدل تقديم العروض'),
      value: percent(p.proposalSubmissionRate),
      note: p.proposalSubmissionRate === null ? t('Available after you view qualified opportunities.', 'يظهر بعد مشاهدة فرص مؤهلة.') : t('Submitted proposals relative to qualified opportunity views.', 'العروض المقدمة مقارنة بمشاهدات الفرص المؤهلة.')
    },
    {
      title: t('Buyer response rate', 'معدل استجابة المشترين'),
      value: percent(p.buyerResponseRate),
      note: p.buyerResponseRate === null ? t('Available after you submit a proposal.', 'يظهر بعد تقديم عرض.') : t('Submitted proposals that received a buyer response.', 'العروض المقدمة التي تلقت ردًا من المشتري.')
    },
    {
      title: t('Proposal acceptance rate', 'معدل قبول العروض'),
      value: percent(p.proposalAcceptanceRate),
      note: p.proposalAcceptanceRate === null ? t('Available after you submit a proposal.', 'يظهر بعد تقديم عرض.') : t('Accepted proposals out of submitted proposals.', 'العروض المقبولة من إجمالي العروض المقدمة.')
    },
    {
      title: t('Average response time', 'متوسط وقت الاستجابة'),
      value: p.averageResponseHours === null ? null : t(`${p.averageResponseHours} hours`, `${p.averageResponseHours} ساعة`),
      note: p.averageResponseHours === null ? t('Available after you reply to questions about opportunities.', 'يظهر بعد ردك على أسئلة الفرص.') : t('Average time to reply to opportunity questions.', 'متوسط الوقت اللازم للرد على أسئلة الفرص.')
    },
    {
      title: t('Completion rate', 'معدل الإنجاز'),
      value: percent(p.completionRate),
      note: p.completionRate === null ? t('Available after an agreement is recorded.', 'يظهر بعد تسجيل اتفاقية.') : t('Completed engagements out of recorded agreements.', 'المشروعات المكتملة من الاتفاقيات المسجلة.')
    },
    {
      title: t('On-time delivery', 'التسليم في الموعد'),
      value: percent(p.onTimeRate),
      note: p.onTimeRate === null ? t('Available after a completed engagement records delivery timing.', 'يظهر بعد تسجيل توقيت التسليم لمشروع مكتمل.') : t('Completed engagements delivered on time.', 'المشروعات المكتملة التي سُلّمت في الموعد.')
    },
    {
      title: t('Customer ratings', 'تقييمات العملاء'),
      value: p.rating === null ? null : `${p.rating} / 5`,
      note: p.rating === null ? t('No published reviews from completed engagements yet.', 'لا توجد تقييمات منشورة من مشروعات مكتملة بعد.') : t(`${p.reviewCount} published reviews`, `${p.reviewCount} تقييمات منشورة`)
    },
    {
      title: t('Repeat business', 'العملاء المتكررون'),
      value: p.repeatBuyers === null ? null : String(p.repeatBuyers),
      note: p.repeatBuyers === null ? t('Available after your first completed engagement.', 'يظهر بعد إكمال أول مشروع.') : t('Buyers with more than one completed engagement.', 'المشترون الذين أكملوا أكثر من مشروع معك.')
    }
  ];
  const state = workspace.data?.bundle.state;

  return (
    <>
      <LoadState error={dashboard.error} retry={dashboard.reload} />
      <div className={s.split}>
        <Section
          title={<bdi>{d.name}</bdi>}
          actions={<button type="button" className={s.button} disabled={dashboard.loading} onClick={() => { void dashboard.reload(); void workspace.reload(); }}>{t('Refresh', 'تحديث')}</button>}
        >
          <dl className={s.details}>
            <div><dt>{t('Verification status', 'حالة التوثيق')}</dt><dd><Status value={d.verificationStatus} /> {state?.verificationReason ? <p className={s.muted}>{state.verificationReason}</p> : null}<div><a href={href('/provider/workspace/verification')}>{t('Open verification', 'فتح مركز التحقق')}</a></div></dd></div>
            <div><dt>{t('Account status', 'حالة الحساب')}</dt><dd><Status value={d.accountStatus} />{state?.accountReason ? <p className={s.muted}>{state.accountReason}</p> : null}</dd></div>
            <div><dt>{t('Profile listing', 'نشر الملف')}</dt><dd><Status value={d.listingStatus} /></dd></div>
            <div><dt>{t('Guided setup', 'الإعداد الموجّه')}</dt><dd>{d.onboardingCompleted ? t('Completed', 'مكتمل') : <a href={href('/provider/workspace/onboarding')}>{t('Continue setup', 'متابعة الإعداد')}</a>}</dd></div>
          </dl>
          <div style={{ marginTop: 18 }}>
            <div className={s.rowHead}>
              <h3>{t('Profile completion and quality', 'اكتمال الملف وجودته')}</h3>
              <strong>{d.quality.score}%</strong>
            </div>
            <div className={s.progress} role="progressbar" aria-label={t('Profile completion and quality', 'اكتمال الملف وجودته')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={d.quality.score}>
              <span style={{ display: 'block', width: `${Math.max(0, Math.min(100, d.quality.score))}%` }} />
            </div>
            <p className={s.hint}>{t('Calculated from the information saved in your profile.', 'تُحسب بناءً على المعلومات المحفوظة في ملفك.')}</p>
            <details style={{ marginTop: 10 }}>
              <summary>{t('View profile details and recommendations', 'عرض تفاصيل الملف والتوصيات')}</summary>
              <div className={s.tableWrap}>
                <table>
                  <thead><tr><th>{t('Section', 'القسم')}</th><th>{t('Score', 'النتيجة')}</th></tr></thead>
                  <tbody>{d.quality.dimensions.map((dimension) => (
                    <tr key={dimension.key}><td>{dimension[locale]}</td><td>{dimension.score}%</td></tr>
                  ))}</tbody>
                </table>
              </div>
              {d.quality.recommendations.length ? (
                <ul className={s.detailList} style={{ marginTop: 12 }}>
                  {d.quality.recommendations.map((r) => (
                    <li key={r.key}><a href={href(`/provider/workspace/${workspaceSection(r.section)}`)}>{r[locale]}</a></li>
                  ))}
                </ul>
              ) : null}
            </details>
          </div>
        </Section>
        <Availability key={d.availability.updatedAt ?? 'none'} dashboard={d} workspace={workspace.data} onSaved={() => { void dashboard.reload(); void workspace.reload(); }} />
      </div>

      <Section title={t('Business activity', 'نشاط العمل')}>
        <div className={s.metrics}>
          {overview.map((item) => (
            <a key={item.title} className={s.metric} href={href(item.path)} style={{ color: 'inherit' }}>
              <span className={s.muted}>{item.title}</span>
              <span className={s.metricValue}>{item.value}</span>
            </a>
          ))}
        </div>
      </Section>

      <LoadState loading={!workspace.data && workspace.loading} error={workspace.error} retry={workspace.reload} />
      {workspace.data && workspace.data.clarifications.length > 0 ? (
        <Section title={t('Clarification requests from Operations', 'طلبات التوضيح من فريق العمليات')}>
          <ul className={s.rows}>
            {workspace.data.clarifications.map((c) => (
              <Clarification key={c.id} item={c} manager={workspace.data!.manager && workspace.data!.bundle.state.accountStatus !== 'suspended'} onSaved={() => void workspace.reload()} />
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title={t('Relevant opportunities', 'الفرص ذات الصلة')} actions={<a className={s.button} href={href('/provider/workspace/opportunities')}>{t('View all', 'عرض الكل')}</a>}>
        {d.recommended.length ? (
          <div className={s.tableWrap}>
            <table>
              <thead><tr>
                <th>{t('Opportunity', 'الفرصة')}</th>
                <th>{t('Eligibility', 'الأهلية')}</th>
                <th>{t('Match score', 'درجة المطابقة')}</th>
                <th>{t('Matching explanation', 'تفسير المطابقة')}</th>
              </tr></thead>
              <tbody>
                {d.recommended.map((item) => (
                  <tr key={item.id}>
                    <td><a href={href(`/provider/workspace/opportunities?id=${encodeURIComponent(item.id)}`)} dir="auto">{item.title}</a></td>
                    <td><Status value={item.eligibility} /></td>
                    <td>{item.score}</td>
                    <td>{item.explanation[locale]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>{t('No relevant opportunities are currently available. Complete and publish your profile to be considered for matching.', 'لا توجد فرص ذات صلة حاليًا. أكمل ملفك وانشره لتتم مراعاتك في المطابقة.')}</Empty>}
      </Section>

      <Section title={t('Performance', 'الأداء')}>
        <div className={s.tableWrap}>
          <table>
            <thead><tr><th>{t('Metric', 'المؤشر')}</th><th>{t('Result', 'النتيجة')}</th><th>{t('Basis', 'أساس الحساب')}</th></tr></thead>
            <tbody>
              {performance.map((item) => (
                <tr key={item.title}>
                  <td>{item.title}</td>
                  <td style={{ fontWeight: item.value === null ? 400 : 600, whiteSpace: 'nowrap' }}>{item.value ?? <span className={s.muted}>{t('No data yet', 'لا توجد بيانات بعد')}</span>}</td>
                  <td className={s.muted}>{item.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={t('Notifications', 'الإشعارات')} actions={<a className={s.button} href={href('/notifications')}>{t('View all', 'عرض الكل')}</a>}>
        {d.notifications.length ? (
          <ul className={s.rows}>
            {d.notifications.map((n) => {
              const path = localPath(n.href);
              const copy = localizeNotification(notificationText, locale, n);
              return (
                <li key={n.id} className={s.row}>
                  <div className={s.rowHead}>
                    <strong dir="auto" style={{ fontWeight: n.read ? 500 : 700 }}>{path ? <a href={href(path)}>{copy.title}</a> : copy.title}</strong>
                    <span className={s.meta}>{!n.read ? <span className={s.status}>{t('Unread', 'غير مقروء')}</span> : null}{formatDate(n.createdAt, locale)}</span>
                  </div>
                  <p className={s.prewrap} dir="auto">{copy.body}</p>
                </li>
              );
            })}
          </ul>
        ) : <Empty>{t('You have no notifications.', 'ليست لديك إشعارات.')}</Empty>}
      </Section>
    </>
  );
}

function Availability({ dashboard, workspace, onSaved }: {
  dashboard: EcoResult<'getEcoDashboard'>;
  workspace: Workspace | null;
  onSaved: () => void;
}) {
  const { call, t, locale, href } = useEco();
  const action = useEcoAction();
  const [status, setStatus] = useState(dashboard.availability.status);
  const [success, setSuccess] = useState('');
  const options = entityDef('availability').fields.find((f) => f.key === 'status')?.options ?? [];
  const allowed = !!workspace?.manager && dashboard.accountStatus !== 'suspended';

  async function save() {
    if (!status) return;
    setSuccess('');
    const result = await action.run(() => call('saveProviderRecord', 'availability', {
      data: { status },
      expectedUpdatedAt: dashboard.availability.updatedAt
    }), t('Availability updated.', 'تم تحديث حالة التوفر.'));
    if (result.ok) {
      setSuccess(t('Availability updated.', 'تم تحديث حالة التوفر.'));
      onSaved();
    }
  }

  return (
    <Section title={t('Availability', 'التوفر')}>
      <form className={s.form} onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div className={s.meta}>
          <Status value={dashboard.availability.status || null} />
          {dashboard.availability.updatedAt ? (
            <>
              <span>{t('Updated', 'آخر تحديث')} {formatDate(dashboard.availability.updatedAt, locale)}</span>
              <Status value={freshness(dashboard.availability.updatedAt)} />
            </>
          ) : <span>{t('Availability has not been recorded.', 'لم يتم تسجيل حالة التوفر.')}</span>}
        </div>
        <Field label={t('Current availability', 'التوفر الحالي')}>
          {(id) => (
            <select id={id} value={status} required disabled={!allowed || action.busy} onChange={(e) => setStatus(e.target.value)}>
              <option value="" disabled>{t('Select availability', 'اختر حالة التوفر')}</option>
              {options.map((option) => <option key={option.value} value={option.value}>{option[locale]}</option>)}
            </select>
          )}
        </Field>
        <Feedback error={action.error} success={success} />
        {workspace && !allowed ? <p className={s.hint}>{t('Only an owner or administrator of an active account can update availability.', 'يمكن لمالك الحساب أو مسؤوله فقط تحديث حالة التوفر إذا لم يكن الحساب موقوفًا.')}</p> : null}
        <div className={s.actions}>
          <button type="submit" className={`${s.button} ${s.primary}`} disabled={!allowed || action.busy || !status}>{action.busy ? t('Saving…', 'جارٍ الحفظ…') : t('Update availability', 'تحديث التوفر')}</button>
          <a href={href('/provider/workspace/capabilities')}>{t('More details', 'مزيد من التفاصيل')}</a>
        </div>
      </form>
    </Section>
  );
}

function Clarification({ item, manager, onSaved }: {
  item: Workspace['clarifications'][number];
  manager: boolean;
  onSaved: () => void;
}) {
  const { call, t, locale } = useEco();
  const [response, setResponse] = useState('');
  const action = useEcoAction();
  return (
    <li className={s.row}>
      <div className={s.rowHead}>
        <p className={s.prewrap} dir="auto">{item.question}</p>
        <span className={s.meta}><Status value={item.status} />{formatDate(item.createdAt, locale)}</span>
      </div>
      {item.response ? <div className={s.quote} dir="auto">{item.response}</div> : null}
      {item.status === 'open' && manager ? (
        <form className={s.form} style={{ marginTop: 10 }} onSubmit={async (e) => {
          e.preventDefault();
          const result = await action.run(() => call('respondEcoClarification', item.id, response.trim()), t('Response sent.', 'تم إرسال الرد.'));
          if (result.ok) onSaved();
        }}>
          <Field label={t('Your response', 'ردك')}>
            {(id) => <textarea id={id} dir="auto" required minLength={2} maxLength={2000} value={response} onChange={(e) => setResponse(e.target.value)} />}
          </Field>
          <Feedback error={action.error} />
          <div><button className={`${s.button} ${s.primary}`} disabled={action.busy || response.trim().length < 2}>{t('Send response', 'إرسال الرد')}</button></div>
        </form>
      ) : null}
    </li>
  );
}

/* -------------------------------- Assistant ------------------------------- */

type Task = { key: string; en: string; ar: string; opportunity?: boolean; file?: boolean };
const tasks: Task[] = [
  { key: 'complete_profile', en: 'Complete my profile', ar: 'إكمال ملفي' },
  { key: 'missing_information', en: 'Identify missing information', ar: 'تحديد المعلومات الناقصة' },
  { key: 'improve_description', en: 'Improve my business description', ar: 'تحسين وصف النشاط' },
  { key: 'translate_profile', en: 'Translate my profile', ar: 'ترجمة ملفي' },
  { key: 'structure_catalog', en: 'Structure products and services', ar: 'تنظيم المنتجات والخدمات' },
  { key: 'extract_document', en: 'Extract information from a document', ar: 'استخراج المعلومات من مستند', file: true },
  { key: 'suggest_capabilities', en: 'Suggest capabilities', ar: 'اقتراح القدرات' },
  { key: 'organize_work_history', en: 'Organize work history', ar: 'تنظيم سجل الأعمال' },
  { key: 'prepare_case_study', en: 'Prepare a case study', ar: 'إعداد دراسة حالة' },
  { key: 'understand_opportunity', en: 'Understand an opportunity', ar: 'فهم فرصة', opportunity: true },
  { key: 'missing_requirements', en: 'Find missing opportunity requirements', ar: 'تحديد متطلبات الفرصة الناقصة', opportunity: true },
  { key: 'prepare_proposal', en: 'Prepare a proposal draft', ar: 'إعداد مسودة عرض', opportunity: true },
  { key: 'compare_capabilities', en: 'Compare capabilities with an opportunity', ar: 'مقارنة القدرات مع فرصة', opportunity: true },
  { key: 'suggest_questions', en: 'Suggest clarification questions', ar: 'اقتراح أسئلة توضيحية', opportunity: true },
  { key: 'explain_fit', en: 'Explain fit for an opportunity', ar: 'توضيح مدى الملاءمة لفرصة', opportunity: true },
  { key: 'improve_from_matching', en: 'Improve profile based on matching', ar: 'تحسين الملف بناءً على نتائج المطابقة' }
];

type AiRow = {
  id: string;
  task: string;
  promptVersion: string;
  model: string;
  output: unknown;
  status: string;
  createdAt: string | Date;
};

type SuggestionField = {
  field: string;
  value: string | string[] | boolean;
  sourceId: string;
  quote: string;
  confidence: number;
};
type Suggestion = { entity: string; recordId: string | null; fields: SuggestionField[] };
type AiOutput = {
  answer: string;
  suggestions: Suggestion[];
  questions: string[];
  rejected: string[];
  opportunityId: string | null;
  sources: Array<{ id: string; label: string }>;
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function parseOutput(value: unknown): AiOutput {
  const o = record(value);
  const suggestions: Suggestion[] = [];
  if (Array.isArray(o.suggestions)) {
    for (const raw of o.suggestions) {
      const item = record(raw);
      const fields: SuggestionField[] = [];
      if (Array.isArray(item.fields)) {
        for (const rawField of item.fields) {
          const f = record(rawField);
          const v = f.value;
          if (typeof f.field !== 'string') continue;
          if (typeof v !== 'string' && typeof v !== 'boolean' && !Array.isArray(v)) continue;
          fields.push({
            field: f.field,
            value: Array.isArray(v) ? strings(v) : v as string | boolean,
            sourceId: typeof f.sourceId === 'string' ? f.sourceId : '',
            quote: typeof f.quote === 'string' ? f.quote : '',
            confidence: typeof f.confidence === 'number' ? f.confidence : 0
          });
        }
      }
      suggestions.push({
        entity: typeof item.entity === 'string' ? item.entity : '',
        recordId: typeof item.recordId === 'string' ? item.recordId : null,
        fields
      });
    }
  }
  return {
    answer: typeof o.answer === 'string' ? o.answer : '',
    suggestions,
    questions: strings(o.questions),
    rejected: strings(o.rejected),
    opportunityId: typeof o.opportunityId === 'string' ? o.opportunityId : null,
    sources: Array.isArray(o.sources) ? o.sources.map((source) => {
      const r = record(source);
      return { id: String(r.id ?? ''), label: String(r.label ?? '') };
    }) : []
  };
}

const proposalFields: EcoField[] = [
  { key: 'title', en: 'Proposal title', ar: 'عنوان العرض', type: 'text', max: 160 },
  { key: 'summary', en: 'Proposal summary', ar: 'ملخص العرض', type: 'long', max: 1200 },
  { key: 'understanding', en: 'Understanding of requirements', ar: 'فهم المتطلبات', type: 'long', max: 3000 },
  { key: 'solution', en: 'Proposed solution', ar: 'الحل المقترح', type: 'long', max: 3000 },
  { key: 'technicalSpecifications', en: 'Technical specifications', ar: 'المواصفات التقنية', type: 'long', max: 3000 }
];

function taskName(key: string, locale: EcoLocale) {
  const task = tasks.find((item) => item.key === key);
  return task ? task[locale] : label(key, locale);
}

function Assistant() {
  const { call, t } = useEco();
  const workspace = useEcoData(() => call('getProviderEcoWorkspace'), [call]);
  if (!workspace.data) return <LoadState loading={workspace.loading} error={workspace.error} retry={workspace.reload} />;
  if (!workspace.data.manager) {
    return <Section title={t('Provider assistant', 'مساعد المورد')}><Empty>{t('Only owners and administrators can use the provider assistant.', 'يمكن للمالكين والمسؤولين فقط استخدام مساعد المورد.')}</Empty></Section>;
  }
  if (workspace.data.bundle.state.accountStatus === 'suspended') {
    return <Section title={t('Provider assistant', 'مساعد المورد')}><Empty>{t('The assistant is unavailable while this provider account is suspended.', 'المساعد غير متاح أثناء إيقاف حساب المورد.')}</Empty></Section>;
  }
  return (
    <>
      <LoadState error={workspace.error} retry={workspace.reload} />
      <AssistantWorkspace workspace={workspace.data} reloadWorkspace={workspace.reload} />
    </>
  );
}

function AssistantWorkspace({ workspace, reloadWorkspace }: { workspace: Workspace; reloadWorkspace: () => Promise<void> }) {
  const { call, post, upload, t, locale } = useEco();
  const history = useEcoData(() => call('listEcoAiSuggestions'), [call]);
  const opportunities = useEcoData(() => call('listEcoOpportunities'), [call]);
  const [task, setTask] = useState('complete_profile');
  const [opportunityId, setOpportunityId] = useState('');
  const [fileId, setFileId] = useState('');
  const [instruction, setInstruction] = useState('');
  const [purpose, setPurpose] = useState<'catalog' | 'datasheet'>('catalog');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [latest, setLatest] = useState<AiRow | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const run = useEcoAction();
  const uploading = useEcoAction();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('opportunity') ?? params.get('id');
    const requested = params.get('task');
    // Read optional deep-link parameters once after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (id) setOpportunityId(id);
    if (requested && tasks.some((item) => item.key === requested)) setTask(requested);
  }, []);

  const definition = tasks.find((item) => item.key === task)!;
  const bundle = workspace.bundle;
  const files = bundle.files.filter((f) => !f.mimeType.startsWith('video/'));
  const rows = (history.data ?? []) as unknown as AiRow[];
  const current = currentId ? rows.find((r) => r.id === currentId) ?? (latest?.id === currentId ? latest : null) : null;

  async function submit() {
    const result = await run.run(async () => {
      if (definition.opportunity && !opportunityId) throw new EcoClientError(t('Choose an opportunity for this task.', 'اختر فرصة لهذه المهمة.'));
      if (definition.file && !fileId) throw new EcoClientError(t('Choose a document to extract information from.', 'اختر مستندًا لاستخراج المعلومات منه.'));
      return post<AiRow>('/api/provider-ecosystem/assistant', {
        task,
        locale,
        instruction: instruction.trim(),
        ...(opportunityId ? { opportunityId } : {}),
        ...(fileId ? { fileId } : {})
      });
    });
    if (result.ok) {
      setLatest(result.data);
      setCurrentId(result.data.id);
      await history.reload();
    }
  }

  async function uploadFile() {
    if (!selectedFile) return;
    setUploadSuccess('');
    const identity = bundle.records.identity[0];
    const result = await uploading.run(async () => {
      if (!identity) throw new EcoClientError(t('Save your business identity before uploading a file.', 'احفظ هوية نشاطك قبل رفع ملف.'));
      return upload(selectedFile, {
        entityType: 'identity',
        entityId: identity.id,
        purpose,
        visibility: 'private',
        sharedOrganizationIds: []
      });
    }, t('File uploaded privately.', 'تم رفع الملف بشكل خاص.'));
    if (result.ok) {
      setFileId(result.data.id);
      setTask('extract_document');
      setSelectedFile(null);
      if (fileInput.current) fileInput.current.value = '';
      setUploadSuccess(t('File uploaded privately and selected for extraction.', 'تم رفع الملف بشكل خاص وتحديده لاستخراج المعلومات.'));
      await reloadWorkspace();
    }
  }

  return (
    <>
      <Section
        title={t('Provider assistant', 'مساعد المورد')}
        description={t('The AI assistant uses your saved profile and the sources you select. Review every suggestion; nothing is applied to your profile until you confirm it.', 'يستخدم المساعد الذكي ملفك المحفوظ والمصادر التي تختارها. راجع كل اقتراح؛ لن يُطبّق أي تغيير على ملفك حتى تؤكده.')}
      >
        <form className={s.form} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div className={s.grid3}>
            <Field label={t('Task', 'المهمة')}>
              {(id) => (
                <select id={id} value={task} onChange={(e) => setTask(e.target.value)} disabled={run.busy}>
                  {tasks.map((item) => <option key={item.key} value={item.key}>{item[locale]}</option>)}
                </select>
              )}
            </Field>
            <Field label={definition.opportunity ? t('Opportunity (required)', 'الفرصة (مطلوبة)') : t('Opportunity (optional)', 'الفرصة (اختيارية)')}>
              {(id) => (
                <select id={id} value={opportunityId} required={definition.opportunity} disabled={run.busy} onChange={(e) => setOpportunityId(e.target.value)}>
                  <option value="">{opportunities.loading ? t('Loading opportunities…', 'جارٍ تحميل الفرص…') : t('No opportunity selected', 'لم يتم اختيار فرصة')}</option>
                  {(opportunities.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
                </select>
              )}
            </Field>
            <Field label={definition.file ? t('Uploaded file (required)', 'الملف المرفوع (مطلوب)') : t('Uploaded file (optional)', 'الملف المرفوع (اختياري)')}>
              {(id) => (
                <select id={id} value={fileId} required={definition.file} disabled={run.busy} onChange={(e) => setFileId(e.target.value)}>
                  <option value="">{t('No file selected', 'لم يتم اختيار ملف')}</option>
                  {files.map((f) => <option key={f.id} value={f.id}>{f.fileName} — {label(f.purpose, locale)}</option>)}
                </select>
              )}
            </Field>
          </div>
          <LoadState error={opportunities.error} retry={opportunities.reload} />
          <Field label={t('Additional information or instructions (optional)', 'معلومات أو تعليمات إضافية (اختيارية)')}>
            {(id) => <textarea id={id} dir="auto" maxLength={4000} value={instruction} disabled={run.busy} onChange={(e) => setInstruction(e.target.value)} />}
          </Field>
          <Feedback error={run.error} />
          <div className={s.actions}>
            <button type="submit" className={`${s.button} ${s.primary}`} disabled={run.busy || uploading.busy}>
              {run.busy ? t('Analyzing…', 'جارٍ التحليل…') : t('Run assistant', 'تشغيل المساعد')}
            </button>
            {run.busy ? <span className={s.muted} role="status">{t('This may take up to two minutes.', 'قد يستغرق ذلك ما يصل إلى دقيقتين.')}</span> : null}
          </div>
        </form>
      </Section>

      <Section title={t('Upload a catalog or datasheet', 'رفع كتالوج أو نشرة بيانات')} description={t('The file is stored privately with your business identity. Maximum 4 MB; plain-text files up to 1 MB.', 'يُحفظ الملف بشكل خاص مع هوية نشاطك. الحد الأقصى 4 ميجابايت، والملفات النصية حتى 1 ميجابايت.')}>
        <form className={s.form} onSubmit={(e) => { e.preventDefault(); void uploadFile(); }}>
          <div className={s.grid}>
            <Field label={t('File type', 'نوع الملف')}>
              {(id) => (
                <select id={id} value={purpose} onChange={(e) => setPurpose(e.target.value as 'catalog' | 'datasheet')} disabled={uploading.busy}>
                  <option value="catalog">{t('Catalog', 'كتالوج')}</option>
                  <option value="datasheet">{t('Datasheet', 'نشرة بيانات')}</option>
                </select>
              )}
            </Field>
            <Field label={t('File', 'الملف')}>
              {(id) => <input ref={fileInput} id={id} type="file" required accept=".pdf,.txt,.png,.jpg,.jpeg,.webp,application/pdf,text/plain,image/png,image/jpeg,image/webp" disabled={uploading.busy} onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)} />}
            </Field>
          </div>
          <Feedback error={uploading.error} success={uploadSuccess} />
          <div><button type="submit" className={s.button} disabled={!selectedFile || uploading.busy || run.busy}>{uploading.busy ? t('Uploading…', 'جارٍ الرفع…') : t('Upload privately', 'رفع بشكل خاص')}</button></div>
        </form>
      </Section>

      {current ? (
        <AssistantResult
          key={current.id}
          row={current}
          workspace={workspace}
          onChanged={async () => {
            await Promise.all([history.reload(), reloadWorkspace()]);
          }}
          onLocalChange={(updated) => {
            setLatest(updated);
            history.setData((history.data ?? []).map((r) => r.id === updated.id ? { ...r, ...updated } : r) as typeof history.data);
          }}
        />
      ) : null}

      <Section title={t('Recent assistant results', 'نتائج المساعد الأخيرة')}>
        <LoadState loading={!history.data && history.loading} error={history.error} retry={history.reload} />
        {history.data ? (
          rows.length ? (
            <div className={s.tableWrap}>
              <table>
                <thead><tr>
                  <th>{t('Task', 'المهمة')}</th><th>{t('Date', 'التاريخ')}</th>
                  <th>{t('Status', 'الحالة')}</th><th>{t('Actions', 'الإجراءات')}</th>
                </tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>{taskName(r.task, locale)}</td>
                      <td>{formatDate(r.createdAt, locale)}</td>
                      <td><Status value={r.status} /></td>
                      <td><button type="button" className={s.button} disabled={r.id === currentId} onClick={() => { setCurrentId(r.id); setLatest(r); }}>{r.id === currentId ? t('Viewing', 'معروض') : t('View', 'عرض')}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>{t('No assistant results yet. Choose a task to begin.', 'لا توجد نتائج للمساعد بعد. اختر مهمة للبدء.')}</Empty>
        ) : null}
      </Section>
    </>
  );
}

function translateRejected(value: string, locale: EcoLocale) {
  if (locale !== 'ar') return value;
  const translations: Array<[string, string]> = [
    ['referenced record was not found', 'لم يتم العثور على السجل المشار إليه'],
    ['add this capability manually if you provide it', 'أضف هذه القدرة يدويًا إذا كنت تقدمها'],
    ['buyer requirements cannot establish provider facts', 'لا يمكن اعتبار متطلبات المشتري دليلًا على بيانات المورد'],
    ['not applicable to this task', 'لا ينطبق على هذه المهمة'],
    ['source reference could not be verified', 'تعذّر التحقق من المصدر'],
    ['field cannot be changed by the assistant', 'لا يمكن للمساعد تغيير هذا الحقل'],
    ['invalid value', 'قيمة غير صالحة'],
    ['contains a number not found in the source', 'يحتوي على رقم غير موجود في المصدر'],
    ['contains an unsupported credential', 'يحتوي على شهادة أو مؤهل غير مدعوم'],
    ['contained details not supported by the available data', 'احتوت الإجابة على تفاصيل لا تدعمها البيانات المتاحة']
  ];
  const separator = value.indexOf(': ');
  if (separator < 0) return value;
  const target = value.slice(0, separator);
  const reason = value.slice(separator + 2);
  const [entity = '', field] = target.split('.');
  let name = target;
  if (target === 'answer') name = 'الإجابة';
  else if (isEcoEntityKey(entity)) {
    const f = field ? entityDef(entity).fields.find((item) => item.key === field) : undefined;
    name = entityDef(entity).ar + (field ? ` — ${f?.ar ?? field}` : '');
  } else if (entity === 'proposal') {
    name = 'مسودة عرض' + (field ? ` — ${proposalFields.find((f) => f.key === field)?.ar ?? field}` : '');
  }
  return `${name}: ${translations.find(([en]) => en === reason)?.[1] ?? reason}`;
}

function AssistantResult({ row, workspace, onChanged, onLocalChange }: {
  row: AiRow;
  workspace: Workspace;
  onChanged: () => Promise<void>;
  onLocalChange: (row: AiRow) => void;
}) {
  const { call, t, locale } = useEco();
  const output = parseOutput(row.output);
  const action = useEcoAction();
  const [success, setSuccess] = useState('');
  const pending = row.status === 'pending';

  async function dismiss() {
    const result = await action.run(() => call('decideEcoAiSuggestion', { id: row.id, decision: 'dismiss' }), t('Suggestions dismissed.', 'تم تجاهل الاقتراحات.'));
    if (result.ok) {
      onLocalChange({ ...row, status: 'dismissed' });
      setSuccess(t('The remaining suggestions were dismissed. Your profile was not changed.', 'تم تجاهل الاقتراحات المتبقية. لم يتم تغيير ملفك.'));
      await onChanged();
    }
  }

  return (
    <Section
      title={taskName(row.task, locale)}
      description={<span>{row.model ? t(`AI-generated result · ${row.model}`, `نتيجة مولّدة بالذكاء الاصطناعي · ${row.model}`) : ''} · {formatDate(row.createdAt, locale)}</span>}
      actions={<Status value={row.status} />}
    >
      <div className={s.stack}>
        <div>
          <h3>{t('Answer', 'الإجابة')}</h3>
          {output.answer ? <p className={s.prewrap} dir="auto" style={{ marginTop: 6 }}>{output.answer}</p>
            : <p className={s.muted}>{t('No written answer was returned for this request.', 'لم تُرجع إجابة نصية لهذا الطلب.')}</p>}
        </div>
        {output.questions.length ? (
          <div>
            <h3>{t('Questions for you', 'أسئلة لك')}</h3>
            <ul className={s.detailList}>{output.questions.map((q, i) => <li key={i} dir="auto">{q}</li>)}</ul>
          </div>
        ) : null}
        {output.rejected.length ? (
          <details className={s.disclosure} open>
            <summary>{t(`Rejected suggestions (${output.rejected.length})`, `الاقتراحات المرفوضة (${output.rejected.length})`)}</summary>
            <ul className={s.detailList}>{output.rejected.map((r, i) => <li key={i} dir="auto">{translateRejected(r, locale)}</li>)}</ul>
          </details>
        ) : null}
        <Feedback error={action.error} success={success} />
        {output.suggestions.map((suggestion, index) => (
          <SuggestionEditor
            key={`${index}:${JSON.stringify(suggestion)}`}
            row={row}
            output={output}
            suggestion={suggestion}
            index={index}
            workspace={workspace}
            disabled={!pending || action.busy}
            onApplied={async () => {
              const remaining = output.suggestions.filter((_, i) => i !== index);
              onLocalChange({
                ...row,
                status: remaining.length ? 'pending' : 'applied',
                output: { ...record(row.output), suggestions: remaining }
              });
              setSuccess(t('Confirmed information was saved to your profile.', 'تم حفظ المعلومات المؤكدة في ملفك.'));
              await onChanged();
            }}
            onDismiss={async () => {
              const result = await action.run(
                () => call('decideEcoAiSuggestion', { id: row.id, decision: 'dismiss', suggestionIndex: index }),
                t('Suggestion dismissed.', 'تم تجاهل الاقتراح.')
              );
              if (result.ok) {
                const remaining = output.suggestions.filter((_, i) => i !== index);
                onLocalChange({
                  ...row,
                  status: remaining.length ? 'pending' : 'dismissed',
                  output: { ...record(row.output), suggestions: remaining }
                });
                setSuccess(t('Suggestion dismissed. Your profile was not changed.', 'تم تجاهل الاقتراح. لم يتم تغيير ملفك.'));
                await onChanged();
              }
            }}
          />
        ))}
        {!output.suggestions.length ? <p className={s.muted}>{row.status === 'applied' ? t('All suggestions in this result have been applied.', 'تم تطبيق جميع الاقتراحات في هذه النتيجة.') : t('There are no remaining suggestions.', 'لا توجد اقتراحات متبقية.')}</p> : null}
        {pending ? (
          <div className={s.footerActions}>
            <span className={s.hint}>{t('Dismissing closes this result and all of its remaining suggestions.', 'يؤدي التجاهل إلى إغلاق هذه النتيجة وجميع اقتراحاتها المتبقية.')}</span>
            <button type="button" className={s.button} disabled={action.busy} onClick={() => void dismiss()}>
              {output.suggestions.length ? t('Dismiss remaining suggestions', 'تجاهل الاقتراحات المتبقية') : t('Dismiss', 'تجاهل')}
            </button>
          </div>
        ) : null}
      </div>
    </Section>
  );
}

function toDraft(value: EcoValue | undefined): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.join('\n');
  return String(value);
}

function fromDraft(value: string, field: EcoField | undefined, original?: unknown): EcoValue {
  if (isList(field) || (!field && Array.isArray(original))) {
    return value.split('\n').map((v) => v.trim()).filter(Boolean);
  }
  if (field?.type === 'bool' || (!field && typeof original === 'boolean')) {
    return value === '' ? null : value === 'true';
  }
  return value;
}

function ValueEditor({ field, name, value, onChange, disabled, workspace }: {
  field?: EcoField;
  name: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  workspace: Workspace;
}) {
  const { t, locale } = useEco();
  const title = field ? field[locale] : name;
  let options = field?.options?.map((o) => ({ value: o.value, label: o[locale] }));
  if (field?.key === 'providerTypeSlug') {
    options = workspace.types.map((type) => ({ value: type.slug, label: locale === 'ar' ? providerTypeArabic[type.slug] ?? type.label : type.label }));
  }
  if (field?.type === 'category') {
    options = workspace.categories.map((c) => ({ value: c.slug, label: locale === 'ar' ? categoryArabic[c.slug] ?? c.label : c.label }));
  }
  if (field?.type === 'categories') {
    const selected = value.split('\n').map((v) => v.trim()).filter(Boolean);
    return (
      <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <legend className={s.label}>{title}</legend>
        <div className={s.choices}>
          {workspace.categories.map((c) => (
            <label key={c.slug} className={s.check}>
              <input type="checkbox" checked={selected.includes(c.slug)} onChange={(e) => onChange((e.target.checked ? [...selected, c.slug] : selected.filter((v) => v !== c.slug)).join('\n'))} />
              {locale === 'ar' ? categoryArabic[c.slug] ?? c.label : c.label}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <Field label={title} hint={isList(field) ? t('Enter one item per line.', 'أدخل عنصرًا واحدًا في كل سطر.') : undefined}>
      {(id) => {
        if (field?.type === 'bool') {
          return (
            <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
              <option value="">{t('Not specified', 'غير محدد')}</option>
              <option value="true">{t('Yes', 'نعم')}</option>
              <option value="false">{t('No', 'لا')}</option>
            </select>
          );
        }
        if (options) {
          return (
            <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
              <option value="">{t('Not specified', 'غير محدد')}</option>
              {value && !options.some((o) => o.value === value) ? <option value={value}>{value}</option> : null}
              {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          );
        }
        if (field?.type === 'long' || isList(field)) {
          return <textarea id={id} dir="auto" value={value} disabled={disabled} maxLength={isList(field) ? undefined : field?.max ?? 4000} onChange={(e) => onChange(e.target.value)} />;
        }
        return <input id={id} dir="auto" type={field?.type === 'date' ? 'date' : 'text'} inputMode={field?.type === 'number' || field?.type === 'money' ? 'decimal' : undefined} value={value} disabled={disabled} maxLength={field?.max ?? 4000} onChange={(e) => onChange(e.target.value)} />;
      }}
    </Field>
  );
}

function SuggestionEditor({ row, output, suggestion, index, workspace, disabled, onApplied, onDismiss }: {
  row: AiRow;
  output: AiOutput;
  suggestion: Suggestion;
  index: number;
  workspace: Workspace;
  disabled: boolean;
  onApplied: () => Promise<void>;
  onDismiss: () => Promise<void>;
}) {
  const { call, t, locale, href } = useEco();
  const action = useEcoAction();
  const [confirmed, setConfirmed] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>(() => Object.fromEntries(suggestion.fields.map((f) => [f.field, toDraft(f.value)])));
  const bundle = workspace.bundle;
  const identity = bundle.records.identity[0]?.data ?? {};
  const entity: EcoEntityKey | null = isEcoEntityKey(suggestion.entity) ? suggestion.entity : null;
  const definitions: EcoField[] = suggestion.entity === 'proposal' ? proposalFields : entity ? [
    ...entityDef(entity).fields,
    ...(entity === 'capacity' ? capacityFieldsFor({
      providerType: asText(identity.providerTypeSlug),
      secondaryTypes: asList(identity.secondaryTypes),
      categories: [
        ...asList(bundle.records.specializations[0]?.data.primaryCategories),
        ...asList(bundle.records.specializations[0]?.data.secondaryCategories)
      ]
    }) : [])
  ] : [];
  const existing = entity
    ? entityDef(entity).singleton
      ? bundle.records[entity][0]
      : suggestion.recordId ? bundle.records[entity].find((r) => r.id === suggestion.recordId) : undefined
    : undefined;
  const isProposal = suggestion.entity === 'proposal';

  async function apply() {
    const result = await action.run(async () => {
      if (!confirmed) throw new EcoClientError(t('Confirm the values before continuing.', 'أكّد القيم قبل المتابعة.'));
      const corrections: Record<string, unknown> = {};
      const values: Record<string, unknown> = {};
      for (const f of suggestion.fields) {
        const field = definitions.find((d) => d.key === f.field);
        const draft = drafts[f.field] ?? '';
        const value = fromDraft(draft, field, f.value);
        if (field) {
          try {
            validateEcoFields([{ ...field, required: false, when: undefined }], { [f.field]: value });
          } catch (error) {
            if (error instanceof EcoValidationError) {
              throw new EcoClientError(locale === 'ar' ? `تحقق من قيمة الحقل: ${field.ar}` : error.message, f.field);
            }
            throw error;
          }
        }
        values[f.field] = value;
        if (JSON.stringify(value) !== JSON.stringify(f.value)) corrections[f.field] = value;
      }
      if (isProposal) {
        if (!output.opportunityId) throw new EcoClientError(t('This proposal draft is not linked to an opportunity.', 'مسودة العرض هذه غير مرتبطة بفرصة.'));
        const draft: Record<string, string> = {};
        for (const [key, value] of Object.entries(values)) {
          draft[key] = Array.isArray(value) ? value.join('\n') : value === null || value === undefined ? '' : String(value);
        }
        try {
          window.sessionStorage.setItem(`blinkera-proposal-draft:${output.opportunityId}`, JSON.stringify(draft));
        } catch {
          throw new EcoClientError(t('The draft could not be stored in this browser. Allow session storage and try again.', 'تعذّر حفظ المسودة في هذا المتصفح. اسمح بتخزين الجلسة وحاول مرة أخرى.'));
        }
        window.location.assign(href(`/provider/workspace/opportunities?id=${encodeURIComponent(output.opportunityId)}`));
        return;
      }
      await call('decideEcoAiSuggestion', {
        id: row.id,
        decision: 'apply',
        confirmed: true,
        suggestionIndex: index,
        ...(Object.keys(corrections).length ? { corrections } : {})
      });
    }, isProposal ? undefined : t('Information saved.', 'تم حفظ المعلومات.'));
    if (result.ok && !isProposal) await onApplied();
  }

  return (
    <div className={s.editor}>
      <form className={s.form} onSubmit={(e) => { e.preventDefault(); void apply(); }}>
        <div>
          <h3>{entityName(suggestion.entity, locale)}</h3>
          {!isProposal ? (
            <p className={s.hint}>
              {existing
                ? <>{t('Updates existing record', 'يحدّث سجلًا موجودًا')}{hasValue(existing.data.title) ? <>: <bdi>{asText(existing.data.title)}</bdi></> : null}</>
                : t('Creates a new record', 'ينشئ سجلًا جديدًا')}
            </p>
          ) : null}
        </div>
        {suggestion.fields.map((f, i) => {
          const field = definitions.find((d) => d.key === f.field);
          const currentValue = existing
            ? entity && entityDef(entity).fields.some((d) => d.key === f.field)
              ? existing.data[f.field]
              : existing.attributes[f.field]
            : undefined;
          const source = output.sources.find((item) => item.id === f.sourceId);
          return (
            <div key={`${f.field}:${i}`}>
              {existing ? <p className={s.hint} style={{ marginBottom: 6 }}>{t('Current value', 'القيمة الحالية')}: <bdi className={s.prewrap}>{displayValue(currentValue, field, locale)}</bdi></p> : null}
              <ValueEditor
                field={field}
                name={f.field}
                value={drafts[f.field] ?? ''}
                disabled={disabled || action.busy}
                workspace={workspace}
                onChange={(value) => {
                  setDrafts((previous) => ({ ...previous, [f.field]: value }));
                  setConfirmed(false);
                }}
              />
              <blockquote className={s.quote} style={{ marginInline: 0 }} dir="auto">{f.quote}</blockquote>
              <div className={s.meta}>
                <span>{t('Source', 'المصدر')}: <bdi>{source?.id === 'provider-input' ? t('Information provided by you', 'معلومات قدمتها أنت') : source?.label || f.sourceId}</bdi></span>
                <span>{t('Confidence', 'درجة الثقة')}: {Math.round(f.confidence)}%</span>
              </div>
            </div>
          );
        })}
        <label className={s.check}>
          <input type="checkbox" checked={confirmed} disabled={disabled || action.busy} onChange={(e) => setConfirmed(e.target.checked)} />
          <span>{isProposal
            ? t('I reviewed this draft and want to open it in the proposal editor. It will not be submitted.', 'راجعت هذه المسودة وأريد فتحها في محرر العروض. لن يتم تقديم العرض.')
            : t('I confirm that these values are accurate and want to save them to my profile.', 'أؤكد أن هذه القيم دقيقة وأريد حفظها في ملفي.')}</span>
        </label>
        <Feedback error={action.error} />
        <div className={s.actions}>
          <button type="submit" className={`${s.button} ${s.primary}`} disabled={disabled || action.busy || !confirmed || (isProposal && !output.opportunityId)}>
            {action.busy ? t('Saving…', 'جارٍ الحفظ…') : isProposal ? t('Open in proposal editor', 'فتح في محرر العروض') : t('Confirm and save', 'تأكيد وحفظ')}
          </button>
          <button type="button" className={s.button} disabled={disabled || action.busy} onClick={() => void onDismiss()}>
            {t('Dismiss this suggestion', 'تجاهل هذا الاقتراح')}
          </button>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------- Reputation ------------------------------ */

type ReputationData = EcoResult<'getEcoReputation'>;
type Review = ReputationData['reviews'][number];
type Testimonial = ReputationData['testimonials'][number];

function Reputation() {
  const { call, custom, t, locale, href } = useEco();
  const reputation = useEcoData(() => call('getEcoReputation'), [call]);
  const workspace = useEcoData(() => call('getProviderEcoWorkspace'), [call]);
  const [editing, setEditing] = useState<{ kind: 'testimonial' | 'achievement'; item?: Testimonial } | null>(null);
  const [success, setSuccess] = useState('');
  const action = useEcoAction();

  const manager = !!workspace.data?.manager && workspace.data.bundle.state.accountStatus !== 'suspended';
  const credentials = useEcoData(async () => {
    const w = await call('getProviderEcoWorkspace');
    if (w.manager) {
      return w.bundle.records.documents.filter((d) =>
        ['verified', 'requires_renewal'].includes(d.verificationStatus) && !d.flagged
      ).map((d) => ({ id: d.id, data: d.data, verificationStatus: d.verificationStatus, verifiedAt: d.verifiedAt }));
    }
    const preview = await custom<{ records: { documents: Array<{ id: string; data: EcoData; verificationStatus: string; verifiedAt: string | null }> } }>('preview');
    return preview.records.documents;
  }, [call, custom]);

  const r = reputation.data;
  if (!r) return <LoadState loading={reputation.loading} error={reputation.error} retry={reputation.reload} />;

  async function remove(item: Testimonial) {
    if (!window.confirm(t('Delete this entry?', 'هل تريد حذف هذا العنصر؟'))) return;
    setSuccess('');
    const result = await action.run(() => call('deleteProviderRecord', 'testimonials', item.id), t('Entry deleted.', 'تم حذف العنصر.'));
    if (result.ok) {
      setSuccess(t('Entry deleted.', 'تم حذف العنصر.'));
      await reputation.reload();
    }
  }

  function entries(kind: 'testimonial' | 'achievement') {
    const list = r!.testimonials.filter((item) => kind === 'testimonial'
      ? item.data.kind === 'testimonial'
      : item.data.kind !== 'testimonial');
    return (
      <>
        {editing?.kind === kind ? (
          <TestimonialEditor
            key={editing.item?.id ?? kind}
            kind={kind}
            item={editing.item}
            onCancel={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              setSuccess(t('Entry saved.', 'تم حفظ العنصر.'));
              await reputation.reload();
            }}
          />
        ) : null}
        {list.length ? (
          <ul className={s.rows}>
            {list.map((item) => (
              <li key={item.id} className={s.row}>
                <div className={s.rowHead}>
                  <h3 dir="auto">{asText(item.data.title)}</h3>
                  <div className={s.actions}>
                    <span className={s.status}>{kind === 'testimonial' ? t('Unverified testimonial', 'شهادة غير موثقة') : t('Provider-reported', 'مُصرّح به من المورد')}</span>
                    <Status value={asText(item.data.visibility) || 'private'} />
                    {item.flagged ? <Status value="flagged" /> : null}
                  </div>
                </div>
                <p className={s.prewrap} dir="auto">{asText(item.data.description)}</p>
                {hasValue(item.data.attribution) ? <p className={s.muted} style={{ marginTop: 6 }}><bdi>{asText(item.data.attribution)}</bdi></p> : null}
                {item.flagged && item.verificationNote ? <p className={s.quote}>{item.verificationNote}</p> : null}
                {manager ? (
                  <div className={s.actions} style={{ marginTop: 10 }}>
                    <button type="button" className={s.button} onClick={() => setEditing({ kind, item })}>{t('Edit', 'تعديل')}</button>
                    <button type="button" className={`${s.button} ${s.danger}`} disabled={action.busy} onClick={() => void remove(item)}>{t('Delete', 'حذف')}</button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : <Empty>{kind === 'testimonial' ? t('No testimonials have been added.', 'لم تتم إضافة شهادات عملاء.') : t('No achievements have been added.', 'لم تتم إضافة إنجازات.')}</Empty>}
      </>
    );
  }

  return (
    <>
      <LoadState error={reputation.error} retry={reputation.reload} />
      <LoadState error={workspace.error} retry={workspace.reload} />
      <Feedback error={action.error} success={success} />
      <Section
        title={t('Verified engagement reviews', 'تقييمات المشروعات الموثقة')}
        description={t('Reviews written by buyers after a completed engagement. Only these reviews contribute to your customer rating.', 'تقييمات كتبها المشترون بعد اكتمال مشروع. هذه التقييمات وحدها تدخل في حساب تقييم العملاء.')}
      >
        {r.reviews.length ? (
          <ul className={s.rows}>
            {r.reviews.map((review) => (
              <ReviewItem key={review.id} review={review} reports={r.reports.filter((report) => report.reviewId === review.id)} manager={manager} onSaved={() => void reputation.reload()} />
            ))}
          </ul>
        ) : <Empty>{t('No verified engagement reviews yet.', 'لا توجد تقييمات لمشروعات موثقة بعد.')}</Empty>}
      </Section>

      <Section
        title={t('Unverified testimonials', 'شهادات العملاء غير الموثقة')}
        description={t('Testimonials supplied by your business. They are not verified by Blinkera and do not affect your rating.', 'شهادات يضيفها نشاطك. لا توثقها Blinkera ولا تؤثر على تقييمك.')}
        actions={manager ? <button type="button" className={s.button} onClick={() => setEditing({ kind: 'testimonial' })}>{t('Add testimonial', 'إضافة شهادة')}</button> : null}
      >
        {entries('testimonial')}
      </Section>

      <Section
        title={t('Platform-verified credentials', 'الشهادات الموثقة من المنصة')}
        description={t('Credentials reviewed and verified by Blinkera Operations.', 'شهادات راجعها ووثقها فريق العمليات في Blinkera.')}
        actions={<a className={s.button} href={href('/provider/workspace/verification')}>{t('Open verification', 'فتح مركز التحقق')}</a>}
      >
        <LoadState loading={!credentials.data && credentials.loading} error={credentials.error} retry={credentials.reload} />
        {credentials.data ? (
          credentials.data.length ? (
            <div className={s.tableWrap}>
              <table>
                <thead><tr>
                  <th>{t('Credential', 'الشهادة')}</th><th>{t('Issuing authority', 'جهة الإصدار')}</th>
                  <th>{t('Verified on', 'تاريخ التوثيق')}</th><th>{t('Expires', 'تاريخ الانتهاء')}</th>
                  <th>{t('Status', 'الحالة')}</th>
                </tr></thead>
                <tbody>
                  {credentials.data.map((c) => (
                    <tr key={c.id}>
                      <td dir="auto">{asText(c.data.title)}</td>
                      <td dir="auto">{asText(c.data.issuingAuthority) || '—'}</td>
                      <td>{formatDate(c.verifiedAt, locale)}</td>
                      <td>{formatDate(asText(c.data.expirationDate) || null, locale)}</td>
                      <td><Status value={c.verificationStatus === 'verified' ? 'platform_verified' : c.verificationStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>{t('No platform-verified credentials are available.', 'لا توجد شهادات موثقة من المنصة.')}</Empty>
        ) : null}
      </Section>

      <Section
        title={t('Provider-reported achievements', 'الإنجازات المصرح بها من المورد')}
        description={t('Achievements reported by your business.', 'إنجازات يصرح بها نشاطك.')}
        actions={manager ? <button type="button" className={s.button} onClick={() => setEditing({ kind: 'achievement' })}>{t('Add achievement', 'إضافة إنجاز')}</button> : null}
      >
        {entries('achievement')}
      </Section>
    </>
  );
}

function ReviewItem({ review, reports, manager, onSaved }: {
  review: Review;
  reports: ReputationData['reports'];
  manager: boolean;
  onSaved: () => void;
}) {
  const { call, t, locale } = useEco();
  const [mode, setMode] = useState<'respond' | 'report' | null>(null);
  const [text, setText] = useState('');
  const [success, setSuccess] = useState('');
  const action = useEcoAction();
  const ratings: Array<[string, number | null]> = [
    [t('Quality', 'الجودة'), review.qualityRating],
    [t('Communication', 'التواصل'), review.communicationRating],
    [t('Professionalism', 'الاحترافية'), review.professionalismRating],
    [t('Timeliness', 'الالتزام بالمواعيد'), review.timelinessRating],
    [t('Responsiveness', 'سرعة الاستجابة'), review.responsivenessRating],
    [t('Specifications', 'المواصفات'), review.specificationRating]
  ];
  const minimum = mode === 'report' ? 5 : 2;

  return (
    <li className={s.row}>
      <div className={s.rowHead}>
        <strong>{t(`${review.rating} out of 5`, `${review.rating} من 5`)}</strong>
        <span className={s.meta}>{formatDate(review.createdAt, locale)}</span>
      </div>
      <p className={s.prewrap} dir="auto">{review.body}</p>
      <div className={s.meta} style={{ marginTop: 8 }}>
        {ratings.filter(([, value]) => value !== null).map(([name, value]) => <span key={name}>{name}: {value}/5</span>)}
      </div>
      {review.providerResponse ? (
        <div className={s.quote}>
          <strong>{t('Your response', 'ردك')}</strong>
          <div dir="auto">{review.providerResponse}</div>
        </div>
      ) : null}
      {reports.map((report) => (
        <div key={report.id} className={s.meta} style={{ marginTop: 8 }}>
          <span>{t('Report', 'بلاغ')}: <bdi>{report.reason}</bdi></span>
          <Status value={report.status} />
        </div>
      ))}
      <div className={s.actions} style={{ marginTop: 10 }}>
        {manager ? <button type="button" className={s.button} onClick={() => { setMode('respond'); setText(review.providerResponse ?? ''); setSuccess(''); action.setError(null); }}>
          {review.providerResponse ? t('Edit response', 'تعديل الرد') : t('Respond', 'الرد')}
        </button> : null}
        <button type="button" className={s.button} onClick={() => { setMode('report'); setText(''); setSuccess(''); action.setError(null); }}>{t('Report review', 'الإبلاغ عن التقييم')}</button>
      </div>
      {success ? <div style={{ marginTop: 10 }}><Feedback success={success} /></div> : null}
      {mode ? (
        <form className={`${s.form} ${s.editor}`} onSubmit={async (e) => {
          e.preventDefault();
          const reporting = mode === 'report';
          const result = await action.run(async () => {
            if (reporting) await call('reportEcoReview', review.id, text.trim());
            else await call('respondEcoReview', review.id, text.trim());
          }, reporting ? t('Report sent to Operations.', 'تم إرسال البلاغ إلى فريق العمليات.') : t('Response saved.', 'تم حفظ الرد.'));
          if (result.ok) {
            setMode(null);
            setText('');
            setSuccess(reporting ? t('Report sent to Operations.', 'تم إرسال البلاغ إلى فريق العمليات.') : t('Response saved.', 'تم حفظ الرد.'));
            onSaved();
          }
        }}>
          <Field label={mode === 'report' ? t('Reason for reporting', 'سبب الإبلاغ') : t('Public response', 'الرد العام')}>
            {(id) => <textarea id={id} dir="auto" required minLength={minimum} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />}
          </Field>
          <Feedback error={action.error} />
          <div className={s.actions}>
            <button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || text.trim().length < minimum}>
              {action.busy ? t('Saving…', 'جارٍ الحفظ…') : mode === 'report' ? t('Send report', 'إرسال البلاغ') : t('Publish response', 'نشر الرد')}
            </button>
            <button type="button" className={s.button} disabled={action.busy} onClick={() => setMode(null)}>{t('Cancel', 'إلغاء')}</button>
          </div>
        </form>
      ) : null}
    </li>
  );
}

function TestimonialEditor({ kind, item, onCancel, onSaved }: {
  kind: 'testimonial' | 'achievement';
  item?: Testimonial;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const { call, t } = useEco();
  const action = useEcoAction();
  const [title, setTitle] = useState(asText(item?.data.title));
  const [description, setDescription] = useState(asText(item?.data.description));
  const [attribution, setAttribution] = useState(asText(item?.data.attribution));
  const [visibility, setVisibility] = useState(asText(item?.data.visibility) || 'private');
  return (
    <form className={`${s.form} ${s.editor}`} onSubmit={async (e) => {
      e.preventDefault();
      const result = await action.run(() => call('saveProviderRecord', 'testimonials', {
        ...(item ? { id: item.id, expectedUpdatedAt: item.updatedAt } : {}),
        data: { kind, title: title.trim(), description: description.trim(), attribution: attribution.trim(), visibility }
      }), t('Entry saved.', 'تم حفظ العنصر.'));
      if (result.ok) await onSaved();
    }}>
      <Field label={t('Title', 'العنوان')}>{(id) => <input id={id} dir="auto" required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
      <Field label={t('Details', 'التفاصيل')}>{(id) => <textarea id={id} dir="auto" required maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
      <div className={s.grid}>
        <Field label={t('Attribution (with permission)', 'نسبة الشهادة (بعد الحصول على إذن)')}>{(id) => <input id={id} dir="auto" maxLength={300} value={attribution} onChange={(e) => setAttribution(e.target.value)} />}</Field>
        <Field label={t('Visibility', 'الظهور')}>
          {(id) => <select id={id} value={visibility} onChange={(e) => setVisibility(e.target.value)}>
            <option value="private">{t('Private', 'خاص')}</option>
            <option value="public">{t('Public', 'عام')}</option>
          </select>}
        </Field>
      </div>
      <Feedback error={action.error} />
      <div className={s.actions}>
        <button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy}>{action.busy ? t('Saving…', 'جارٍ الحفظ…') : t('Save', 'حفظ')}</button>
        <button type="button" className={s.button} disabled={action.busy} onClick={onCancel}>{t('Cancel', 'إلغاء')}</button>
      </div>
    </form>
  );
}

/* --------------------------------- Billing -------------------------------- */

type BillingData = EcoResult<'getEcoProviderBilling'>;
type FeePlan = BillingData['plans'][number];
type FeeComponent = { kind: string; amount: string };

function feeComponents(value: unknown): FeeComponent[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const c = record(item);
    return typeof c.kind === 'string' && typeof c.amount === 'string' ? [{ kind: c.kind, amount: c.amount }] : [];
  });
}

function sumAmounts(values: string[]): string {
  const total = values.reduce((sum, value) => {
    const [whole = '0', fraction = ''] = value.split('.');
    return sum + BigInt(whole || '0') * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2) || '0');
  }, 0n);
  return `${total / 100n}.${String(total % 100n).padStart(2, '0')}`;
}

function feeModel(model: string, locale: EcoLocale) {
  const names: Record<string, Pair> = {
    subscription: ['Subscription', 'اشتراك'],
    qualified_access: ['Qualified opportunity access', 'الوصول إلى فرصة مؤهلة'],
    connection: ['Buyer connection', 'التواصل مع المشتري'],
    other: ['Other provider fee', 'رسوم مورد أخرى'],
    hybrid: ['Hybrid', 'مختلط']
  };
  return names[model]?.[locale === 'ar' ? 1 : 0] ?? label(model, locale);
}

function billingPeriod(period: string, locale: EcoLocale) {
  if (period === 'monthly') return locale === 'ar' ? 'شهريًا' : 'Monthly';
  if (period === 'yearly') return locale === 'ar' ? 'سنويًا' : 'Yearly';
  return locale === 'ar' ? 'مرة واحدة' : 'One time';
}

function Money({ amount, currency }: { amount: string; currency: string }) {
  return <bdi dir="ltr" style={{ whiteSpace: 'nowrap' }}>{amount} {currency}</bdi>;
}

function Billing() {
  const { call, t, locale, href } = useEco();
  const billing = useEcoData(() => call('getEcoProviderBilling'), [call]);
  const opportunities = useEcoData(() => call('listEcoBillingOpportunities'), [call]);
  const [selected, setSelected] = useState<string | null>(null);
  const [success, setSuccess] = useState('');
  const checkout = useEcoAction();
  const [checkoutId, setCheckoutId] = useState<string | null>(null);

  if (!billing.data) {
    return (
      <Section title={t('Provider billing', 'فواتير المورد')}>
        <LoadState loading={billing.loading} error={billing.error} retry={billing.reload} />
      </Section>
    );
  }
  const data = billing.data;
  const plan = data.plans.find((p) => p.id === selected);

  async function pay(invoiceId: string) {
    setCheckoutId(invoiceId);
    setSuccess('');
    await checkout.run(async () => {
      const result = await call('checkoutEcoProviderInvoice', invoiceId, locale);
      if (!result.checkoutUrl || !safeHttpUrl(result.checkoutUrl)) {
        throw new EcoClientError(t('The payment service did not return a valid checkout link. The invoice remains unpaid.', 'لم تُرجع خدمة الدفع رابط دفع صالحًا. لا تزال الفاتورة غير مدفوعة.'));
      }
      window.location.assign(result.checkoutUrl);
    });
    setCheckoutId(null);
  }

  return (
    <>
      <div className={s.notice}>
        {t('Provider fees are Blinkera platform fees charged to your provider organization. They are separate from buyer fees and project budgets.', 'رسوم المورد هي رسوم منصة Blinkera المفروضة على مؤسسة المورد. وهي منفصلة عن رسوم المشتري وميزانيات المشروعات.')}
      </div>
      <LoadState error={billing.error} retry={billing.reload} />
      <Feedback success={success} />

      <Section
        title={t('Provider fee plans', 'خطط رسوم المورد')}
        actions={<button type="button" className={s.button} onClick={() => void billing.reload()}>{t('Refresh', 'تحديث')}</button>}
      >
        {data.plans.length ? (
          <div className={s.tableWrap}>
            <table>
              <thead><tr>
                <th>{t('Plan', 'الخطة')}</th><th>{t('Type', 'النوع')}</th><th>{t('Amount', 'المبلغ')}</th>
                <th>{t('Billing', 'الفوترة')}</th><th>{t('Category', 'التصنيف')}</th><th>{t('Actions', 'الإجراءات')}</th>
              </tr></thead>
              <tbody>
                {data.plans.map((p) => (
                  <tr key={p.id}>
                    <td dir="auto"><strong>{p.name}</strong></td>
                    <td>{feeModel(p.model, locale)}</td>
                    <td>
                      <Money amount={p.amount} currency={p.currency} />
                      {feeComponents(p.components).map((c, i) => (
                        <div key={i} className={s.hint}>{feeModel(c.kind, locale)}: <Money amount={c.amount} currency={p.currency} /></div>
                      ))}
                    </td>
                    <td>{billingPeriod(p.billingPeriod, locale)}</td>
                    <td>{p.categorySlug ? (locale === 'ar' ? categoryArabic[p.categorySlug] ?? p.categorySlug : p.categorySlug.replace(/-/g, ' ')) : t('All categories', 'جميع التصنيفات')}</td>
                    <td><button type="button" className={s.button} onClick={() => { setSelected(p.id); setSuccess(''); }}>{t('Review fee', 'مراجعة الرسوم')}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>{t('There are no active provider fee plans.', 'لا توجد خطط رسوم نشطة للموردين.')}</Empty>}

        {plan ? (
          <FeeConfirmation
            key={plan.id}
            plan={plan}
            opportunities={opportunities.data ?? []}
            opportunitiesLoading={opportunities.loading}
            opportunitiesError={opportunities.error}
            retryOpportunities={opportunities.reload}
            onCancel={() => setSelected(null)}
            onDone={async (existing) => {
              setSelected(null);
              setSuccess(existing
                ? t('An invoice for this fee already exists. See the invoices below.', 'توجد فاتورة لهذه الرسوم بالفعل. راجع الفواتير أدناه.')
                : t('Invoice created. It remains unpaid until payment is confirmed.', 'تم إنشاء الفاتورة. تظل غير مدفوعة حتى تأكيد الدفع.'));
              await billing.reload();
            }}
            onRefresh={() => void billing.reload()}
          />
        ) : null}
      </Section>

      <Section title={t('Provider invoices', 'فواتير المورد')}>
        <Feedback error={checkout.error} />
        {data.charges.length ? (
          <div className={s.tableWrap}>
            <table>
              <thead><tr>
                <th>{t('Invoice', 'الفاتورة')}</th><th>{t('Plan', 'الخطة')}</th>
                <th>{t('Opportunity', 'الفرصة')}</th><th>{t('Amount', 'المبلغ')}</th>
                <th>{t('Confirmed', 'تاريخ التأكيد')}</th><th>{t('Valid until', 'صالحة حتى')}</th>
                <th>{t('Status', 'الحالة')}</th><th>{t('Actions', 'الإجراءات')}</th>
              </tr></thead>
              <tbody>
                {data.charges.map((c) => {
                  const opportunity = opportunities.data?.find((o) => o.id === c.opportunityId);
                  return (
                    <tr key={c.id}>
                      <td><bdi dir="ltr">{c.invoiceNumber}</bdi></td>
                      <td dir="auto">{c.planName}</td>
                      <td>{c.opportunityId ? <a href={href(`/provider/workspace/opportunities?id=${encodeURIComponent(c.opportunityId)}`)} dir="auto">{opportunity?.title ?? t('View opportunity', 'عرض الفرصة')}</a> : '—'}</td>
                      <td><Money amount={c.amount} currency={c.currency} /></td>
                      <td>{formatDate(c.confirmedAt, locale)}</td>
                      <td>{formatDate(c.expiresAt, locale)}</td>
                      <td>{c.status === 'issued' ? <span className={`${s.status} ${s.warning}`}>{label('issued', locale)}</span> : <Status value={c.status} />}</td>
                      <td>
                        {c.status === 'issued' ? (
                          <button type="button" className={`${s.button} ${s.primary}`} disabled={checkout.busy} onClick={() => void pay(c.invoiceId)}>
                            {checkoutId === c.invoiceId ? t('Opening checkout…', 'جارٍ فتح الدفع…') : t('Proceed to checkout', 'المتابعة إلى الدفع')}
                          </button>
                        ) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <Empty>{t('No provider invoices have been issued.', 'لم تصدر أي فواتير للمورد.')}</Empty>}
      </Section>
    </>
  );
}

function FeeConfirmation({ plan, opportunities, opportunitiesLoading, opportunitiesError, retryOpportunities, onCancel, onDone, onRefresh }: {
  plan: FeePlan;
  opportunities: EcoResult<'listEcoBillingOpportunities'>;
  opportunitiesLoading: boolean;
  opportunitiesError: string | null;
  retryOpportunities: () => Promise<void>;
  onCancel: () => void;
  onDone: (existing: boolean) => Promise<void>;
  onRefresh: () => void;
}) {
  const { call, t } = useEco();
  const [mode, setMode] = useState<'base' | 'opportunity'>(
    plan.model === 'subscription' || plan.model === 'hybrid' ? 'base' : 'opportunity'
  );
  const [hybridComponent, setHybridComponent] = useState<'qualified_access' | 'connection'>(
    () => feeComponents(plan.components)[0]?.kind === 'connection' ? 'connection' : 'qualified_access'
  );
  const [opportunityId, setOpportunityId] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const action = useEcoAction();

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('opportunity');
    if (requested && mode === 'opportunity') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOpportunityId(requested);
    }
    // Only initialize from the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connection = plan.model === 'connection' || (plan.model === 'hybrid' && hybridComponent === 'connection');
  const choices = opportunities.filter((o) =>
    ((o.status === 'published' && !o.closed) || (connection && o.connectionAvailable)) &&
    o.match.eligibility !== 'ineligible' &&
    (!plan.categorySlug || plan.categorySlug === o.category)
  );
  const amount = plan.model === 'hybrid' && mode === 'opportunity'
    ? sumAmounts(feeComponents(plan.components).filter((c) => c.kind === hybridComponent).map((c) => c.amount))
    : plan.amount;
  const validOpportunity = mode === 'base' || choices.some((o) => o.id === opportunityId);

  return (
    <form className={`${s.form} ${s.editor}`} onSubmit={async (e) => {
      e.preventDefault();
      if (!confirmed || !validOpportunity) return;
      const result = await action.run(() => call('confirmEcoProviderFee', {
        planId: plan.id,
        opportunityId: mode === 'opportunity' ? opportunityId : undefined,
        ...(plan.model === 'hybrid' && mode === 'opportunity' ? { component: hybridComponent } : {}),
        confirmed: true,
        expectedAmount: amount,
        expectedCurrency: plan.currency
      }));
      if (result.ok) await onDone(result.data.existing);
    }}>
      <h3>{t('Confirm provider fee', 'تأكيد رسوم المورد')}: <bdi>{plan.name}</bdi></h3>
      {plan.model === 'hybrid' ? (
        <Field label={t('Charge type', 'نوع الرسوم')}>
          {(id) => (
            <select id={id} value={mode} onChange={(e) => { setMode(e.target.value as 'base' | 'opportunity'); setConfirmed(false); }}>
              <option value="base">{t('Subscription', 'اشتراك')}</option>
              <option value="opportunity">{t('Additional fees for an opportunity', 'رسوم إضافية لفرصة')}</option>
            </select>
          )}
        </Field>
      ) : null}
      {plan.model === 'hybrid' && mode === 'opportunity' ? (
        <Field label={t('Opportunity fee', 'رسوم الفرصة')}>
          {(id) => (
            <select id={id} value={hybridComponent} onChange={(e) => {
              setHybridComponent(e.target.value as 'qualified_access' | 'connection');
              setConfirmed(false);
            }}>
              {[...new Set(feeComponents(plan.components).map((c) => c.kind))].map((kind) => (
                <option key={kind} value={kind}>
                  {kind === 'connection'
                    ? t('Buyer connection — before the final agreement', 'التواصل مع المشتري — قبل الاتفاقية النهائية')
                    : t('Qualified opportunity access — before submitting a proposal', 'الوصول إلى فرصة مؤهلة — قبل تقديم العرض')}
                </option>
              ))}
            </select>
          )}
        </Field>
      ) : null}
      {mode === 'opportunity' ? (
        <>
          <LoadState loading={opportunitiesLoading && !opportunities.length} error={opportunitiesError} retry={retryOpportunities} />
          <Field label={t('Opportunity', 'الفرصة')}>
            {(id) => (
              <select id={id} required value={opportunityId} onChange={(e) => { setOpportunityId(e.target.value); setConfirmed(false); }}>
                <option value="">{t('Select an opportunity', 'اختر فرصة')}</option>
                {choices.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
              </select>
            )}
          </Field>
          {!opportunitiesLoading && !opportunitiesError && !choices.length ? <p className={s.muted}>{t('No eligible opportunities are available for this fee.', 'لا توجد فرص مؤهلة متاحة لهذه الرسوم.')}</p> : null}
        </>
      ) : null}
      <p><strong>{t('Amount to invoice', 'المبلغ المطلوب فوترته')}: </strong><Money amount={amount} currency={plan.currency} /></p>
      <label className={s.check}>
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        <span>{t('I confirm this provider fee and authorize Blinkera to create an invoice for the amount shown.', 'أؤكد رسوم المورد هذه وأفوض Blinkera بإنشاء فاتورة بالمبلغ الموضح.')}</span>
      </label>
      <Feedback error={action.error} />
      <div className={s.actions}>
        <button type="submit" className={`${s.button} ${s.primary}`} disabled={!confirmed || !validOpportunity || action.busy}>
          {action.busy ? t('Creating invoice…', 'جارٍ إنشاء الفاتورة…') : t('Confirm and create invoice', 'تأكيد وإنشاء الفاتورة')}
        </button>
        <button type="button" className={s.button} disabled={action.busy} onClick={onCancel}>{t('Cancel', 'إلغاء')}</button>
        {action.error ? <button type="button" className={s.button} onClick={() => { setConfirmed(false); onRefresh(); }}>{t('Refresh fees', 'تحديث الرسوم')}</button> : null}
      </div>
    </form>
  );
}

/* -------------------------------- Settings -------------------------------- */

type AccountData = {
  userId: string;
  activeOrganizationId: string | null;
  organizations: Array<{ id: string; name: string; slug: string; kind: string; role: string }>;
  invitations: Array<{ id: string; email: string; role: string | null; organizationId: string; organizationName: string; expiresAt: string }>;
};

function Settings() {
  const { call, custom, t, locale, href, userId, organizationId } = useEco();
  const account = useEcoData(() => custom<AccountData>('account'), [custom]);
  const team = useEcoData(() => call('getEcoTeam'), [call]);
  const action = useEcoAction();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'member' | 'finance'>('member');
  const [success, setSuccess] = useState('');
  const [invitationLink, setInvitationLink] = useState<string | null>(null);

  const current = account.data?.organizations.find((o) => o.id === (organizationId ?? account.data?.activeOrganizationId));
  const manager = !!current && current.role.split(',').some((r) => r === 'owner' || r === 'admin');

  function roleName(value: string | null) {
    if (!value) return '—';
    return value.split(',').map((r) => label(r.trim(), locale)).join(locale === 'ar' ? '، ' : ', ');
  }

  async function switchTo(id: string, kind: string) {
    setSuccess('');
    const result = await action.run(() => custom('switchOrganization', id));
    if (result.ok) {
      const destination = kind === 'provider' ? '/provider/workspace/overview'
        : kind === 'customer' ? '/projects'
        : kind === 'platform' ? '/platform' : '/account';
      window.location.assign(href(destination));
    }
  }

  async function copyLink(id: string) {
    const url = `${window.location.origin}${href(`/organizations/invitations/${encodeURIComponent(id)}`)}`;
    setInvitationLink(url);
    try {
      await navigator.clipboard.writeText(url);
      setSuccess(t('Invitation link copied.', 'تم نسخ رابط الدعوة.'));
    } catch {
      setSuccess(t('Copy the invitation link shown below.', 'انسخ رابط الدعوة الموضح أدناه.'));
    }
  }

  return (
    <>
      <Feedback error={action.error} success={success} />
      <Section title={t('Team members', 'أعضاء الفريق')} description={current ? <bdi>{current.name}</bdi> : undefined}>
        <LoadState loading={!team.data && team.loading} error={team.error} retry={team.reload} />
        {team.data ? (
          team.data.members.length ? (
            <div className={s.tableWrap}>
              <table>
                <thead><tr><th>{t('Name', 'الاسم')}</th><th>{t('Email', 'البريد الإلكتروني')}</th><th>{t('Role', 'الدور')}</th></tr></thead>
                <tbody>
                  {team.data.members.map((m) => (
                    <tr key={m.id}>
                      <td><bdi>{m.name}</bdi>{m.userId === userId ? <span className={s.muted}> ({t('You', 'أنت')})</span> : null}</td>
                      <td>{m.email ? <bdi dir="ltr">{m.email}</bdi> : '—'}</td>
                      <td>{roleName(m.role)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>{t('No team members were found.', 'لم يتم العثور على أعضاء في الفريق.')}</Empty>
        ) : null}
      </Section>

      {team.data && manager ? (
        <Section title={t('Team invitations', 'دعوات الفريق')}>
          {team.data.entityKind === 'individual' ? (
            <div className={s.notice}>
              {t('Change your profile to an organization before inviting team members.', 'غيّر ملفك إلى مؤسسة قبل دعوة أعضاء الفريق.')}{' '}
              <a href={href('/provider/workspace/profile')}>{t('Edit business profile', 'تعديل ملف النشاط')}</a>
            </div>
          ) : (
            <form className={s.form} onSubmit={async (e) => {
              e.preventDefault();
              setSuccess('');
              const result = await action.run(() => custom<{ id: string; emailSent: boolean }>('inviteMember', { email: email.trim(), role }));
              if (result.ok) {
                setEmail('');
                setRole('member');
                if (result.data.emailSent) {
                  setInvitationLink(null);
                  setSuccess(t('Invitation created and email sent.', 'تم إنشاء الدعوة وإرسال البريد الإلكتروني.'));
                } else {
                  setInvitationLink(`${window.location.origin}${href(`/organizations/invitations/${encodeURIComponent(result.data.id)}`)}`);
                  setSuccess(t('The invitation was created, but the email could not be sent. Share the invitation link directly with the invited person.', 'تم إنشاء الدعوة، لكن تعذّر إرسال البريد الإلكتروني. شارك رابط الدعوة مباشرة مع الشخص المدعو.'));
                }
                await team.reload();
              }
            }}>
              <div className={s.grid}>
                <Field label={t('Email address', 'البريد الإلكتروني')}>
                  {(id) => <input id={id} type="email" dir="ltr" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
                </Field>
                <Field label={t('Role', 'الدور')}>
                  {(id) => (
                    <select id={id} value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
                      <option value="admin">{t('Administrator', 'مسؤول')}</option>
                      <option value="member">{t('Member', 'عضو')}</option>
                      <option value="finance">{t('Finance', 'المالية')}</option>
                    </select>
                  )}
                </Field>
              </div>
              <p className={s.hint}>
                {role === 'admin' ? t('Administrators can manage the business profile, team, and provider billing.', 'يمكن للمسؤولين إدارة ملف النشاط والفريق وفواتير المورد.')
                  : role === 'member' ? t('Members can view the profile and respond to opportunities.', 'يمكن للأعضاء عرض الملف والاستجابة للفرص.')
                  : t('Finance members manage provider fees and invoices.', 'يدير أعضاء المالية رسوم المورد وفواتيره.')}
              </p>
              <div><button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || !email.trim()}>{action.busy ? t('Sending…', 'جارٍ الإرسال…') : t('Send invitation', 'إرسال الدعوة')}</button></div>
            </form>
          )}

          {invitationLink ? (
            <div style={{ marginTop: 16 }}>
              <Field label={t('Invitation link', 'رابط الدعوة')}>
                {(id) => <input id={id} readOnly dir="ltr" value={invitationLink} onFocus={(e) => e.currentTarget.select()} />}
              </Field>
            </div>
          ) : null}

          <h3 style={{ marginTop: 22, marginBottom: 10 }}>{t('Pending invitations', 'الدعوات المعلقة')}</h3>
          {team.data.invitations.length ? (
            <div className={s.tableWrap}>
              <table>
                <thead><tr>
                  <th>{t('Email', 'البريد الإلكتروني')}</th><th>{t('Role', 'الدور')}</th>
                  <th>{t('Expires', 'تاريخ الانتهاء')}</th><th>{t('Actions', 'الإجراءات')}</th>
                </tr></thead>
                <tbody>
                  {team.data.invitations.map((i) => (
                    <tr key={i.id}>
                      <td><bdi dir="ltr">{i.email}</bdi></td>
                      <td>{roleName(i.role)}</td>
                      <td>{formatDate(i.expiresAt, locale)}</td>
                      <td>
                        <div className={s.actions}>
                          <button type="button" className={s.button} onClick={() => void copyLink(i.id)}>{t('Copy link', 'نسخ الرابط')}</button>
                          <button type="button" className={`${s.button} ${s.danger}`} disabled={action.busy} onClick={async () => {
                            if (!window.confirm(t('Cancel this invitation?', 'هل تريد إلغاء هذه الدعوة؟'))) return;
                            setSuccess('');
                            const result = await action.run(() => call('cancelEcoTeamInvitation', i.id), t('Invitation cancelled.', 'تم إلغاء الدعوة.'));
                            if (result.ok) {
                              setInvitationLink(null);
                              setSuccess(t('Invitation cancelled.', 'تم إلغاء الدعوة.'));
                              await team.reload();
                            }
                          }}>{t('Cancel invitation', 'إلغاء الدعوة')}</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>{t('There are no pending invitations.', 'لا توجد دعوات معلقة.')}</Empty>}
        </Section>
      ) : null}

      <Section
        title={t('Your organizations', 'مؤسساتك')}
        actions={<a className={`${s.button} ${s.primary}`} href={href('/provider-start')}>{t('Create or join a provider organization', 'إنشاء مؤسسة مورد أو الانضمام إليها')}</a>}
      >
        <LoadState loading={!account.data && account.loading} error={account.error} retry={account.reload} />
        {account.data ? (
          <>
            {account.data.organizations.length ? (
              <div className={s.tableWrap}>
                <table>
                  <thead><tr>
                    <th>{t('Organization', 'المؤسسة')}</th><th>{t('Type', 'النوع')}</th>
                    <th>{t('Your role', 'دورك')}</th><th>{t('Actions', 'الإجراءات')}</th>
                  </tr></thead>
                  <tbody>
                    {account.data.organizations.map((o) => {
                      const active = o.id === (organizationId ?? account.data!.activeOrganizationId);
                      return (
                        <tr key={o.id}>
                          <td><bdi>{o.name}</bdi></td>
                          <td>{o.kind === 'provider' ? t('Provider', 'مورد') : label(o.kind, locale)}</td>
                          <td>{roleName(o.role)}</td>
                          <td>{active
                            ? <span className={`${s.status} ${s.positive}`}>{t('Current organization', 'المؤسسة الحالية')}</span>
                            : <button type="button" className={s.button} disabled={action.busy} onClick={() => void switchTo(o.id, o.kind)}>{t('Switch', 'التبديل')}</button>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : <Empty>{t('You do not belong to any organization.', 'أنت لا تنتمي إلى أي مؤسسة.')}</Empty>}

            {account.data.invitations.length ? (
              <div style={{ marginTop: 20 }}>
                <h3 style={{ marginBottom: 10 }}>{t('Invitations for you', 'الدعوات الموجهة إليك')}</h3>
                <ul className={s.rows}>
                  {account.data.invitations.map((i) => (
                    <li key={i.id} className={s.row}>
                      <div className={s.rowHead}>
                        <div>
                          <strong><bdi>{i.organizationName}</bdi></strong>
                          <div className={s.meta}><span>{roleName(i.role)}</span><span>{t('Expires', 'تنتهي في')} {formatDate(i.expiresAt, locale)}</span></div>
                        </div>
                        <button type="button" className={`${s.button} ${s.primary}`} disabled={action.busy} onClick={async () => {
                          const result = await action.run(() => custom('acceptInvitation', i.id), t('Invitation accepted.', 'تم قبول الدعوة.'));
                          if (result.ok) window.location.assign(href('/provider/workspace/overview'));
                        }}>{t('Accept invitation', 'قبول الدعوة')}</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        ) : null}
      </Section>

      <NotificationPreferences />
    </>
  );
}

type Preferences = { opportunities: boolean; commercial: boolean; verification: boolean };

function NotificationPreferences() {
  const { call, t } = useEco();
  const preferences = useEcoData(() => call('getEcoNotificationPreferences'), [call]);
  return (
    <Section title={t('Notification preferences', 'تفضيلات الإشعارات')} description={t('These preferences apply to your user account.', 'تنطبق هذه التفضيلات على حساب المستخدم الخاص بك.')}>
      <LoadState loading={!preferences.data && preferences.loading} error={preferences.error} retry={preferences.reload} />
      {preferences.data ? <PreferencesForm initial={preferences.data} /> : null}
    </Section>
  );
}

function PreferencesForm({ initial }: { initial: Preferences }) {
  const { call, t } = useEco();
  const [values, setValues] = useState<Preferences>(initial);
  const [success, setSuccess] = useState('');
  const action = useEcoAction();
  const options: Array<{ key: keyof Preferences; title: string; description: string }> = [
    { key: 'opportunities', title: t('Opportunities', 'الفرص'), description: t('New matching opportunities and invitations.', 'الفرص الجديدة المطابقة والدعوات.') },
    { key: 'commercial', title: t('Proposals and agreements', 'العروض والاتفاقيات'), description: t('Proposals, negotiations, agreements, and reviews.', 'العروض والمفاوضات والاتفاقيات والتقييمات.') },
    { key: 'verification', title: t('Verification and account', 'التوثيق والحساب'), description: t('Verification decisions, clarification requests, and account changes.', 'قرارات التوثيق وطلبات التوضيح وتغييرات الحساب.') }
  ];
  return (
    <form className={s.form} onSubmit={async (e) => {
      e.preventDefault();
      setSuccess('');
      const result = await action.run(() => call('setEcoNotificationPreferences', values), t('Notification preferences saved.', 'تم حفظ تفضيلات الإشعارات.'));
      if (result.ok) setSuccess(t('Notification preferences saved.', 'تم حفظ تفضيلات الإشعارات.'));
    }}>
      {options.map((option) => (
        <label key={option.key} className={s.check}>
          <input type="checkbox" checked={values[option.key]} disabled={action.busy} onChange={(e) => {
            setValues((previous) => ({ ...previous, [option.key]: e.target.checked }));
            setSuccess('');
          }} />
          <span><strong>{option.title}</strong><br /><span className={s.muted}>{option.description}</span></span>
        </label>
      ))}
      <Feedback error={action.error} success={success} />
      <div><button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy}>{action.busy ? t('Saving…', 'جارٍ الحفظ…') : t('Save preferences', 'حفظ التفضيلات')}</button></div>
    </form>
  );
}
