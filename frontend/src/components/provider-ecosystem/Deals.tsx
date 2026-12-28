'use client';

import { useMemo, useState } from 'react';
import {
  Empty, LoadState, Section, Status, formatDate, styles as s, useEco, useEcoData,
  type EcoResult
} from './common';
import {
  Check, CommercialStatus, Field, Money, SelectField, label, useAccount
} from './commercial-common';

type DealRow = EcoResult<'listEcoDeals'>[number];

export function Deals() {
  const { t, call, href, locale, organizationId } = useEco();
  const data = useEcoData(() => call('listEcoDeals'), [organizationId]);
  const account = useAccount();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [opportunity, setOpportunity] = useState('');
  const [comparisonId, setComparisonId] = useState('');
  const [excluded, setExcluded] = useState<string[]>([]);

  const deals = useMemo(() => data.data ?? [], [data.data]);
  const opportunities = useMemo(() => {
    const map = new Map<string, { id: string; title: string; count: number }>();
    for (const d of deals) {
      const existing = map.get(d.opportunityId);
      if (existing) existing.count += 1;
      else map.set(d.opportunityId, { id: d.opportunityId, title: d.opportunityTitle, count: 1 });
    }
    return [...map.values()];
  }, [deals]);

  const kind = account.data?.organizations.find((o) => o.id === organizationId)?.kind;
  const filtered = deals.filter((d) => {
    if (status && d.status !== status) return false;
    if (opportunity && d.opportunityId !== opportunity) return false;
    const q = query.trim().toLocaleLowerCase();
    return !q || [d.title, d.summary, d.opportunityTitle, d.providerName].join(' ').toLocaleLowerCase().includes(q);
  });
  const statuses = [...new Set(deals.map((d) => d.status))];
  const comparable = opportunities.filter((o) => o.count > 0);
  const activeComparison = comparable.find((o) => o.id === comparisonId)
    ?? comparable.find((o) => o.id === opportunity)
    ?? comparable.find((o) => o.count > 1)
    ?? comparable[0];
  const group = activeComparison ? deals.filter((d) => d.opportunityId === activeComparison.id) : [];
  const compared = group.filter((d) => !excluded.includes(d.id));
  const mixedCurrencies = new Set(compared.map((d) => d.currency)).size > 1;

  function leadTime(d: DealRow) {
    const match = /^(\d+) days$/.exec(d.deliveryTimeline);
    return match ? `${match[1]} ${t('days', 'يوم')}` : d.deliveryTimeline || '—';
  }

  return (
    <div className={s.stack}>
      <LoadState loading={data.loading && !data.data} error={data.error} retry={data.reload} />
      {data.data ? (
        <>
          <Section
            title={t('Proposals and deals', 'العروض والصفقات')}
            description={kind === 'customer'
              ? t('Proposals appear here after Blinkera Operations shortlists them.', 'تظهر العروض هنا بعد أن يدرجها فريق عمليات Blinkera في القائمة المختصرة.')
              : kind === 'platform' || !kind
                ? t('Review proposals and follow negotiations and agreements.', 'راجع العروض وتابع المفاوضات والاتفاقيات.')
                : t('Manage your proposals, negotiations, and agreements.', 'أدر عروضك ومفاوضاتك واتفاقياتك.')}
            actions={<button type="button" className={s.button} disabled={data.loading} onClick={() => void data.reload()}>
              {data.loading ? t('Refreshing…', 'جارٍ التحديث…') : t('Refresh', 'تحديث')}
            </button>}
          >
            <div className={s.toolbar}>
              <Field label={t('Search', 'بحث')} value={query} onChange={setQuery}
                placeholder={t('Proposal, opportunity, or provider', 'العرض أو الفرصة أو المورد')} />
              <SelectField label={t('Opportunity', 'الفرصة')} value={opportunity} onChange={(v) => {
                setOpportunity(v);
                if (v) { setComparisonId(v); setExcluded([]); }
              }}>
                <option value="">{t('All opportunities', 'جميع الفرص')}</option>
                {opportunities.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
              </SelectField>
              <SelectField label={t('Status', 'الحالة')} value={status} onChange={setStatus}>
                <option value="">{t('All statuses', 'جميع الحالات')}</option>
                {statuses.map((v) => <option key={v} value={v}>{label(v, locale)}</option>)}
              </SelectField>
            </div>
            {filtered.length ? (
              <ul className={s.rows}>
                {filtered.map((d) => (
                  <li className={s.row} key={d.id}>
                    <div className={s.rowHead}>
                      <div>
                        <h3><a href={href(`/provider-deals/${d.id}`)} dir="auto">{d.title || d.opportunityTitle}</a></h3>
                        <div className={s.meta} style={{ marginTop: 4 }}>
                          <span dir="auto">{d.opportunityTitle}</span>
                          <span dir="auto">{d.providerName}</span>
                          <span>{t('Version', 'الإصدار')} {d.version}</span>
                          <span>{t('Updated', 'آخر تحديث')} {formatDate(d.updatedAt, locale)}</span>
                        </div>
                      </div>
                      <CommercialStatus value={d.status} />
                    </div>
                    <div className={s.rowHead} style={{ marginTop: 10, marginBottom: 0 }}>
                      <div className={s.meta}>
                        <strong><Money amount={d.total} currency={d.currency} /></strong>
                        <span>{t('Lead time', 'مدة التنفيذ')}: {leadTime(d)}</span>
                        <span>{t('Negotiation', 'التفاوض')}: {d.negotiationStatus ? label(d.negotiationStatus, locale) : t('Not started', 'لم يبدأ')}</span>
                        {d.agreement ? (
                          <span>{t('Agreement', 'الاتفاقية')}: {d.agreement.completedAt ? label('completed', locale) : label(d.agreement.status, locale)}</span>
                        ) : null}
                      </div>
                      <div className={s.actions}>
                        <button type="button" className={s.button} onClick={() => {
                          setComparisonId(d.opportunityId);
                          setExcluded([]);
                          document.getElementById('proposal-comparison')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
                        }}>{t('Compare', 'مقارنة')}</button>
                        <a className={`${s.button} ${s.primary}`} href={href(`/provider-deals/${d.id}`)}>{t('Open deal', 'فتح الصفقة')}</a>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>
                {deals.length
                  ? t('No deals match your filters.', 'لا توجد صفقات تطابق عوامل التصفية.')
                  : kind === 'customer'
                    ? t('No shortlisted proposals yet.', 'لا توجد عروض في القائمة المختصرة بعد.')
                    : t('No proposals yet.', 'لا توجد عروض بعد.')}
              </Empty>
            )}
          </Section>

          {activeComparison ? (
            <Section
              id="proposal-comparison"
              title={t('Compare proposals', 'مقارنة العروض')}
              description={t('Compare proposals for the same opportunity. Scores are calculated by the rule-based matching algorithm.', 'قارن العروض الخاصة بالفرصة نفسها. تُحسب النتائج بواسطة خوارزمية المطابقة القائمة على القواعد.')}
            >
              <div className={s.stack}>
                <SelectField label={t('Opportunity', 'الفرصة')} value={activeComparison.id}
                  onChange={(v) => { setComparisonId(v); setExcluded([]); }}>
                  {comparable.map((o) => (
                    <option key={o.id} value={o.id}>{o.title} ({o.count})</option>
                  ))}
                </SelectField>
                <div className={s.actions}>
                  {group.map((d) => (
                    <Check key={d.id} checked={!excluded.includes(d.id)} onChange={(checked) =>
                      setExcluded((prev) => checked ? prev.filter((id) => id !== d.id) : [...prev, d.id])}>
                      <span dir="auto">{d.providerName} — {d.title}</span>
                    </Check>
                  ))}
                </div>
                {group.length === 1 ? (
                  <p className={s.muted}>{t('Only one proposal is available for this opportunity.', 'يتوفر عرض واحد فقط لهذه الفرصة.')}</p>
                ) : null}
                {mixedCurrencies ? (
                  <p className={s.notice}>{t('These proposals use different currencies. Prices are shown in their original currencies.', 'تستخدم هذه العروض عملات مختلفة. تُعرض الأسعار بعملاتها الأصلية.')}</p>
                ) : null}
                {compared.length ? (
                  <div className={s.tableWrap}>
                    <table style={{ minWidth: 160 + compared.length * 210 }}>
                      <thead>
                        <tr>
                          <th scope="col">{t('Criterion', 'المعيار')}</th>
                          {compared.map((d) => (
                            <th scope="col" key={d.id} style={{ whiteSpace: 'normal' }}>
                              <a href={href(`/provider-deals/${d.id}`)} dir="auto">{d.providerName}</a>
                              <div className={s.hint} dir="auto">{d.title}</div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <th scope="row">{t('Price', 'السعر')}</th>
                          {compared.map((d) => <td key={d.id}><strong><Money amount={d.total} currency={d.currency} /></strong></td>)}
                        </tr>
                        <tr>
                          <th scope="row">{t('Quality', 'الجودة')}</th>
                          {compared.map((d) => <td key={d.id}>{d.comparison.quality}/100</td>)}
                        </tr>
                        <tr>
                          <th scope="row">{t('Experience', 'الخبرة')}</th>
                          {compared.map((d) => <td key={d.id}>{d.comparison.experience}/100</td>)}
                        </tr>
                        <tr>
                          <th scope="row">{t('Capacity', 'الطاقة التشغيلية')}</th>
                          {compared.map((d) => <td key={d.id}>{d.comparison.capacity}/100</td>)}
                        </tr>
                        <tr>
                          <th scope="row">{t('Lead time', 'مدة التنفيذ')}</th>
                          {compared.map((d) => <td key={d.id}>{leadTime(d)}</td>)}
                        </tr>
                        <tr>
                          <th scope="row">{t('Compliance', 'الامتثال')}</th>
                          {compared.map((d) => (
                            <td key={d.id}>
                              <div className={s.stack} style={{ gap: 6 }}>
                                <div><Status value={d.comparison.eligibility} /></div>
                                <div>{d.comparison.verified ? t('Verified provider', 'مورد موثّق') : t('Provider verification incomplete', 'التحقق من المورد غير مكتمل')}</div>
                                {d.comparison.compliance.length ? (
                                  <ul className={s.detailList}>
                                    {d.comparison.compliance.map((c, i) => (
                                      <li key={i}><Status value={c.status} /> <span dir="auto">{locale === 'ar' ? c.ar : c.en}</span></li>
                                    ))}
                                  </ul>
                                ) : <span className={s.muted}>{t('No specific certification or specification checks.', 'لا توجد متطلبات محددة للشهادات أو المواصفات.')}</span>}
                              </div>
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <th scope="row">{t('Overall fit', 'الملاءمة الإجمالية')}</th>
                          {compared.map((d) => <td key={d.id}><strong>{d.comparison.fit}/100</strong></td>)}
                        </tr>
                        <tr>
                          <th scope="row">{t('Warranty', 'الضمان')}</th>
                          {compared.map((d) => <td key={d.id}><span className={s.prewrap} dir="auto">{d.warranty || '—'}</span></td>)}
                        </tr>
                        <tr>
                          <th scope="row">{t('Payment terms', 'شروط الدفع')}</th>
                          {compared.map((d) => <td key={d.id}><span className={s.prewrap} dir="auto">{d.paymentTerms || '—'}</span></td>)}
                        </tr>
                        <tr>
                          <th scope="row">{t('Valid until', 'صالح حتى')}</th>
                          {compared.map((d) => <td key={d.id}>{formatDate(d.validUntil?.slice(0, 10), locale)}</td>)}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : <Empty>{t('Select at least one proposal to compare.', 'اختر عرضًا واحدًا على الأقل للمقارنة.')}</Empty>}
              </div>
            </Section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
