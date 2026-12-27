'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  asList, asText, categoryArabic, categoryAttributeFields, ecoEntityKeys, entityDef,
  familyCapacityFields, freshness, hasValue, isEcoEntityKey, providerTypeArabic,
  safeHttpUrl, type EcoEntityKey, type EcoField, type EcoValue
} from '@blinkera/domain/provider-ecosystem';
import type { IntelligenceMatch } from '@blinkera/domain/provider-intelligence';
import { OpportunityRequirementsEditor } from '@/components/provider-ecosystem/OpportunityRequirements';
import {
  Details, EcoClientError, Empty, LoadState, Section, Status, fileUrl, formatDate,
  statusLabel, styles as s, useEco, useEcoAction, useEcoData,
  type EcoLocale, type EcoResult
} from '@/components/provider-ecosystem/common';

type Pair = [string, string];
type ProviderSummary = EcoResult<'listEcoOpsProviders'>[number];
type ProviderDetail = EcoResult<'getEcoOpsProvider'>;
type Bundle = ProviderDetail['bundle'];
type ProfileRecord = Bundle['records'][EcoEntityKey][number];
type Taxonomy = {
  categories: Array<{ slug: string; label: string; parentSlug: string | null }>;
  mappings: Array<{ id: string; category: string; capability: string }>;
  types: Array<{ slug: string; label: string; description: string }>;
};
type Decision = 'under_review' | 'verified' | 'rejected' | 'requires_renewal' | 'flag' | 'unflag';
type ReviewTarget = { organizationId: string; entity: string; id: string; label: string };
type Filters = { q: string; category: string; capability: string; verification: string; type: string };

const emptyFilters: Filters = { q: '', category: '', capability: '', verification: '', type: '' };
const verificationStates = ['not_submitted', 'submitted', 'under_review', 'verified', 'rejected', 'expired', 'requires_renewal'];
const attributeFields: EcoField[] = [...Object.values(familyCapacityFields).flat(), ...Object.values(categoryAttributeFields).flat()];

const arabicLabels: Record<string, string> = {
  invited: 'تمت الدعوة',
  declined: 'مرفوض',
  individual: 'محترف فردي',
  organization: 'مؤسسة',
  catalog: 'كتالوج',
  datasheet: 'نشرة بيانات',
  document: 'مستند',
  certificate: 'شهادة',
  logo: 'شعار',
  cover: 'صورة الغلاف',
  image: 'صورة',
  before: 'صورة قبل',
  after: 'صورة بعد',
  video: 'فيديو',
  customer: 'المشتري',
  provider: 'المورد',
  operations: 'العمليات',
  clarification: 'توضيح',
  opportunity: 'فرصة',
  profile: 'الملف',
  review: 'تقييم',
  fee_plan: 'خطة رسوم',
  fee_charge: 'رسوم'
};

function textLabel(value: string | null | undefined, locale: EcoLocale) {
  if (locale === 'ar' && value && arabicLabels[value]) return arabicLabels[value]!;
  return statusLabel(value, locale);
}

function entityName(entity: string, locale: EcoLocale) {
  if (isEcoEntityKey(entity)) return entityDef(entity)[locale];
  if (!entity) return '—';
  return textLabel(entity, locale);
}

function fieldDef(entity: string, key: string): EcoField | undefined {
  const attribute = key.startsWith('attributes.');
  const clean = attribute ? key.slice('attributes.'.length) : key;
  if (!attribute && isEcoEntityKey(entity)) {
    const field = entityDef(entity).fields.find((f) => f.key === clean);
    if (field) return field;
  }
  return attributeFields.find((f) => f.key === clean);
}

function fieldName(entity: string, key: string, locale: EcoLocale) {
  return fieldDef(entity, key)?.[locale] ?? key.replace(/^attributes\./, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
}

function categoryName(slug: string | null | undefined, locale: EcoLocale, taxonomy?: Taxonomy | null) {
  if (!slug) return '—';
  if (locale === 'ar' && categoryArabic[slug]) return categoryArabic[slug]!;
  return taxonomy?.categories.find((c) => c.slug === slug)?.label ?? slug.replace(/-/g, ' ');
}

function typeName(slug: string, locale: EcoLocale, taxonomy?: Taxonomy | null) {
  if (!slug) return '—';
  if (locale === 'ar' && providerTypeArabic[slug]) return providerTypeArabic[slug]!;
  return taxonomy?.types.find((type) => type.slug === slug)?.label ?? slug.replace(/-/g, ' ');
}

function valueText(value: EcoValue | undefined, field: EcoField | undefined, locale: EcoLocale, taxonomy?: Taxonomy | null): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? (locale === 'ar' ? 'نعم' : 'لا') : (locale === 'ar' ? 'لا' : 'نعم');
  if (Array.isArray(value)) return value.length ? value.map((v) => valueText(v, field, locale, taxonomy)).join(locale === 'ar' ? '، ' : ', ') : '—';
  const option = field?.options?.find((o) => o.value === value);
  if (option) return option[locale];
  if (field?.type === 'category' || field?.type === 'categories') return categoryName(value, locale, taxonomy);
  if (field?.key === 'providerTypeSlug' || field?.key === 'secondaryTypes') return typeName(value, locale, taxonomy);
  if (field?.type === 'date') return formatDate(value, locale);
  return value;
}

function recordName(entity: EcoEntityKey, record: ProfileRecord, locale: EcoLocale) {
  return asText(record.data.title) || asText(record.data.displayName) || entityName(entity, locale);
}

function dateTime(value: string | Date | null | undefined, locale: EcoLocale) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
  }).format(date);
}

function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={s.field}>
      <label htmlFor={id}>{label}</label>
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

function Tabs<T extends string>({ value, onChange, items, label }: {
  value: T;
  onChange: (value: T) => void;
  items: Array<{ key: T; label: string }>;
  label: string;
}) {
  return (
    <div className={s.tabs} role="tablist" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="tab"
          aria-selected={value === item.key}
          className={`${s.tab} ${value === item.key ? s.tabActive : ''}`}
          onClick={() => onChange(item.key)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

const decisionLabels: Record<Decision, Pair> = {
  under_review: ['Mark under review', 'تحديد كقيد المراجعة'],
  verified: ['Approve verification', 'اعتماد التوثيق'],
  rejected: ['Reject', 'رفض'],
  requires_renewal: ['Request renewal', 'طلب التجديد'],
  flag: ['Flag suspicious claim', 'الإبلاغ عن ادعاء مشبوه'],
  unflag: ['Remove flag', 'إزالة الملاحظة']
};

function ReviewControls({ targets, onDone, onClear }: {
  targets: ReviewTarget[];
  onDone: () => Promise<void> | void;
  onClear?: () => void;
}) {
  const { call, t, locale } = useEco();
  const action = useEcoAction();
  const [decision, setDecision] = useState<Decision | ''>('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  const decisions = (Object.keys(decisionLabels) as Decision[]).filter((d) => targets.every((target) => {
    if (target.entity === 'profile') return d !== 'flag' && d !== 'unflag';
    if (d === 'requires_renewal') return target.entity === 'documents';
    return true;
  }));
  const needsReason = decision === 'rejected' || decision === 'requires_renewal' || decision === 'flag';

  if (!targets.length) return null;
  return (
    <form className={`${s.form} ${s.editor}`} onSubmit={async (e) => {
      e.preventDefault();
      if (!decision || !confirmed) return;
      const result = await action.run(async () => {
        if (targets.length > 50) throw new EcoClientError(t('Select no more than 50 items per review.', 'اختر 50 عنصرًا كحد أقصى لكل مراجعة.'));
        if (needsReason && reason.trim().length < 3) throw new EcoClientError(t('Provide a reason for this decision.', 'أدخل سببًا لهذا القرار.'));
        return call('reviewEcoProviderItems', targets.map(({ organizationId, entity, id }) => ({
          organizationId, entity, id, decision, reason: reason.trim()
        })));
      }, t('Review decision saved.', 'تم حفظ قرار المراجعة.'));
      if (result.ok) {
        setDecision('');
        setReason('');
        setConfirmed(false);
        await onDone();
      }
    }}>
      <div>
        <h3>{targets.length === 1 ? t('Review decision', 'قرار المراجعة') : t(`Bulk review (${targets.length} items)`, `مراجعة جماعية (${targets.length} عناصر)`)}</h3>
        <ul className={s.detailList}>
          {targets.slice(0, 10).map((target) => <li key={`${target.organizationId}:${target.entity}:${target.id}`} dir="auto">{target.label}</li>)}
        </ul>
        {targets.length > 10 ? <p className={s.hint}>{t(`And ${targets.length - 10} more items.`, `و${targets.length - 10} عناصر أخرى.`)}</p> : null}
      </div>
      <div className={s.grid}>
        <Field label={t('Decision', 'القرار')}>
          {(id) => (
            <select id={id} required value={decision} disabled={action.busy} onChange={(e) => { setDecision(e.target.value as Decision | ''); setConfirmed(false); }}>
              <option value="">{t('Select a decision', 'اختر قرارًا')}</option>
              {decisions.map((d) => <option key={d} value={d}>{decisionLabels[d][locale === 'ar' ? 1 : 0]}</option>)}
            </select>
          )}
        </Field>
        <Field label={needsReason ? t('Reason (required)', 'السبب (مطلوب)') : t('Reason (optional)', 'السبب (اختياري)')}>
          {(id) => <textarea id={id} dir="auto" maxLength={1000} required={needsReason} minLength={needsReason ? 3 : undefined} value={reason} disabled={action.busy} onChange={(e) => { setReason(e.target.value); setConfirmed(false); }} />}
        </Field>
      </div>
      {decisions.length === 0 ? <p className={s.muted}>{t('The selected items have no common review action.', 'لا يوجد إجراء مراجعة مشترك للعناصر المحددة.')}</p> : null}
      <label className={s.check}>
        <input type="checkbox" checked={confirmed} disabled={action.busy || !decision} onChange={(e) => setConfirmed(e.target.checked)} />
        <span>{t('I confirm this decision. It will be recorded and the provider will be notified.', 'أؤكد هذا القرار. سيتم تسجيله وإخطار المورد.')}</span>
      </label>
      <Feedback error={action.error} />
      <div className={s.actions}>
        <button type="submit" className={`${s.button} ${decision === 'rejected' || decision === 'flag' ? s.danger : s.primary}`} disabled={action.busy || !decision || !confirmed || !decisions.includes(decision) || (needsReason && reason.trim().length < 3)}>
          {action.busy ? t('Saving…', 'جارٍ الحفظ…') : t('Apply decision', 'تطبيق القرار')}
        </button>
        {onClear ? <button type="button" className={s.button} disabled={action.busy} onClick={onClear}>{t('Clear selection', 'مسح التحديد')}</button> : null}
      </div>
    </form>
  );
}

type MainTab = 'providers' | 'opportunities' | 'mappings' | 'fees';

export function OperationsProviders({ initialProvider, initialOpportunity }: { initialProvider: string; initialOpportunity: string }) {
  const { call, custom, t, href, locale } = useEco();
  const router = useRouter();
  const [tab, setTab] = useState<MainTab>(initialProvider ? 'providers' : initialOpportunity ? 'opportunities' : 'providers');
  const [providerId, setProviderId] = useState(initialProvider);
  const [opportunityId, setOpportunityId] = useState(initialOpportunity);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [draftFilters, setDraftFilters] = useState<Filters>(emptyFilters);
  const [selected, setSelected] = useState<Record<string, ProviderSummary>>({});
  const [comparing, setComparing] = useState(false);
  const [notice, setNotice] = useState('');
  const taxonomy = useEcoData(() => custom<Taxonomy>('taxonomy'), [custom]);
  const providers = useEcoData(() => call('listEcoOpsProviders', filters), [call, filters]);

  function syncUrl(provider: string, opportunity: string) {
    const params = new URLSearchParams();
    if (provider) params.set('provider', provider);
    if (opportunity) params.set('opportunity', opportunity);
    const query = params.toString();
    // Keep component state, including comparison selections, while updating the URL.
    window.history.replaceState(null, '', href(`/admin/providers${query ? `?${query}` : ''}`));
  }

  function openProvider(id: string) {
    setProviderId(id);
    setTab('providers');
    setNotice('');
    syncUrl(id, '');
    window.scrollTo({ top: 0 });
  }
  function openOpportunity(id: string) {
    setOpportunityId(id);
    setTab('opportunities');
    setNotice('');
    syncUrl('', id);
    window.scrollTo({ top: 0 });
  }
  function changeTab(next: MainTab) {
    setTab(next);
    setNotice('');
    if (next === 'providers') syncUrl(providerId, '');
    else if (next === 'opportunities') syncUrl('', opportunityId);
    else syncUrl('', '');
  }

  const selectedList = Object.values(selected);
  const rows = providers.data ?? [];
  const capabilityOptions = useMemo(() => {
    const values = new Set<string>();
    for (const m of taxonomy.data?.mappings ?? []) {
      if (!draftFilters.category || m.category === draftFilters.category) values.add(m.capability);
    }
    for (const p of providers.data ?? []) for (const c of p.capabilities) if (c) values.add(c);
    return [...values].sort((a, b) => a.localeCompare(b));
  }, [taxonomy.data, providers.data, draftFilters.category]);

  function toggle(p: ProviderSummary) {
    setSelected((previous) => {
      const next = { ...previous };
      if (next[p.organizationId]) delete next[p.organizationId];
      else next[p.organizationId] = p;
      return next;
    });
  }

  return (
    <div className={s.stack}>
      <Tabs
        value={tab}
        onChange={changeTab}
        label={t('Provider management', 'إدارة الموردين')}
        items={[
          { key: 'providers', label: t('Providers', 'الموردون') },
          { key: 'opportunities', label: t('Opportunity matching', 'مطابقة الفرص') },
          { key: 'mappings', label: t('Category mappings', 'ربط التصنيفات') },
          { key: 'fees', label: t('Provider fee plans', 'خطط رسوم الموردين') }
        ]}
      />
      <LoadState error={taxonomy.error} retry={taxonomy.reload} />
      <Feedback success={notice} />

      {tab === 'providers' && providerId ? (
        <ProviderInspector
          key={providerId}
          organizationId={providerId}
          taxonomy={taxonomy.data}
          onBack={() => { setProviderId(''); syncUrl('', ''); void providers.reload(); }}
          onOpportunity={openOpportunity}
          onChanged={() => void providers.reload()}
        />
      ) : null}

      {tab === 'providers' && !providerId ? (
        <>
          <Section
            title={t('Provider directory', 'دليل الموردين')}
            actions={<button type="button" className={s.button} disabled={providers.loading} onClick={() => void providers.reload()}>{t('Refresh', 'تحديث')}</button>}
          >
            <form onSubmit={(e) => {
              e.preventDefault();
              setFilters({ ...draftFilters, q: draftFilters.q.trim(), capability: draftFilters.capability.trim() });
            }}>
              <div className={s.toolbar}>
                <Field label={t('Search', 'بحث')}>
                  {(id) => <input id={id} type="search" maxLength={200} placeholder={t('Name, location, or capability', 'الاسم أو الموقع أو القدرة')} value={draftFilters.q} onChange={(e) => setDraftFilters({ ...draftFilters, q: e.target.value })} />}
                </Field>
                <Field label={t('Category', 'التصنيف')}>
                  {(id) => (
                    <select id={id} value={draftFilters.category} onChange={(e) => setDraftFilters({ ...draftFilters, category: e.target.value })}>
                      <option value="">{t('All categories', 'جميع التصنيفات')}</option>
                      {(taxonomy.data?.categories ?? []).map((c) => <option key={c.slug} value={c.slug}>{categoryName(c.slug, locale, taxonomy.data)}</option>)}
                    </select>
                  )}
                </Field>
                <Field label={t('Capability', 'القدرة')}>
                  {(id) => (
                    <>
                      <input id={id} list="ops-capability-options" maxLength={200} value={draftFilters.capability} onChange={(e) => setDraftFilters({ ...draftFilters, capability: e.target.value })} />
                      <datalist id="ops-capability-options">{capabilityOptions.map((c) => <option key={c} value={c} />)}</datalist>
                    </>
                  )}
                </Field>
                <Field label={t('Provider type', 'نوع المورد')}>
                  {(id) => (
                    <select id={id} value={draftFilters.type} onChange={(e) => setDraftFilters({ ...draftFilters, type: e.target.value })}>
                      <option value="">{t('All types', 'جميع الأنواع')}</option>
                      {(taxonomy.data?.types ?? []).map((type) => <option key={type.slug} value={type.slug}>{typeName(type.slug, locale, taxonomy.data)}</option>)}
                    </select>
                  )}
                </Field>
                <Field label={t('Verification', 'التوثيق')}>
                  {(id) => (
                    <select id={id} value={draftFilters.verification} onChange={(e) => setDraftFilters({ ...draftFilters, verification: e.target.value })}>
                      <option value="">{t('All statuses', 'جميع الحالات')}</option>
                      {verificationStates.map((v) => <option key={v} value={v}>{statusLabel(v, locale)}</option>)}
                    </select>
                  )}
                </Field>
                <div className={s.actions}>
                  <button type="submit" className={`${s.button} ${s.primary}`}>{t('Apply filters', 'تطبيق عوامل التصفية')}</button>
                  <button type="button" className={s.button} onClick={() => { setDraftFilters(emptyFilters); setFilters(emptyFilters); }}>{t('Reset', 'إعادة تعيين')}</button>
                </div>
              </div>
            </form>

            {selectedList.length ? (
              <div className={s.stack} style={{ marginBottom: 16 }}>
                <div className={s.actions}>
                  <strong>{t(`${selectedList.length} selected`, `تم تحديد ${selectedList.length}`)}</strong>
                  <button type="button" className={s.button} disabled={selectedList.length < 2} onClick={() => setComparing((v) => !v)}>
                    {comparing ? t('Hide comparison', 'إخفاء المقارنة') : t('Compare capacity', 'مقارنة الطاقة التشغيلية')}
                  </button>
                  <button type="button" className={s.button} onClick={() => { setSelected({}); setComparing(false); }}>{t('Clear selection', 'مسح التحديد')}</button>
                </div>
                <ReviewControls
                  key={selectedList.map((p) => p.organizationId).join(',')}
                  targets={selectedList.map((p) => ({ organizationId: p.organizationId, entity: 'profile', id: p.organizationId, label: p.name }))}
                  onDone={async () => {
                    setSelected({});
                    setComparing(false);
                    setNotice(t('Review decision saved.', 'تم حفظ قرار المراجعة.'));
                    await providers.reload();
                  }}
                />
              </div>
            ) : null}

            <LoadState loading={providers.loading} error={providers.error} retry={providers.reload} />
            {providers.data && !providers.loading ? (
              rows.length ? (
                <div className={s.tableWrap}>
                  <table>
                    <thead><tr>
                      <th>
                        <input
                          type="checkbox"
                          aria-label={t('Select all displayed providers', 'تحديد جميع الموردين المعروضين')}
                          checked={rows.length > 0 && rows.every((p) => selected[p.organizationId])}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setSelected((previous) => {
                              const next = { ...previous };
                              for (const p of rows) {
                                if (checked) next[p.organizationId] = p;
                                else delete next[p.organizationId];
                              }
                              return next;
                            });
                          }}
                        />
                      </th>
                      <th>{t('Provider', 'المورد')}</th>
                      <th>{t('Categories and capabilities', 'التصنيفات والقدرات')}</th>
                      <th>{t('Verification', 'التوثيق')}</th>
                      <th>{t('Account', 'الحساب')}</th>
                      <th>{t('Availability', 'التوفر')}</th>
                      <th>{t('Profile score', 'نتيجة الملف')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((p) => <ProviderRow key={p.organizationId} p={p} taxonomy={taxonomy.data} checked={!!selected[p.organizationId]} onToggle={() => toggle(p)} onOpen={() => openProvider(p.organizationId)} />)}
                  </tbody>
                </table>
                </div>
              ) : <Empty>{t('No providers match these filters.', 'لا يوجد موردون يطابقون عوامل التصفية هذه.')}</Empty>
            ) : null}
          </Section>
          {comparing && selectedList.length >= 2 ? (
            <CapacityComparison
              selected={selectedList.map((p) => rows.find((r) => r.organizationId === p.organizationId) ?? p)}
              taxonomy={taxonomy.data}
              onOpen={openProvider}
            />
          ) : null}
          {initialOpportunity && !providerId ? (
            <div><button type="button" className={s.button} onClick={() => router.push(href(`/admin/providers?opportunity=${encodeURIComponent(initialOpportunity)}`))}>{t('Return to opportunity', 'العودة إلى الفرصة')}</button></div>
          ) : null}
        </>
      ) : null}

      {tab === 'opportunities' ? (
        <Opportunities
          opportunityId={opportunityId}
          taxonomy={taxonomy.data}
          onSelect={openOpportunity}
          onProvider={openProvider}
        />
      ) : null}
      {tab === 'mappings' ? <Mappings taxonomy={taxonomy.data} loading={taxonomy.loading} reload={taxonomy.reload} /> : null}
      {tab === 'fees' ? <FeePlans taxonomy={taxonomy.data} /> : null}
    </div>
  );
}

function ProviderRow({ p, taxonomy, checked, onToggle, onOpen }: {
  p: ProviderSummary;
  taxonomy: Taxonomy | null;
  checked: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const { t, locale, href } = useEco();
  return (
    <tr>
      <td><input type="checkbox" checked={checked} onChange={onToggle} aria-label={t(`Select ${p.name}`, `تحديد ${p.name}`)} /></td>
      <td>
        <a href={href(`/admin/providers?provider=${encodeURIComponent(p.organizationId)}`)} onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          onOpen();
        }} dir="auto"><strong>{p.name}</strong></a>
        <div className={s.muted}>{typeName(p.type, locale, taxonomy)}</div>
      </td>
      <td>
        <div>{p.categories.length ? p.categories.map((c) => categoryName(c, locale, taxonomy)).join(locale === 'ar' ? '، ' : ', ') : '—'}</div>
        {p.capabilities.length ? <div className={s.muted} dir="auto">{p.capabilities.slice(0, 4).join(locale === 'ar' ? '، ' : ', ')}{p.capabilities.length > 4 ? ` +${p.capabilities.length - 4}` : ''}</div> : null}
      </td>
      <td>
        <Status value={p.verificationStatus} />
        {p.pendingDocuments > 0 ? <div className={s.hint}>{t(`${p.pendingDocuments} documents pending`, `${p.pendingDocuments} مستندات قيد الانتظار`)}</div> : null}
        {p.flagged ? <div><Status value="flagged" /></div> : null}
      </td>
      <td><Status value={p.accountStatus} /></td>
      <td><Status value={p.availability || null} /></td>
      <td>{p.quality}%</td>
    </tr>
  );
}

function CapacityComparison({ selected, taxonomy, onOpen }: {
  selected: ProviderSummary[];
  taxonomy: Taxonomy | null;
  onOpen: (id: string) => void;
}) {
  const { call, t, locale } = useEco();
  const key = selected.map((p) => p.organizationId).join(',');
  const details = useEcoData(() => Promise.all(selected.map((p) => call('getEcoOpsProvider', p.organizationId))), [call, key]);

  return (
    <Section title={t('Capacity comparison', 'مقارنة الطاقة التشغيلية')} description={t('Capacity values are reported by providers. Compare amounts together with their units and periods.', 'يصرح الموردون ببيانات الطاقة التشغيلية. قارن الكميات مع وحداتها وفتراتها.')}>
      <LoadState loading={!details.data && details.loading} error={details.error} retry={details.reload} />
      {details.data ? (() => {
        const bundles = details.data.map((d) => d.bundle);
        const capacityFields = entityDef('capacity').fields;
        const availabilityFields = entityDef('availability').fields;
        const attributes = [...new Set(bundles.flatMap((b) => Object.keys(b.records.capacity[0]?.attributes ?? {})))];
        return (
          <div className={s.tableWrap}>
            <table>
              <thead><tr>
                <th>{t('Measure', 'المقياس')}</th>
                {bundles.map((b) => <th key={b.organizationId}><button type="button" className={s.linkButton} onClick={() => onOpen(b.organizationId)} dir="auto">{b.name}</button></th>)}
              </tr></thead>
              <tbody>
                <tr><th scope="row">{t('Provider type', 'نوع المورد')}</th>{bundles.map((b) => <td key={b.organizationId}>{typeName(asText(b.records.identity[0]?.data.providerTypeSlug), locale, taxonomy)}</td>)}</tr>
                <tr><th scope="row">{t('Verification', 'التوثيق')}</th>{bundles.map((b) => <td key={b.organizationId}><Status value={b.state.verificationStatus} /></td>)}</tr>
                <tr><th scope="row">{t('Account status', 'حالة الحساب')}</th>{bundles.map((b) => <td key={b.organizationId}><Status value={b.state.accountStatus} /></td>)}</tr>
                {capacityFields.map((f) => (
                  <tr key={f.key}><th scope="row">{f[locale]}</th>{bundles.map((b) => <td key={b.organizationId} dir="auto">{valueText(b.records.capacity[0]?.data[f.key], f, locale, taxonomy)}</td>)}</tr>
                ))}
                <tr><th scope="row">{t('Capacity updated', 'تحديث الطاقة')}</th>{bundles.map((b) => {
                  const updated = b.records.capacity[0]?.updatedAt;
                  return <td key={b.organizationId}>{updated ? <>{formatDate(updated, locale)} <Status value={freshness(updated)} /></> : t('Not recorded', 'غير مسجل')}</td>;
                })}</tr>
                {availabilityFields.map((f) => (
                  <tr key={f.key}><th scope="row">{f[locale]}</th>{bundles.map((b) => <td key={b.organizationId} dir="auto">{valueText(b.records.availability[0]?.data[f.key], f, locale, taxonomy)}</td>)}</tr>
                ))}
                <tr><th scope="row">{t('Availability updated', 'تحديث التوفر')}</th>{bundles.map((b) => <td key={b.organizationId}>{formatDate(b.records.availability[0]?.updatedAt, locale)}</td>)}</tr>
                {attributes.map((attribute) => {
                  const f = fieldDef('capacity', `attributes.${attribute}`);
                  return <tr key={attribute}><th scope="row">{fieldName('capacity', `attributes.${attribute}`, locale)}</th>{bundles.map((b) => <td key={b.organizationId} dir="auto">{valueText(b.records.capacity[0]?.attributes[attribute], f, locale, taxonomy)}</td>)}</tr>;
                })}
              </tbody>
            </table>
          </div>
        );
      })() : null}
    </Section>
  );
}

type DetailTab = 'profile' | 'review' | 'account' | 'matching' | 'reviews' | 'history';

function ProviderInspector({ organizationId, taxonomy, onBack, onOpportunity, onChanged }: {
  organizationId: string;
  taxonomy: Taxonomy | null;
  onBack: () => void;
  onOpportunity: (id: string) => void;
  onChanged: () => void;
}) {
  const { call, t, locale } = useEco();
  const detail = useEcoData(() => call('getEcoOpsProvider', organizationId), [call, organizationId]);
  const [tab, setTab] = useState<DetailTab>('profile');
  const [correction, setCorrection] = useState<{ entity: EcoEntityKey; id: string; nonce: number } | null>(null);
  const [success, setSuccess] = useState('');

  async function refresh() {
    await detail.reload();
    onChanged();
  }
  async function saved(message: string) {
    setSuccess(message);
    await refresh();
  }

  const back = <div><button type="button" className={s.button} onClick={onBack}>{t('Back to providers', 'العودة إلى الموردين')}</button></div>;
  if (!detail.data) return <>{back}<LoadState loading={detail.loading} error={detail.error} retry={detail.reload} /></>;
  const d = detail.data;
  const b = d.bundle;

  return (
    <>
      {back}
      <LoadState error={detail.error} retry={detail.reload} />
      <Section title={<bdi>{b.name}</bdi>} actions={<button type="button" className={s.button} onClick={() => void detail.reload()}>{t('Refresh', 'تحديث')}</button>}>
        <dl className={s.details}>
          <div><dt>{t('Verification', 'التوثيق')}</dt><dd><Status value={b.state.verificationStatus} />{b.state.verificationReason ? <p className={s.prewrap} dir="auto">{b.state.verificationReason}</p> : null}</dd></div>
          <div><dt>{t('Account status', 'حالة الحساب')}</dt><dd><Status value={b.state.accountStatus} />{b.state.accountReason ? <p className={s.prewrap} dir="auto">{b.state.accountReason}</p> : null}</dd></div>
          <div><dt>{t('Listing', 'النشر')}</dt><dd><Status value={b.listingStatus} /></dd></div>
          <div><dt>{t('Profile completion and quality', 'اكتمال الملف وجودته')}</dt><dd>{d.quality.score}%</dd></div>
        </dl>
      </Section>
      <Feedback success={success} />
      <Tabs
        value={tab}
        onChange={(next) => { setTab(next); setSuccess(''); }}
        label={t('Provider details', 'تفاصيل المورد')}
        items={[
          { key: 'profile', label: t('Profile', 'الملف') },
          { key: 'review', label: t('Verification review', 'مراجعة التوثيق') },
          { key: 'account', label: t('Account and corrections', 'الحساب والتصحيحات') },
          { key: 'matching', label: t('Matching history', 'سجل المطابقة') },
          { key: 'reviews', label: t('Reviews', 'التقييمات') },
          { key: 'history', label: t('Provenance and audit', 'مصادر البيانات والتدقيق') }
        ]}
      />

      {tab === 'profile' || tab === 'review' ? (
        <ProviderRecords
          key={tab}
          detail={d}
          mode={tab}
          taxonomy={taxonomy}
          onCorrect={(entity, id) => {
            setCorrection({ entity, id, nonce: Date.now() });
            setTab('account');
          }}
          onSaved={() => saved(t('Review decision saved.', 'تم حفظ قرار المراجعة.'))}
        />
      ) : null}

      {tab === 'account' ? (
        <>
          <AccountControls detail={d} onSaved={saved} />
          <CorrectionForm key={correction?.nonce ?? 0} bundle={b} taxonomy={taxonomy} initial={correction} onSaved={() => saved(t('Correction saved and recorded in the audit history.', 'تم حفظ التصحيح وتسجيله في سجل التدقيق.'))} />
          <Clarifications detail={d} onSaved={() => saved(t('Clarification request sent.', 'تم إرسال طلب التوضيح.'))} />
        </>
      ) : null}

      {tab === 'matching' ? (
        <Section title={t('Matching history', 'سجل المطابقة')} description={t('Matching is calculated using rule-based criteria.', 'تُحسب المطابقة باستخدام معايير قائمة على قواعد محددة.')}>
          {d.matches.length ? (
            <div className={s.tableWrap}>
              <table>
                <thead><tr>
                  <th>{t('Opportunity', 'الفرصة')}</th><th>{t('Eligibility', 'الأهلية')}</th>
                  <th>{t('Score', 'النتيجة')}</th><th>{t('Date', 'التاريخ')}</th><th>{t('Explanation', 'التفسير')}</th>
                </tr></thead>
                <tbody>
                  {d.matches.map((m) => (
                    <tr key={m.id}>
                      <td><button type="button" className={s.linkButton} dir="auto" onClick={() => onOpportunity(m.opportunityId)}>{m.title}</button></td>
                      <td><Status value={m.eligibility} /></td>
                      <td>{m.score}</td>
                      <td>{dateTime(m.createdAt, locale)}</td>
                      <td><details><summary>{t('View explanation', 'عرض التفسير')}</summary><MatchExplanation value={m.evidence} /></details></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>{t('No matching history has been recorded for this provider.', 'لم يُسجّل سجل مطابقة لهذا المورد.')}</Empty>}
        </Section>
      ) : null}

      {tab === 'reviews' ? <ModerateReviews reviews={d.reviews} onSaved={() => saved(t('Moderation decision saved.', 'تم حفظ قرار الإشراف.'))} /> : null}
      {tab === 'history' ? <ProviderHistory detail={d} /> : null}
    </>
  );
}

function ProviderRecords({ detail, mode, taxonomy, onCorrect, onSaved }: {
  detail: ProviderDetail;
  mode: 'profile' | 'review';
  taxonomy: Taxonomy | null;
  onCorrect: (entity: EcoEntityKey, id: string) => void;
  onSaved: () => Promise<void>;
}) {
  const { t, locale } = useEco();
  const b = detail.bundle;
  const [selected, setSelected] = useState<ReviewTarget[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'flagged'>('all');
  const order: EcoEntityKey[] = mode === 'review'
    ? ['documents', 'experience', 'portfolio', 'capabilities', 'offerings', 'locations', 'testimonials']
    : ecoEntityKeys;

  function target(entity: EcoEntityKey, r: ProfileRecord): ReviewTarget {
    return { organizationId: b.organizationId, entity, id: r.id, label: `${entityName(entity, locale)}: ${recordName(entity, r, locale)}` };
  }
  const selectedKey = (x: { entity: string; id: string }) => `${x.entity}:${x.id}`;
  const selectedKeys = new Set(selected.map(selectedKey));

  function toggle(item: ReviewTarget) {
    setSelected((previous) => previous.some((p) => selectedKey(p) === selectedKey(item))
      ? previous.filter((p) => selectedKey(p) !== selectedKey(item))
      : [...previous, item]);
  }

  const attached = new Set<string>();
  for (const entity of ecoEntityKeys) for (const r of b.records[entity]) attached.add(`${entity}:${r.id}`);
  const otherFiles = b.files.filter((f) => !attached.has(`${f.entityType}:${f.entityId}`));

  return (
    <div className={s.stack}>
      {mode === 'review' ? (
        <Section title={t('Overall provider verification', 'توثيق المورد بشكل عام')} description={t('Verify at least one uploaded document before verifying the provider.', 'وثّق مستندًا واحدًا مرفوعًا على الأقل قبل توثيق المورد.')}>
          <ReviewControls
            targets={[{ organizationId: b.organizationId, entity: 'profile', id: b.organizationId, label: b.name }]}
            onDone={onSaved}
          />
        </Section>
      ) : null}

      {mode === 'review' ? (
        <div className={s.toolbar} style={{ marginBottom: 0 }}>
          <Field label={t('Show records', 'عرض السجلات')}>
            {(id) => (
              <select id={id} value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
                <option value="all">{t('All records', 'جميع السجلات')}</option>
                <option value="pending">{t('Awaiting review', 'بانتظار المراجعة')}</option>
                <option value="flagged">{t('Flagged records', 'السجلات التي عليها ملاحظات')}</option>
              </select>
            )}
          </Field>
        </div>
      ) : null}

      {selected.length ? (
        <Section title={t('Selected records', 'السجلات المحددة')}>
          <ReviewControls
            key={selected.map(selectedKey).join(',')}
            targets={selected}
            onClear={() => setSelected([])}
            onDone={async () => { setSelected([]); await onSaved(); }}
          />
        </Section>
      ) : null}

      {order.map((entity) => {
        const def = entityDef(entity);
        const records = b.records[entity].filter((r) => {
          if (filter === 'pending') return ['submitted', 'under_review', 'provider_reported'].includes(r.verificationStatus);
          if (filter === 'flagged') return r.flagged;
          return true;
        });
        return (
          <Section key={entity} title={`${def[locale]}${def.singleton ? '' : ` (${records.length})`}`}>
            {records.length ? (
              <ul className={s.rows}>
                {records.map((r) => {
                  const files = b.files.filter((f) => f.entityType === entity && f.entityId === r.id);
                  const fields = def.fields.filter((f) => hasValue(r.data[f.key]));
                  const attributes = Object.entries(r.attributes).filter(([, v]) => hasValue(v));
                  const legacy = Object.entries(r.meta).filter(([k, v]) => k.startsWith('legacy_') && v !== null && v !== '');
                  return (
                    <li key={r.id} className={s.row}>
                      <div className={s.rowHead}>
                        <div className={s.actions}>
                          {!def.singleton ? (
                            <input type="checkbox" checked={selectedKeys.has(selectedKey({ entity, id: r.id }))} onChange={() => toggle(target(entity, r))} aria-label={t(`Select ${recordName(entity, r, locale)}`, `تحديد ${recordName(entity, r, locale)}`)} />
                          ) : null}
                          <h3 dir="auto">{recordName(entity, r, locale)}</h3>
                        </div>
                        <div className={s.actions}>
                          {!def.singleton ? <Status value={r.verificationStatus} /> : null}
                          {r.flagged ? <Status value="flagged" /> : null}
                          <button type="button" className={s.button} onClick={() => onCorrect(entity, r.id)}>{t('Correct field', 'تصحيح حقل')}</button>
                        </div>
                      </div>
                      {fields.length || attributes.length ? (
                        <dl className={s.details} style={{ marginTop: 10 }}>
                          {fields.map((f) => {
                            const value = r.data[f.key];
                            return (
                              <div key={f.key} className={f.type === 'long' ? s.wide : undefined}>
                                <dt>{f[locale]}</dt>
                                <dd className={s.prewrap} dir="auto">
                                  {f.type === 'url' && typeof value === 'string' && safeHttpUrl(value)
                                    ? <a href={value} target="_blank" rel="noopener noreferrer">{value}</a>
                                    : f.type === 'offerings'
                                      ? asList(value).map((id) => asText(b.records.offerings.find((o) => o.id === id)?.data.title) || id).join(', ')
                                      : valueText(value, f, locale, taxonomy)}
                                </dd>
                              </div>
                            );
                          })}
                          {attributes.map(([key, value]) => {
                            const f = fieldDef(entity, `attributes.${key}`);
                            return <div key={key}><dt>{fieldName(entity, `attributes.${key}`, locale)}</dt><dd className={s.prewrap} dir="auto">{valueText(value, f, locale, taxonomy)}</dd></div>;
                          })}
                          {legacy.map(([key, value]) => <div key={key}><dt>{fieldName(entity, key.slice(7), locale)}</dt><dd dir="auto">{String(value)}</dd></div>)}
                        </dl>
                      ) : <p className={s.muted}>{t('No information has been recorded.', 'لم تُسجّل أي معلومات.')}</p>}

                      {r.verificationNote ? <div className={s.quote} dir="auto"><strong>{t('Review note', 'ملاحظة المراجعة')}: </strong>{r.verificationNote}</div> : null}
                      <div className={s.meta} style={{ marginTop: 10 }}>
                        {r.updatedAt ? <span>{t('Updated', 'آخر تحديث')} {formatDate(r.updatedAt, locale)}</span> : null}
                        {r.verifiedAt ? <span>{t('Reviewed', 'تاريخ المراجعة')} {formatDate(r.verifiedAt, locale)}</span> : null}
                        {r.meta.clientConfirmedAt ? <span>{t('Client confirmed', 'أكد العميل')} {formatDate(String(r.meta.clientConfirmedAt), locale)}</span> : null}
                      </div>
                      {files.length ? <FileList files={files} /> : entity === 'documents' ? <p className={s.hint} style={{ marginTop: 8 }}>{t('No file is attached to this document.', 'لا يوجد ملف مرفق بهذا المستند.')}</p> : null}
                    </li>
                  );
                })}
              </ul>
            ) : <Empty>{t('No records in this section.', 'لا توجد سجلات في هذا القسم.')}</Empty>}
          </Section>
        );
      })}

      {mode === 'profile' && otherFiles.length ? (
        <Section title={t('Other files', 'ملفات أخرى')}><FileList files={otherFiles} /></Section>
      ) : null}

      {mode === 'profile' && detail.quality.recommendations.length ? (
        <Section title={t('Profile quality findings', 'ملاحظات جودة الملف')}>
          <ul className={s.detailList}>
            {detail.quality.recommendations.map((r) => <li key={r.key}>{r[locale]}</li>)}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}

function FileList({ files }: { files: Bundle['files'] }) {
  const { locale } = useEco();
  return (
    <div className={s.tags}>
      {files.map((f) => (
        <span key={f.id} className={s.tag}>
          <a href={fileUrl(f.id)} target="_blank" rel="noopener noreferrer" dir="auto">{f.fileName}</a>
          {' · '}{textLabel(f.purpose, locale)}{' · '}{textLabel(f.visibility, locale)}
        </span>
      ))}
    </div>
  );
}

function AccountControls({ detail, onSaved }: { detail: ProviderDetail; onSaved: (message: string) => Promise<void> }) {
  const { call, t } = useEco();
  const action = useEcoAction();
  const current = detail.bundle.state.accountStatus;
  const [status, setStatus] = useState<'active' | 'restricted' | 'suspended' | ''>('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  return (
    <Section title={t('Account controls', 'التحكم في الحساب')}>
      <form className={s.form} onSubmit={async (e) => {
        e.preventDefault();
        if (!status || !confirmed) return;
        const result = await action.run(() => call('setEcoProviderAccount', detail.bundle.organizationId, status, reason.trim()), t('Account status updated.', 'تم تحديث حالة الحساب.'));
        if (result.ok) {
          setStatus('');
          setReason('');
          setConfirmed(false);
          await onSaved(t('Account status updated.', 'تم تحديث حالة الحساب.'));
        }
      }}>
        <div className={s.grid}>
          <Field label={t('Action', 'الإجراء')}>
            {(id) => (
              <select id={id} required value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setConfirmed(false); }}>
                <option value="">{t('Select an action', 'اختر إجراءً')}</option>
                {current !== 'restricted' ? <option value="restricted">{t('Restrict account', 'تقييد الحساب')}</option> : null}
                {current !== 'suspended' ? <option value="suspended">{t('Suspend account', 'إيقاف الحساب')}</option> : null}
                {current !== 'active' ? <option value="active">{t('Restore account', 'استعادة الحساب')}</option> : null}
              </select>
            )}
          </Field>
          <Field label={t('Reason', 'السبب')}>
            {(id) => <textarea id={id} dir="auto" required minLength={5} maxLength={2000} value={reason} onChange={(e) => { setReason(e.target.value); setConfirmed(false); }} />}
          </Field>
        </div>
        <label className={s.check}>
          <input type="checkbox" checked={confirmed} disabled={!status} onChange={(e) => setConfirmed(e.target.checked)} />
          <span>{t('I confirm this account status change.', 'أؤكد تغيير حالة الحساب هذا.')}</span>
        </label>
        <Feedback error={action.error} />
        <div><button type="submit" className={`${s.button} ${status === 'suspended' ? s.danger : s.primary}`} disabled={action.busy || !status || !confirmed || reason.trim().length < 5}>{action.busy ? t('Saving…', 'جارٍ الحفظ…') : t('Change account status', 'تغيير حالة الحساب')}</button></div>
      </form>
    </Section>
  );
}

function isListField(field: EcoField) {
  return ['list', 'urls', 'categories', 'offerings'].includes(field.type);
}

function CorrectionForm({ bundle, taxonomy, initial, onSaved }: {
  bundle: Bundle;
  taxonomy: Taxonomy | null;
  initial: { entity: EcoEntityKey; id: string } | null;
  onSaved: () => Promise<void>;
}) {
  const { call, t, locale } = useEco();
  const action = useEcoAction();
  const [entity, setEntity] = useState<EcoEntityKey>(initial?.entity ?? 'identity');
  const [recordId, setRecordId] = useState(initial?.id ?? bundle.records.identity[0]?.id ?? '');
  const [fieldKey, setFieldKey] = useState(entityDef(initial?.entity ?? 'identity').fields[0]?.key ?? '');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  const records = bundle.records[entity];
  const currentRecord = records.find((r) => r.id === recordId);
  const field = entityDef(entity).fields.find((f) => f.key === fieldKey);
  const current = field ? currentRecord?.data[field.key] : undefined;

  function reset(nextEntity: EcoEntityKey, nextRecord: string, nextField: string) {
    setEntity(nextEntity);
    setRecordId(nextRecord);
    setFieldKey(nextField);
    setValue('');
    setConfirmed(false);
    action.setError(null);
  }

  let options = field?.options?.map((o) => ({ value: o.value, label: o[locale] }));
  if (field?.key === 'providerTypeSlug') options = (taxonomy?.types ?? []).map((type) => ({ value: type.slug, label: typeName(type.slug, locale, taxonomy) }));
  if (field?.type === 'category') options = (taxonomy?.categories ?? []).map((c) => ({ value: c.slug, label: categoryName(c.slug, locale, taxonomy) }));
  if (field?.type === 'bool') options = [{ value: 'true', label: t('Yes', 'نعم') }, { value: 'false', label: t('No', 'لا') }];

  let multiple: Array<{ value: string; label: string }> | null = null;
  if (field?.type === 'categories') multiple = (taxonomy?.categories ?? []).map((c) => ({ value: c.slug, label: categoryName(c.slug, locale, taxonomy) }));
  if (field?.type === 'offerings') multiple = bundle.records.offerings.filter((o) => o.id !== recordId).map((o) => ({ value: o.id, label: asText(o.data.title) }));
  if (field?.key === 'secondaryTypes') multiple = (taxonomy?.types ?? []).map((type) => ({ value: type.slug, label: typeName(type.slug, locale, taxonomy) }));
  const selectedValues = value.split('\n').map((v) => v.trim()).filter(Boolean);

  return (
    <Section title={t('Correct provider information', 'تصحيح بيانات المورد')} description={t('Corrections are recorded in the audit history and return the corrected information to an unverified state.', 'تُسجّل التصحيحات في سجل التدقيق وتعود المعلومات المصححة إلى حالة غير موثقة.')}>
      <form className={s.form} onSubmit={async (e) => {
        e.preventDefault();
        if (!field || !currentRecord || !confirmed) return;
        let submitted: EcoValue;
        if (isListField(field)) submitted = selectedValues;
        else if (field.type === 'bool') submitted = value === '' ? null : value === 'true';
        else submitted = value.trim() === '' ? null : value.trim();
        const result = await action.run(() => call('correctEcoProviderField', {
          organizationId: bundle.organizationId,
          entity,
          id: currentRecord.id,
          field: field.key,
          value: submitted,
          reason: reason.trim()
        }), t('Correction saved.', 'تم حفظ التصحيح.'));
        if (result.ok) {
          setValue('');
          setReason('');
          setConfirmed(false);
          await onSaved();
        }
      }}>
        <div className={s.grid3}>
          <Field label={t('Profile section', 'قسم الملف')}>
            {(id) => (
              <select id={id} value={entity} onChange={(e) => {
                const next = e.target.value as EcoEntityKey;
                reset(next, bundle.records[next][0]?.id ?? '', entityDef(next).fields[0]?.key ?? '');
              }}>
                {ecoEntityKeys.map((key) => <option key={key} value={key}>{entityName(key, locale)}</option>)}
              </select>
            )}
          </Field>
          <Field label={t('Record', 'السجل')}>
            {(id) => (
              <select id={id} required value={recordId} onChange={(e) => reset(entity, e.target.value, fieldKey)}>
                {!records.length ? <option value="">{t('No records', 'لا توجد سجلات')}</option> : null}
                {records.map((r) => <option key={r.id} value={r.id}>{recordName(entity, r, locale)}</option>)}
              </select>
            )}
          </Field>
          <Field label={t('Field', 'الحقل')}>
            {(id) => (
              <select id={id} value={fieldKey} onChange={(e) => reset(entity, recordId, e.target.value)}>
                {entityDef(entity).fields.map((f) => <option key={f.key} value={f.key}>{f[locale]}</option>)}
              </select>
            )}
          </Field>
        </div>
        {currentRecord && field ? (
          <>
            <div>
              <div className={s.meta}>
                <strong>{t('Current value', 'القيمة الحالية')}</strong>
                <button type="button" className={s.linkButton} onClick={() => {
                  setValue(current === null || current === undefined ? '' : Array.isArray(current) ? current.join('\n') : String(current));
                  setConfirmed(false);
                }}>{t('Use current value', 'استخدام القيمة الحالية')}</button>
              </div>
              <p className={s.prewrap} dir="auto">{valueText(current, field, locale, taxonomy)}</p>
            </div>
            {multiple ? (
              <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
                <legend className={s.label}>{t('Corrected value', 'القيمة المصححة')}</legend>
                <div className={s.choices}>
                  {multiple.map((o) => (
                    <label key={o.value} className={s.check}>
                      <input type="checkbox" checked={selectedValues.includes(o.value)} onChange={(e) => {
                        setValue((e.target.checked ? [...selectedValues, o.value] : selectedValues.filter((v) => v !== o.value)).join('\n'));
                        setConfirmed(false);
                      }} />
                      {o.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : (
              <Field label={t('Corrected value', 'القيمة المصححة')} hint={isListField(field) ? t('Enter one item per line.', 'أدخل عنصرًا واحدًا في كل سطر.') : undefined}>
                {(id) => options ? (
                  <select id={id} value={value} onChange={(e) => { setValue(e.target.value); setConfirmed(false); }}>
                    <option value="">{t('Clear value', 'مسح القيمة')}</option>
                    {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : field.type === 'long' || isListField(field) ? (
                  <textarea id={id} dir="auto" value={value} maxLength={isListField(field) ? undefined : field.max ?? 4000} onChange={(e) => { setValue(e.target.value); setConfirmed(false); }} />
                ) : (
                  <input id={id} dir="auto" type={field.type === 'date' ? 'date' : 'text'} value={value} maxLength={field.max ?? 4000} onChange={(e) => { setValue(e.target.value); setConfirmed(false); }} />
                )}
              </Field>
            )}
            <Field label={t('Reason for correction', 'سبب التصحيح')}>
              {(id) => <textarea id={id} dir="auto" required minLength={5} maxLength={2000} value={reason} onChange={(e) => { setReason(e.target.value); setConfirmed(false); }} />}
            </Field>
            <label className={s.check}>
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              <span>{t('I confirm this correction.', 'أؤكد هذا التصحيح.')}</span>
            </label>
          </>
        ) : <Empty>{t('There are no records to correct in this section.', 'لا توجد سجلات لتصحيحها في هذا القسم.')}</Empty>}
        <Feedback error={action.error} />
        <div><button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || !confirmed || !currentRecord || reason.trim().length < 5}>{action.busy ? t('Saving…', 'جارٍ الحفظ…') : t('Save correction', 'حفظ التصحيح')}</button></div>
      </form>
    </Section>
  );
}

function Clarifications({ detail, onSaved }: { detail: ProviderDetail; onSaved: () => Promise<void> }) {
  const { call, t, locale } = useEco();
  const [question, setQuestion] = useState('');
  const action = useEcoAction();
  return (
    <Section title={t('Clarifications', 'طلبات التوضيح')}>
      <form className={s.form} onSubmit={async (e) => {
        e.preventDefault();
        const result = await action.run(() => call('requestEcoClarification', detail.bundle.organizationId, question.trim()), t('Clarification request sent.', 'تم إرسال طلب التوضيح.'));
        if (result.ok) {
          setQuestion('');
          await onSaved();
        }
      }}>
        <Field label={t('Question for the provider', 'سؤال للمورد')}>
          {(id) => <textarea id={id} dir="auto" required minLength={3} maxLength={2000} value={question} onChange={(e) => setQuestion(e.target.value)} />}
        </Field>
        <Feedback error={action.error} />
        <div><button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || question.trim().length < 3}>{action.busy ? t('Sending…', 'جارٍ الإرسال…') : t('Request clarification', 'طلب توضيح')}</button></div>
      </form>
      <div style={{ marginTop: 20 }}>
        {detail.clarifications.length ? (
          <ul className={s.rows}>
            {detail.clarifications.map((c) => (
              <li key={c.id} className={s.row}>
                <div className={s.rowHead}>
                  <p className={s.prewrap} dir="auto">{c.question}</p>
                  <span className={s.meta}><Status value={c.status} />{formatDate(c.createdAt, locale)}</span>
                </div>
                {c.response ? <div className={s.quote} dir="auto">{c.response}<div>{formatDate(c.respondedAt, locale)}</div></div> : null}
              </li>
            ))}
          </ul>
        ) : <Empty>{t('No clarification requests have been sent.', 'لم يتم إرسال طلبات توضيح.')}</Empty>}
      </div>
    </Section>
  );
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function MatchExplanation({ value }: { value: unknown }) {
  const { t, locale } = useEco();
  const raw = asObject(value);
  if (!raw.explanation || typeof raw.explanation !== 'object') {
    return value ? <Details value={value} /> : <span className={s.muted}>{t('No explanation was recorded.', 'لم يُسجّل تفسير.')}</span>;
  }
  const m = raw as unknown as IntelligenceMatch;
  const groups: Array<[string, string[] | undefined]> = [
    [t('Matched capabilities', 'القدرات المطابقة'), m.matchedCapabilities],
    [t('Verified facts', 'الحقائق الموثقة'), m.verifiedFacts],
    [t('Unverified claims', 'الادعاءات غير الموثقة'), m.unverifiedClaims],
    [t('Missing information', 'المعلومات الناقصة'), m.missingInformation],
    [t('Risks', 'المخاطر'), m.risks]
  ];
  return (
    <div className={s.stack} style={{ marginTop: 10, minWidth: 240 }}>
      <p>{m.explanation[locale] || m.explanation.en}</p>
      {m.constraints?.length ? (
        <ul className={s.detailList}>
          {m.constraints.map((c, i) => <li key={`${c.key}:${i}`}><Status value={c.status} /> {c[locale] || c.en}</li>)}
        </ul>
      ) : null}
      {groups.filter(([, list]) => Array.isArray(list) && list.length).map(([title, list]) => (
        <div key={title}><strong>{title}</strong><ul className={s.detailList}>{list!.map((item, i) => <li key={i} dir="auto">{item}</li>)}</ul></div>
      ))}
      {m.relevantExperience?.length ? (
        <div><strong>{t('Relevant experience', 'الخبرة ذات الصلة')}</strong><ul className={s.detailList}>{m.relevantExperience.map((e) => <li key={e.id} dir="auto">{e.title}</li>)}</ul></div>
      ) : null}
      {m.evidence?.length ? (
        <div>
          <strong>{t('Evidence', 'الأدلة')}</strong>
          <ul className={s.detailList}>
            {m.evidence.map((e, i) => <li key={`${e.id}:${i}`}><span dir="auto">{e.label}</span>{' — '}{e.verified ? t('Verified', 'موثّق') : t('Not verified', 'غير موثّق')}</li>)}
          </ul>
        </div>
      ) : null}
      {m.breakdown?.length ? (
        <table>
          <thead><tr><th>{t('Criterion', 'المعيار')}</th><th>{t('Score', 'النتيجة')}</th><th>{t('Weight', 'الوزن')}</th></tr></thead>
          <tbody>{m.breakdown.map((b) => <tr key={b.key}><td>{b[locale] || b.en}</td><td>{b.score}</td><td>{b.weight}</td></tr>)}</tbody>
        </table>
      ) : null}
      {m.algorithmVersion ? <p className={s.hint}>{t('Matching version', 'إصدار المطابقة')}: <bdi dir="ltr">{m.algorithmVersion}</bdi></p> : null}
    </div>
  );
}

type OpsReview = ProviderDetail['reviews'][number];

function ModerateReviews({ reviews, onSaved }: { reviews: OpsReview[]; onSaved: () => Promise<void> }) {
  const { t } = useEco();
  const grouped = new Map<string, { review: OpsReview; reports: Array<NonNullable<OpsReview['report']>> }>();
  for (const review of reviews) {
    const existing = grouped.get(review.id);
    if (existing) {
      if (review.report) existing.reports.push(review.report);
    } else {
      grouped.set(review.id, { review, reports: review.report ? [review.report] : [] });
    }
  }
  const list = [...grouped.values()].sort((a, b) =>
    Number(b.reports.some((r) => r.status === 'open')) - Number(a.reports.some((r) => r.status === 'open'))
  );
  return (
    <Section title={t('Review moderation', 'الإشراف على التقييمات')} description={t('Reviews with open reports are listed first.', 'تظهر أولًا التقييمات التي عليها بلاغات مفتوحة.')}>
      {list.length ? (
        <ul className={s.rows}>
          {list.map(({ review, reports }) => <ModerationItem key={review.id} review={review} reports={reports} onSaved={onSaved} />)}
        </ul>
      ) : <Empty>{t('This provider has no reviews.', 'لا توجد تقييمات لهذا المورد.')}</Empty>}
    </Section>
  );
}

function ModerationItem({ review, reports, onSaved }: {
  review: OpsReview;
  reports: Array<NonNullable<OpsReview['report']>>;
  onSaved: () => Promise<void>;
}) {
  const { call, t } = useEco();
  const [decision, setDecision] = useState<'published' | 'hidden' | 'removed'>(review.published ? 'hidden' : 'published');
  const [reason, setReason] = useState('');
  const action = useEcoAction();
  return (
    <li className={s.row}>
      <div className={s.rowHead}>
        <strong>{t(`${review.rating} out of 5`, `${review.rating} من 5`)}</strong>
        <Status value={review.published ? 'published' : 'hidden'} />
      </div>
      <p className={s.prewrap} dir="auto">{review.body}</p>
      {reports.length ? (
        <ul className={s.detailList} style={{ marginTop: 10 }}>
          {reports.map((r) => <li key={r.id}><Status value={r.status} /> <span dir="auto">{r.reason}</span></li>)}
        </ul>
      ) : null}
      <details className={s.disclosure} style={{ marginTop: 12 }} open={reports.some((r) => r.status === 'open')}>
        <summary>{t('Moderate review', 'الإشراف على التقييم')}</summary>
        <form className={s.form} onSubmit={async (e) => {
          e.preventDefault();
          const result = await action.run(() => call('moderateEcoReview', review.id, decision, reason.trim()), t('Moderation decision saved.', 'تم حفظ قرار الإشراف.'));
          if (result.ok) {
            setReason('');
            await onSaved();
          }
        }}>
          <div className={s.grid}>
            <Field label={t('Decision', 'القرار')}>
              {(id) => (
                <select id={id} value={decision} onChange={(e) => setDecision(e.target.value as typeof decision)}>
                  <option value="published">{t('Publish or keep published', 'نشر أو إبقاء المنشور')}</option>
                  <option value="hidden">{t('Hide', 'إخفاء')}</option>
                  <option value="removed">{t('Remove', 'إزالة')}</option>
                </select>
              )}
            </Field>
            <Field label={t('Reason', 'السبب')}>
              {(id) => <textarea id={id} dir="auto" required minLength={5} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />}
            </Field>
          </div>
          <Feedback error={action.error} />
          <div><button type="submit" className={`${s.button} ${decision === 'removed' ? s.danger : s.primary}`} disabled={action.busy || reason.trim().length < 5}>{action.busy ? t('Saving…', 'جارٍ الحفظ…') : t('Save moderation decision', 'حفظ قرار الإشراف')}</button></div>
        </form>
      </details>
    </li>
  );
}

const auditActions: Record<string, Pair> = {
  'operations.profile_inspected': ['Profile inspected by Operations', 'اطّلع فريق العمليات على الملف'],
  'review_decision.under_review': ['Marked under review', 'تم التحديد كقيد المراجعة'],
  'review_decision.verified': ['Verification approved', 'تم اعتماد التوثيق'],
  'review_decision.rejected': ['Verification rejected', 'تم رفض التوثيق'],
  'review_decision.requires_renewal': ['Renewal requested', 'تم طلب التجديد'],
  'review_decision.flag': ['Claim flagged', 'تم تسجيل ملاحظة على ادعاء'],
  'review_decision.unflag': ['Flag removed', 'تمت إزالة الملاحظة'],
  'account.active': ['Account restored', 'تمت استعادة الحساب'],
  'account.restricted': ['Account restricted', 'تم تقييد الحساب'],
  'account.suspended': ['Account suspended', 'تم إيقاف الحساب'],
  'clarification.requested': ['Clarification requested', 'تم طلب توضيح'],
  'clarification.answered': ['Clarification answered', 'تم الرد على طلب التوضيح'],
  'opportunity.invited': ['Invited to opportunity', 'تمت الدعوة إلى فرصة'],
  'billing.plan_created': ['Fee plan created', 'تم إنشاء خطة رسوم'],
  'billing.plan_activated': ['Fee plan activated', 'تم تفعيل خطة رسوم'],
  'billing.plan_deactivated': ['Fee plan deactivated', 'تم تعطيل خطة رسوم'],
  'billing.fee_confirmed': ['Fee confirmed', 'تم تأكيد الرسوم'],
  'organization.invitation_created': ['Team invitation created', 'تم إنشاء دعوة لعضو فريق'],
  'organization.member_joined': ['Team member joined', 'انضم عضو إلى الفريق'],
  'organization.invitation_canceled': ['Team invitation cancelled', 'تم إلغاء دعوة فريق'],
  'provider.registered': ['Provider registered', 'تم تسجيل المورد'],
  'ai.suggestion_applied': ['Assistant suggestion applied', 'تم تطبيق اقتراح المساعد'],
  'review.created': ['Review created', 'تم إنشاء تقييم'],
  'review.responded': ['Review response added', 'تمت إضافة رد على تقييم'],
  'review.reported': ['Review reported', 'تم الإبلاغ عن تقييم'],
  'review.published': ['Review published', 'تم نشر التقييم'],
  'review.hidden': ['Review hidden', 'تم إخفاء التقييم'],
  'review.removed': ['Review removed', 'تمت إزالة التقييم'],
  'record.updated': ['Record updated', 'تم تحديث السجل'],
  'record.created': ['Record created', 'تم إنشاء السجل'],
  'record.deleted': ['Record deleted', 'تم حذف السجل'],
  'record.corrected': ['Record corrected', 'تم تصحيح السجل'],
  'profile.published': ['Profile published', 'تم نشر الملف'],
  'profile.unpublished': ['Profile unpublished', 'تم إلغاء نشر الملف'],
  'verification.submitted': ['Verification submitted', 'تم تقديم طلب التوثيق'],
  'file.uploaded': ['File uploaded', 'تم رفع ملف'],
  'file.updated': ['File updated', 'تم تحديث الملف'],
  'file.deleted': ['File deleted', 'تم حذف الملف']
};

function ProviderHistory({ detail }: { detail: ProviderDetail }) {
  const { t, locale } = useEco();
  const [entity, setEntity] = useState('');
  const [source, setSource] = useState('');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(50);
  const [auditLimit, setAuditLimit] = useState(50);

  function reference(entityType: string, entityId: string) {
    if (!entityId) return '—';
    if (isEcoEntityKey(entityType)) {
      const r = detail.bundle.records[entityType].find((item) => item.id === entityId);
      if (r) return recordName(entityType, r, locale);
    }
    return entityId;
  }

  const provenance = detail.provenance.filter((p) => (!entity || p.entityType === entity) && (!source || p.source === source));
  const sources = [...new Set(detail.provenance.map((p) => p.source))];
  const audit = detail.history.filter((h) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [h.action, auditActions[h.action]?.join(' ') ?? '', h.actorName ?? '', h.reason, h.entityType, reference(h.entityType, h.entityId)]
      .join(' ').toLowerCase().includes(q);
  });

  return (
    <>
      <Section title={t('Field provenance', 'مصادر بيانات الحقول')}>
        <div className={s.toolbar}>
          <Field label={t('Profile section', 'قسم الملف')}>
            {(id) => <select id={id} value={entity} onChange={(e) => { setEntity(e.target.value); setLimit(50); }}>
              <option value="">{t('All sections', 'جميع الأقسام')}</option>
              {ecoEntityKeys.map((key) => <option key={key} value={key}>{entityName(key, locale)}</option>)}
            </select>}
          </Field>
          <Field label={t('Source', 'المصدر')}>
            {(id) => <select id={id} value={source} onChange={(e) => { setSource(e.target.value); setLimit(50); }}>
              <option value="">{t('All sources', 'جميع المصادر')}</option>
              {sources.map((item) => <option key={item} value={item}>{statusLabel(item, locale)}</option>)}
            </select>}
          </Field>
        </div>
        {provenance.length ? (
          <>
            <div className={s.tableWrap}>
              <table>
                <thead><tr>
                  <th>{t('Date', 'التاريخ')}</th><th>{t('Record', 'السجل')}</th><th>{t('Field', 'الحقل')}</th>
                  <th>{t('Source', 'المصدر')}</th><th>{t('Source reference', 'مرجع المصدر')}</th><th>{t('Confidence', 'درجة الثقة')}</th>
                </tr></thead>
                <tbody>
                  {provenance.slice(0, limit).map((p) => (
                    <tr key={p.id}>
                      <td>{dateTime(p.createdAt, locale)}</td>
                      <td>{entityName(p.entityType, locale)}<div className={s.muted} dir="auto">{reference(p.entityType, p.entityId)}</div></td>
                      <td>{fieldName(p.entityType, p.field, locale)}</td>
                      <td>{statusLabel(p.source, locale)}</td>
                      <td><span className={s.prewrap} dir="auto">{p.sourceRef || '—'}</span></td>
                      <td>{p.confidence === null ? '—' : `${p.confidence}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {provenance.length > limit ? <div style={{ marginTop: 12 }}><button type="button" className={s.button} onClick={() => setLimit((v) => v + 50)}>{t('Show more', 'عرض المزيد')}</button></div> : null}
          </>
        ) : <Empty>{t('No provenance records match these filters.', 'لا توجد سجلات لمصادر البيانات تطابق عوامل التصفية.')}</Empty>}
      </Section>

      <Section title={t('Audit history', 'سجل التدقيق')}>
        <div className={s.toolbar}>
          <Field label={t('Search audit history', 'البحث في سجل التدقيق')}>
            {(id) => <input id={id} type="search" value={query} onChange={(e) => { setQuery(e.target.value); setAuditLimit(50); }} />}
          </Field>
        </div>
        {audit.length ? (
          <>
            <div className={s.tableWrap}>
              <table>
                <thead><tr>
                  <th>{t('Date', 'التاريخ')}</th><th>{t('Action', 'الإجراء')}</th><th>{t('Performed by', 'نفّذه')}</th>
                  <th>{t('Record', 'السجل')}</th><th>{t('Reason and details', 'السبب والتفاصيل')}</th>
                </tr></thead>
                <tbody>
                  {audit.slice(0, auditLimit).map((h) => {
                    const details = asObject(h.details);
                    return (
                      <tr key={h.id}>
                        <td>{dateTime(h.createdAt, locale)}</td>
                        <td>{auditActions[h.action]?.[locale === 'ar' ? 1 : 0] ?? h.action.replace(/[._]/g, ' ')}</td>
                        <td><bdi>{h.actorName || (h.actorUserId ? h.actorUserId : t('System', 'النظام'))}</bdi></td>
                        <td>{h.entityType ? <>{entityName(h.entityType, locale)}<div className={s.muted} dir="auto">{reference(h.entityType, h.entityId)}</div></> : '—'}</td>
                        <td>
                          {h.reason ? <p className={s.prewrap} dir="auto">{h.reason}</p> : null}
                          {Object.keys(details).length ? <details><summary>{t('Details', 'التفاصيل')}</summary><Details value={details} /></details> : !h.reason ? '—' : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {audit.length > auditLimit ? <div style={{ marginTop: 12 }}><button type="button" className={s.button} onClick={() => setAuditLimit((v) => v + 50)}>{t('Show more', 'عرض المزيد')}</button></div> : null}
          </>
        ) : <Empty>{t('No audit events were found.', 'لم يتم العثور على أحداث تدقيق.')}</Empty>}
      </Section>
    </>
  );
}

function Opportunities({ opportunityId, taxonomy, onSelect, onProvider }: {
  opportunityId: string;
  taxonomy: Taxonomy | null;
  onSelect: (id: string) => void;
  onProvider: (id: string) => void;
}) {
  const { call, t, locale } = useEco();
  const list = useEcoData(() => call('listEcoOpsOpportunities'), [call]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');

  if (opportunityId) {
    return <OpportunityDetail key={opportunityId} opportunityId={opportunityId} taxonomy={taxonomy} onBack={() => onSelect('')} onProvider={onProvider} />;
  }
  const rows = (list.data ?? []).filter((o) =>
    (!status || o.status === status) &&
    (!query.trim() || `${o.title} ${o.category ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  );
  const statuses = [...new Set((list.data ?? []).map((o) => o.status))];
  return (
    <Section title={t('Opportunities', 'الفرص')} actions={<button type="button" className={s.button} onClick={() => void list.reload()}>{t('Refresh', 'تحديث')}</button>}>
      <div className={s.toolbar}>
        <Field label={t('Search opportunities', 'البحث عن الفرص')}>
          {(id) => <input id={id} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />}
        </Field>
        <Field label={t('Status', 'الحالة')}>
          {(id) => <select id={id} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t('All statuses', 'جميع الحالات')}</option>
            {statuses.map((item) => <option key={item} value={item}>{statusLabel(item, locale)}</option>)}
          </select>}
        </Field>
      </div>
      <LoadState loading={!list.data && list.loading} error={list.error} retry={list.reload} />
      {list.data ? (
        rows.length ? (
          <div className={s.tableWrap}>
            <table>
              <thead><tr>
                <th>{t('Opportunity', 'الفرصة')}</th><th>{t('Category', 'التصنيف')}</th>
                <th>{t('Status', 'الحالة')}</th><th>{t('Created', 'تاريخ الإنشاء')}</th>
              </tr></thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id}>
                    <td><button type="button" className={s.linkButton} dir="auto" onClick={() => onSelect(o.id)}>{o.title}</button></td>
                    <td>{categoryName(o.category, locale, taxonomy)}</td>
                    <td><Status value={o.status} /></td>
                    <td>{formatDate(o.createdAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>{t('No opportunities were found.', 'لم يتم العثور على فرص.')}</Empty>
      ) : null}
    </Section>
  );
}

function OpportunityDetail({ opportunityId, taxonomy, onBack, onProvider }: {
  opportunityId: string;
  taxonomy: Taxonomy | null;
  onBack: () => void;
  onProvider: (id: string) => void;
}) {
  const { call, t, locale } = useEco();
  const detail = useEcoData(() => call('getEcoOpsOpportunity', opportunityId), [call, opportunityId]);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const [eligibility, setEligibility] = useState('');
  const [historyProvider, setHistoryProvider] = useState('');
  const [success, setSuccess] = useState('');
  const [inviting, setInviting] = useState<string | null>(null);
  const action = useEcoAction();

  const back = <div><button type="button" className={s.button} onClick={onBack}>{t('Back to opportunities', 'العودة إلى الفرص')}</button></div>;
  if (!detail.data) return <>{back}<LoadState loading={detail.loading} error={detail.error} retry={detail.reload} /></>;
  const d = detail.data;
  const names = new Map([
    ...d.history.filter((h) => h.providerName).map((h) => [h.organizationId, h.providerName!] as [string, string]),
    ...d.providers.map((p) => [p.organizationId, p.name] as [string, string])
  ]);
  const providers = d.providers.filter((p) =>
    (!eligibility || p.match.eligibility === eligibility) &&
    (!query.trim() || p.name.toLowerCase().includes(query.trim().toLowerCase()))
  );
  const history = d.history.filter((h) => !historyProvider || h.organizationId === historyProvider);

  return (
    <>
      {back}
      <LoadState error={detail.error} retry={detail.reload} />
      <Feedback success={success} />
      <Section
        title={<bdi>{d.opportunity.title}</bdi>}
        actions={<>
          <Status value={d.opportunity.status} />
          <button type="button" className={s.button} onClick={() => void detail.reload()}>{t('Refresh', 'تحديث')}</button>
          <button type="button" className={`${s.button} ${s.primary}`} onClick={() => setEditing((v) => !v)}>
            {editing ? t('Close requirements editor', 'إغلاق محرر المتطلبات') : t('Edit requirements', 'تعديل المتطلبات')}
          </button>
        </>}
      >
        <p className={s.muted}>{t('Category', 'التصنيف')}: {categoryName(d.opportunity.category, locale, taxonomy)}</p>
        {editing ? (
          <div style={{ marginTop: 16 }}>
            <OpportunityRequirementsEditor
              opportunityId={opportunityId}
              initial={d.requirements}
              onSaved={() => {
                setEditing(false);
                setSuccess(t('Opportunity requirements saved.', 'تم حفظ متطلبات الفرصة.'));
                void detail.reload();
              }}
            />
          </div>
        ) : null}
      </Section>

      <Section title={t('Provider matching', 'مطابقة الموردين')} description={t('Matches are calculated using rule-based criteria. Ineligible providers cannot be invited.', 'تُحسب المطابقة باستخدام معايير قائمة على قواعد محددة. لا يمكن دعوة الموردين غير المؤهلين.')}>
        <div className={s.toolbar}>
          <Field label={t('Search providers', 'البحث عن الموردين')}>
            {(id) => <input id={id} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />}
          </Field>
          <Field label={t('Eligibility', 'الأهلية')}>
            {(id) => <select id={id} value={eligibility} onChange={(e) => setEligibility(e.target.value)}>
              <option value="">{t('All', 'الكل')}</option>
              {['eligible', 'potential', 'ineligible'].map((v) => <option key={v} value={v}>{statusLabel(v, locale)}</option>)}
            </select>}
          </Field>
        </div>
        <Feedback error={action.error} />
        {d.opportunity.status !== 'published' ? <p className={s.notice} style={{ marginBottom: 12 }}>{t('Providers can be invited only after the opportunity is published.', 'يمكن دعوة الموردين فقط بعد نشر الفرصة.')}</p> : null}
        {providers.length ? (
          <div className={s.tableWrap}>
            <table>
              <thead><tr>
                <th>{t('Provider', 'المورد')}</th><th>{t('Eligibility', 'الأهلية')}</th>
                <th>{t('Score', 'النتيجة')}</th><th>{t('Explanation', 'التفسير')}</th>
                <th>{t('Invitation', 'الدعوة')}</th>
              </tr></thead>
              <tbody>
                {providers.map((p) => (
                  <tr key={p.organizationId}>
                    <td><button type="button" className={s.linkButton} dir="auto" onClick={() => onProvider(p.organizationId)}>{p.name}</button></td>
                    <td><Status value={p.match.eligibility} /></td>
                    <td>{p.match.score}</td>
                    <td style={{ minWidth: 240 }}>
                      <p>{p.match.explanation[locale]}</p>
                      <details><summary>{t('Matching details', 'تفاصيل المطابقة')}</summary><MatchExplanation value={p.match} /></details>
                    </td>
                    <td>
                      {p.invitationStatus === 'invited' ? <span className={`${s.status} ${s.positive}`}>{textLabel('invited', locale)}</span> : (
                        <button
                          type="button"
                          className={s.button}
                          disabled={action.busy || d.opportunity.status !== 'published' || p.match.eligibility === 'ineligible'}
                          onClick={async () => {
                            setSuccess('');
                            setInviting(p.organizationId);
                            const result = await action.run(() => call('inviteEcoProvider', opportunityId, p.organizationId), t('Provider invited.', 'تمت دعوة المورد.'));
                            setInviting(null);
                            if (result.ok) {
                              setSuccess(t(`${p.name} was invited to this opportunity.`, `تمت دعوة ${p.name} إلى هذه الفرصة.`));
                              await detail.reload();
                            }
                          }}
                        >
                          {inviting === p.organizationId ? t('Inviting…', 'جارٍ إرسال الدعوة…') : t('Invite provider', 'دعوة المورد')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>{t('No providers match these filters.', 'لا يوجد موردون يطابقون عوامل التصفية هذه.')}</Empty>}
      </Section>

      <Section title={t('Matching history', 'سجل المطابقة')}>
        <div className={s.toolbar}>
          <Field label={t('Provider', 'المورد')}>
            {(id) => <select id={id} value={historyProvider} onChange={(e) => setHistoryProvider(e.target.value)}>
              <option value="">{t('All providers', 'جميع الموردين')}</option>
              {[...new Set(d.history.map((h) => h.organizationId))].map((id) => <option key={id} value={id}>{names.get(id) ?? id}</option>)}
            </select>}
          </Field>
        </div>
        {history.length ? (
          <div className={s.tableWrap}>
            <table>
              <thead><tr>
                <th>{t('Date', 'التاريخ')}</th><th>{t('Provider', 'المورد')}</th>
                <th>{t('Eligibility', 'الأهلية')}</th><th>{t('Score', 'النتيجة')}</th>
                <th>{t('Matching version', 'إصدار المطابقة')}</th><th>{t('Details', 'التفاصيل')}</th>
              </tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{dateTime(h.createdAt, locale)}</td>
                    <td dir="auto">{names.get(h.organizationId) ?? h.organizationId}</td>
                    <td><Status value={h.eligibility} /></td>
                    <td>{h.score}</td>
                    <td><bdi dir="ltr">{h.algorithmVersion}</bdi></td>
                    <td>
                      <details><summary>{t('Recorded explanation', 'التفسير المسجل')}</summary><MatchExplanation value={h.evidence} /></details>
                      <button type="button" className={s.linkButton} onClick={() => onProvider(h.organizationId)}>{t('Open provider history', 'فتح سجل المورد')}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>{t('No matching history has been recorded.', 'لم يُسجّل سجل مطابقة.')}</Empty>}
      </Section>

      <Section title={t('Opportunity questions', 'أسئلة الفرصة')}>
        {d.questions.length ? (
          <ul className={s.rows}>
            {d.questions.map((q) => (
              <li key={q.id} className={s.row}>
                <div className={s.rowHead}>
                  <strong><bdi>{names.get(q.organizationId) ?? q.organizationId}</bdi> · {textLabel(q.authorKind, locale)}</strong>
                  <span className={s.meta}>{dateTime(q.createdAt, locale)}</span>
                </div>
                <p className={s.prewrap} dir="auto">{q.body}</p>
              </li>
            ))}
          </ul>
        ) : <Empty>{t('No questions have been posted for this opportunity.', 'لم تُطرح أسئلة حول هذه الفرصة.')}</Empty>}
      </Section>
    </>
  );
}

function Mappings({ taxonomy, loading, reload }: { taxonomy: Taxonomy | null; loading: boolean; reload: () => Promise<void> }) {
  const { call, t, locale } = useEco();
  const [filter, setFilter] = useState('');
  const [category, setCategory] = useState('');
  const [capability, setCapability] = useState('');
  const [success, setSuccess] = useState('');
  const action = useEcoAction();

  if (!taxonomy) return <LoadState loading={loading} retry={reload} />;
  const rows = taxonomy.mappings.filter((m) => !filter || m.category === filter);
  return (
    <Section title={t('Category-to-capability mappings', 'ربط التصنيفات بالقدرات')} description={t('Mappings define the capabilities associated with each category.', 'تحدد هذه الروابط القدرات المرتبطة بكل تصنيف.')}>
      <form className={s.toolbar} onSubmit={async (e) => {
        e.preventDefault();
        setSuccess('');
        const result = await action.run(() => call('updateEcoCategoryMapping', { category, capability: capability.trim() }), t('Mapping saved.', 'تم حفظ الربط.'));
        if (result.ok) {
          setCapability('');
          setSuccess(t('Mapping saved.', 'تم حفظ الربط.'));
          await reload();
        }
      }}>
        <Field label={t('Category', 'التصنيف')}>
          {(id) => <select id={id} required value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{t('Select a category', 'اختر تصنيفًا')}</option>
            {taxonomy.categories.map((c) => <option key={c.slug} value={c.slug}>{categoryName(c.slug, locale, taxonomy)}</option>)}
          </select>}
        </Field>
        <Field label={t('Capability', 'القدرة')}>
          {(id) => <input id={id} dir="auto" required minLength={2} maxLength={80} value={capability} onChange={(e) => setCapability(e.target.value)} />}
        </Field>
        <button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || !category || capability.trim().length < 2}>{t('Add mapping', 'إضافة ربط')}</button>
      </form>
      <div className={s.stack} style={{ marginBottom: 16 }}>
        <Feedback error={action.error} success={success} />
      </div>
      <div className={s.toolbar}>
        <Field label={t('Filter by category', 'تصفية حسب التصنيف')}>
          {(id) => <select id={id} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">{t('All categories', 'جميع التصنيفات')}</option>
            {taxonomy.categories.map((c) => <option key={c.slug} value={c.slug}>{categoryName(c.slug, locale, taxonomy)}</option>)}
          </select>}
        </Field>
      </div>
      {rows.length ? (
        <div className={s.tableWrap}>
          <table>
            <thead><tr><th>{t('Category', 'التصنيف')}</th><th>{t('Capability', 'القدرة')}</th><th>{t('Actions', 'الإجراءات')}</th></tr></thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id}>
                  <td>{categoryName(m.category, locale, taxonomy)}</td>
                  <td dir="auto">{m.capability}</td>
                  <td>
                    <button type="button" className={`${s.button} ${s.danger}`} disabled={action.busy} onClick={async () => {
                      if (!window.confirm(t('Remove this category mapping?', 'هل تريد إزالة ربط التصنيف هذا؟'))) return;
                      setSuccess('');
                      const result = await action.run(() => call('updateEcoCategoryMapping', { category: m.category, capability: m.capability, removeId: m.id }), t('Mapping removed.', 'تمت إزالة الربط.'));
                      if (result.ok) {
                        setSuccess(t('Mapping removed.', 'تمت إزالة الربط.'));
                        await reload();
                      }
                    }}>{t('Remove', 'إزالة')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>{t('No category mappings were found.', 'لم يتم العثور على روابط للتصنيفات.')}</Empty>}
    </Section>
  );
}

type FeeModel = 'subscription' | 'qualified_access' | 'connection' | 'other' | 'hybrid';
type ComponentKind = 'qualified_access' | 'connection';

function feeModel(model: string, locale: EcoLocale) {
  const names: Record<string, Pair> = {
    subscription: ['Subscription', 'اشتراك'],
    qualified_access: ['Qualified opportunity access', 'الوصول إلى فرصة مؤهلة'],
    connection: ['Buyer connection', 'التواصل مع المشتري'],
    other: ['Other provider fee', 'رسوم مورد أخرى'],
    hybrid: ['Hybrid', 'مختلط']
  };
  return names[model]?.[locale === 'ar' ? 1 : 0] ?? model;
}

function componentsOf(value: unknown): Array<{ kind: string; amount: string }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const c = asObject(item);
    return typeof c.kind === 'string' && typeof c.amount === 'string' ? [{ kind: c.kind, amount: c.amount }] : [];
  });
}

function FeePlans({ taxonomy }: { taxonomy: Taxonomy | null }) {
  const { call, t, locale } = useEco();
  const plans = useEcoData(() => call('listEcoFeePlans'), [call]);
  const action = useEcoAction();
  const [name, setName] = useState('');
  const [model, setModel] = useState<FeeModel>('subscription');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('EGP');
  const [period, setPeriod] = useState<'' | 'monthly' | 'yearly'>('monthly');
  const [category, setCategory] = useState('');
  const [components, setComponents] = useState<Record<ComponentKind, { enabled: boolean; amount: string }>>({
    qualified_access: { enabled: false, amount: '' },
    connection: { enabled: false, amount: '' }
  });
  const [activating, setActivating] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [success, setSuccess] = useState('');
  const recurring = model === 'subscription' || model === 'hybrid';
  const moneyPattern = /^\d{1,10}(\.\d{1,2})?$/;

  async function create() {
    setSuccess('');
    const result = await action.run(async () => {
      if (!moneyPattern.test(amount.trim())) throw new EcoClientError(t('Enter a valid amount with up to two decimals.', 'أدخل مبلغًا صالحًا بمنزلتين عشريتين كحد أقصى.'));
      const extra = model === 'hybrid'
        ? (Object.keys(components) as ComponentKind[]).filter((kind) => components[kind].enabled).map((kind) => ({ kind, amount: components[kind].amount.trim() }))
        : [];
      if (model === 'hybrid' && !extra.length) throw new EcoClientError(t('Add at least one additional fee component to a hybrid plan.', 'أضف عنصر رسوم إضافيًا واحدًا على الأقل للخطة المختلطة.'));
      if (extra.some((c) => !moneyPattern.test(c.amount))) throw new EcoClientError(t('Enter a valid amount for each additional fee.', 'أدخل مبلغًا صالحًا لكل رسوم إضافية.'));
      return call('createEcoFeePlan', {
        name: name.trim(),
        model,
        amount: amount.trim(),
        currency: currency.trim().toUpperCase(),
        billingPeriod: recurring ? period : '',
        categorySlug: category || null,
        components: extra
      });
    }, t('Disabled fee plan created.', 'تم إنشاء خطة رسوم معطلة.'));
    if (result.ok) {
      setName('');
      setAmount('');
      setComponents({
        qualified_access: { enabled: false, amount: '' },
        connection: { enabled: false, amount: '' }
      });
      setSuccess(t('Fee plan created in a disabled state. Activate it separately when approved.', 'تم إنشاء خطة الرسوم في حالة معطلة. فعّلها بشكل منفصل عند اعتمادها.'));
      await plans.reload();
    }
  }

  async function setActive(id: string, active: boolean) {
    setSuccess('');
    const result = await action.run(() => call('setEcoFeePlanActive', id, active, active ? confirmed : false),
      active ? t('Fee plan activated.', 'تم تفعيل خطة الرسوم.') : t('Fee plan deactivated.', 'تم تعطيل خطة الرسوم.'));
    if (result.ok) {
      setActivating(null);
      setConfirmed(false);
      setSuccess(active ? t('Fee plan activated.', 'تم تفعيل خطة الرسوم.') : t('Fee plan deactivated.', 'تم تعطيل خطة الرسوم.'));
      await plans.reload();
    }
  }

  const activatingPlan = plans.data?.find((p) => p.id === activating);

  return (
    <>
      <div className={s.notice}>
        {t('These plans configure provider fees only. Buyer fees and project budgets are managed separately. New plans are disabled until explicitly activated.', 'تضبط هذه الخطط رسوم الموردين فقط. تُدار رسوم المشترين وميزانيات المشروعات بشكل منفصل. تكون الخطط الجديدة معطلة حتى يتم تفعيلها صراحةً.')}
      </div>
      <Section title={t('Provider fee plans', 'خطط رسوم الموردين')} actions={<button type="button" className={s.button} onClick={() => void plans.reload()}>{t('Refresh', 'تحديث')}</button>}>
        <div className={s.stack}>
          <LoadState loading={!plans.data && plans.loading} error={plans.error} retry={plans.reload} />
          <Feedback error={action.error} success={success} />
          {activatingPlan ? (
            <div className={`${s.form} ${s.editor}`}>
              <h3>{t('Activate provider fee plan', 'تفعيل خطة رسوم المورد')}</h3>
              <p><bdi>{activatingPlan.name}</bdi> — <bdi dir="ltr">{activatingPlan.amount} {activatingPlan.currency}</bdi></p>
              {componentsOf(activatingPlan.components).map((c, i) => (
                <p key={i}>{feeModel(c.kind, locale)}: <bdi dir="ltr">{c.amount} {activatingPlan.currency}</bdi></p>
              ))}
              <label className={s.check}>
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                <span>{t('I explicitly approve activating this fee for providers.', 'أوافق صراحةً على تفعيل هذه الرسوم للموردين.')}</span>
              </label>
              <div className={s.actions}>
                <button type="button" className={`${s.button} ${s.primary}`} disabled={!confirmed || action.busy} onClick={() => void setActive(activatingPlan.id, true)}>{t('Activate plan', 'تفعيل الخطة')}</button>
                <button type="button" className={s.button} disabled={action.busy} onClick={() => { setActivating(null); setConfirmed(false); }}>{t('Cancel', 'إلغاء')}</button>
              </div>
            </div>
          ) : null}
          {plans.data ? (
            plans.data.length ? (
              <div className={s.tableWrap}>
                <table>
                  <thead><tr>
                    <th>{t('Plan', 'الخطة')}</th><th>{t('Type', 'النوع')}</th><th>{t('Amount', 'المبلغ')}</th>
                    <th>{t('Category', 'التصنيف')}</th><th>{t('Status', 'الحالة')}</th><th>{t('Actions', 'الإجراءات')}</th>
                  </tr></thead>
                  <tbody>
                    {plans.data.map((p) => (
                      <tr key={p.id}>
                        <td dir="auto"><strong>{p.name}</strong></td>
                        <td>{feeModel(p.model, locale)}{p.billingPeriod ? <div className={s.muted}>{p.billingPeriod === 'yearly' ? t('Yearly', 'سنويًا') : t('Monthly', 'شهريًا')}</div> : null}</td>
                        <td>
                          <bdi dir="ltr">{p.amount} {p.currency}</bdi>
                          {componentsOf(p.components).map((c, i) => <div key={i} className={s.hint}>{feeModel(c.kind, locale)}: <bdi dir="ltr">{c.amount} {p.currency}</bdi></div>)}
                        </td>
                        <td>{p.categorySlug ? categoryName(p.categorySlug, locale, taxonomy) : t('All categories', 'جميع التصنيفات')}</td>
                        <td>
                          {p.active ? <Status value="active" /> : <span className={s.status}>{t('Disabled', 'معطلة')}</span>}
                          {p.approvedAt ? <div className={s.hint}>{t('Approved', 'تاريخ الاعتماد')} {formatDate(p.approvedAt, locale)}</div> : null}
                        </td>
                        <td>
                          {p.active
                            ? <button type="button" className={s.button} disabled={action.busy} onClick={() => void setActive(p.id, false)}>{t('Deactivate', 'تعطيل')}</button>
                            : <button type="button" className={s.button} disabled={action.busy} onClick={() => { setActivating(p.id); setConfirmed(false); setSuccess(''); }}>{t('Activate', 'تفعيل')}</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <Empty>{t('No provider fee plans have been configured.', 'لم يتم إعداد خطط رسوم للموردين.')}</Empty>
          ) : null}
        </div>
      </Section>

      <Section title={t('Create a provider fee plan', 'إنشاء خطة رسوم للمورد')} description={t('The new plan will be saved as disabled.', 'سيتم حفظ الخطة الجديدة كخطة معطلة.')}>
        <form className={s.form} onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <div className={s.grid}>
            <Field label={t('Plan name', 'اسم الخطة')}>
              {(id) => <input id={id} dir="auto" required minLength={3} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}
            </Field>
            <Field label={t('Fee model', 'نموذج الرسوم')}>
              {(id) => <select id={id} value={model} onChange={(e) => {
                const next = e.target.value as FeeModel;
                setModel(next);
                setPeriod(next === 'subscription' || next === 'hybrid' ? (period || 'monthly') : '');
              }}>
                {(['subscription', 'qualified_access', 'connection', 'hybrid', 'other'] as FeeModel[]).map((m) => <option key={m} value={m}>{feeModel(m, locale)}</option>)}
              </select>}
            </Field>
          </div>
          <div className={s.grid3}>
            <Field label={t('Amount', 'المبلغ')}>
              {(id) => <input id={id} dir="ltr" inputMode="decimal" required pattern="[0-9]{1,10}(\.[0-9]{1,2})?" value={amount} onChange={(e) => setAmount(e.target.value)} />}
            </Field>
            <Field label={t('Currency', 'العملة')}>
              {(id) => <input id={id} dir="ltr" required minLength={3} maxLength={3} pattern="[A-Za-z]{3}" value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />}
            </Field>
            <Field label={t('Category', 'التصنيف')}>
              {(id) => <select id={id} value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">{t('All categories', 'جميع التصنيفات')}</option>
                {(taxonomy?.categories ?? []).map((c) => <option key={c.slug} value={c.slug}>{categoryName(c.slug, locale, taxonomy)}</option>)}
              </select>}
            </Field>
          </div>
          {recurring ? (
            <Field label={t('Billing period', 'فترة الفوترة')}>
              {(id) => <select id={id} required value={period} onChange={(e) => setPeriod(e.target.value as typeof period)}>
                <option value="monthly">{t('Monthly', 'شهريًا')}</option>
                <option value="yearly">{t('Yearly', 'سنويًا')}</option>
              </select>}
            </Field>
          ) : null}
          {model === 'hybrid' ? (
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className={s.label}>{t('Additional per-opportunity fees', 'رسوم إضافية لكل فرصة')}</legend>
              <div className={s.grid}>
                {(Object.keys(components) as ComponentKind[]).map((kind) => (
                  <div key={kind} className={s.stack} style={{ gap: 8 }}>
                    <label className={s.check}>
                      <input type="checkbox" checked={components[kind].enabled} onChange={(e) => setComponents({ ...components, [kind]: { ...components[kind], enabled: e.target.checked } })} />
                      {feeModel(kind, locale)}
                    </label>
                    {components[kind].enabled ? (
                      <Field label={`${feeModel(kind, locale)} (${currency})`}>
                        {(id) => <input id={id} dir="ltr" inputMode="decimal" required pattern="[0-9]{1,10}(\.[0-9]{1,2})?" value={components[kind].amount} onChange={(e) => setComponents({ ...components, [kind]: { ...components[kind], amount: e.target.value } })} />}
                      </Field>
                    ) : null}
                  </div>
                ))}
              </div>
            </fieldset>
          ) : null}
          <div><button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy}>{action.busy ? t('Saving…', 'جارٍ الحفظ…') : t('Create disabled plan', 'إنشاء خطة معطلة')}</button></div>
        </form>
      </Section>
    </>
  );
}
