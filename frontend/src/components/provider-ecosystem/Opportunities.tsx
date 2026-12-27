'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  Empty, LoadState, Section, Status, errorText, formatDate, styles as s,
  useEco, useEcoAction, useEcoData
} from './common';
import {
  ActionError, Check, Clarifications, CommercialStatus, Facts, Field, Items, Money,
  ProviderFees, SelectField, Text, dateTime, label, trimDecimal, type Opportunity
} from './commercial-common';
import { ProposalEditor } from './ProposalEditor';

const tabs = ['recommended', 'new', 'saved', 'applied', 'invited', 'closed', 'expired', 'dismissed'] as const;
type Tab = typeof tabs[number];

function LazyDetails({ title, children }: { title: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details className={s.disclosure} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {open ? children : null}
    </details>
  );
}

export function MatchDetails({ match }: { match: Opportunity['match'] }) {
  const { t, locale } = useEco();
  const translate = (text: string) => {
    if (locale !== 'ar') return text;
    const constraint = match.constraints.find((c) => c.en === text);
    if (constraint) return constraint.ar;
    const risks: Record<string, string> = {
      'Current availability has not been reported.': 'لم يتم الإبلاغ عن التوفر الحالي.',
      'Availability information is outdated.': 'معلومات التوفر قديمة.',
      'Capacity is provider-reported and has not been independently verified.': 'الطاقة التشغيلية مصرّح بها من المورد ولم يتم التحقق منها بشكل مستقل.',
      'Capacity information is outdated.': 'معلومات الطاقة التشغيلية قديمة.',
      'Provider verification has not been completed.': 'لم يكتمل التحقق من المورد.',
      'Operations has flagged some provider information.': 'أشار فريق العمليات إلى ملاحظات على بعض معلومات المورد.',
      'Confidential project': 'مشروع سري'
    };
    return risks[text] ?? text;
  };
  const group = (title: string, values: string[]) => (
    <div>
      <h4>{title}</h4>
      {values.length ? (
        <ul className={s.detailList} style={{ marginTop: 6 }}>
          {values.map((v, i) => <li key={i} dir="auto">{translate(v)}</li>)}
        </ul>
      ) : <p className={s.muted}>{t('None reported.', 'لا توجد بيانات.')}</p>}
    </div>
  );
  return (
    <div className={s.stack}>
      <p>{locale === 'ar' ? match.explanation.ar : match.explanation.en}</p>
      <div className={s.grid}>
        {group(t('Matched capabilities', 'القدرات المتطابقة'), match.matchedCapabilities)}
        <div>
          <h4>{t('Relevant work history', 'سجل الأعمال المرتبط')}</h4>
          {match.relevantExperience.length ? (
            <ul className={s.detailList} style={{ marginTop: 6 }}>
              {match.relevantExperience.map((e) => (
                <li key={e.id}><span dir="auto">{translate(e.title)}</span> — {e.score}/100</li>
              ))}
            </ul>
          ) : <p className={s.muted}>{t('No relevant work history reported.', 'لا يوجد سجل أعمال مرتبط.')}</p>}
        </div>
        <div>
          <h4>{t('Evidence', 'الأدلة')}</h4>
          {match.evidence.length ? (
            <ul className={s.detailList} style={{ marginTop: 6 }}>
              {match.evidence.map((e, i) => (
                <li key={`${e.type}:${e.id}:${i}`}>
                  <span dir="auto">{translate(e.label)}</span>{' '}
                  <span className={s.muted}>({label(e.type, locale)})</span>{' '}
                  <span className={`${s.status} ${e.verified ? s.positive : ''}`}>
                    {e.verified ? t('Verified', 'موثّق') : t('Unverified', 'غير موثّق')}
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className={s.muted}>{t('No evidence reported.', 'لا توجد أدلة.')}</p>}
        </div>
        {group(t('Verified facts', 'حقائق موثّقة'), match.verifiedFacts)}
        {group(t('Unverified claims', 'ادعاءات غير موثّقة'), match.unverifiedClaims)}
        {group(t('Missing information', 'معلومات ناقصة'), match.missingInformation)}
        {group(t('Risks', 'المخاطر'), match.risks)}
      </div>
      {match.constraints.length ? (
        <div>
          <h4>{t('Requirement checks', 'التحقق من المتطلبات')}</h4>
          <ul className={s.detailList} style={{ marginTop: 6 }}>
            {match.constraints.map((c, i) => (
              <li key={`${c.key}:${i}`}>
                <Status value={c.status} />{' '}
                <span dir="auto">{locale === 'ar' ? c.ar : c.en}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className={s.tableWrap}>
        <table>
          <thead>
            <tr>
              <th>{t('Score factor', 'عامل التقييم')}</th>
              <th>{t('Score', 'النتيجة')}</th>
              <th>{t('Weight', 'الوزن')}</th>
            </tr>
          </thead>
          <tbody>
            {match.breakdown.map((b) => (
              <tr key={b.key}>
                <td>{locale === 'ar' ? b.ar : b.en}</td>
                <td>{b.score}/100</td>
                <td>{b.weight}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={s.hint}>
        {t('Rule-based matching algorithm', 'خوارزمية المطابقة القائمة على القواعد')}: <bdi dir="ltr">{match.algorithmVersion}</bdi>
      </p>
    </div>
  );
}

export function Opportunities() {
  return (
    <Suspense fallback={<LoadState loading />}>
      <OpportunityDiscovery />
    </Suspense>
  );
}

function OpportunityDiscovery() {
  const { t, call, custom, href, locale, organizationId } = useEco();
  const router = useRouter();
  const data = useEcoData(() => call('listEcoOpportunities'), [organizationId]);
  const taxonomy = useEcoData(
    () => custom<{ categories: Array<{ slug: string; label: string }> }>('taxonomy'),
    [organizationId]
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('recommended');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [eligibility, setEligibility] = useState('');
  const [industry, setIndustry] = useState('');
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [includeIneligible, setIncludeIneligible] = useState(false);
  const [sort, setSort] = useState('match');
  const [editing, setEditing] = useState(false);
  const [dismissing, setDismissing] = useState<string | null>(null);
  const [dismissReason, setDismissReason] = useState('');
  const [viewError, setViewError] = useState<string | null>(null);
  const action = useEcoAction();
  const viewed = useRef<string | null>(null);
  const { setData } = data;

  useEffect(() => {
    const sync = () => {
      const params = new URLSearchParams(window.location.search);
      setSelected(params.get('id'));
      const requested = params.get('tab');
      if (requested && (tabs as readonly string[]).includes(requested)) setTab(requested as Tab);
      setEditing(false);
    };
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const navigate = useCallback((id: string | null) => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('id', id);
    else url.searchParams.delete('id');
    window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
    setSelected(id);
    setEditing(false);
    setDismissing(null);
    setViewError(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const selectedOpportunity = data.data?.find((o) => o.id === selected) ?? null;
  const selectedExists = Boolean(selectedOpportunity);

  useEffect(() => {
    if (!selected) {
      viewed.current = null;
      return;
    }
    if (!selectedExists) return;
    const key = `${organizationId ?? ''}:${selected}`;
    if (viewed.current === key) return;
    viewed.current = key;
    void call('setEcoOpportunityState', selected, 'view')
      .then(() => {
        setData((prev) => prev ? prev.map((o) => o.id === selected ? { ...o, viewed: true } : o) : prev);
        setViewError(null);
      })
      .catch((err: unknown) => {
        viewed.current = null;
        setViewError(errorText(err, locale));
      });
  }, [selected, selectedExists, organizationId, call, setData, locale]);

  useEffect(() => {
    if (!selected || !selectedExists) return;
    let pending = false;
    try {
      pending = window.sessionStorage.getItem(`blinkera-proposal-draft:${selected}`) !== null;
    } catch {
      pending = false;
    }
    if (!pending) return;
    const timer = window.setTimeout(() => setEditing(true), 0);
    return () => window.clearTimeout(timer);
  }, [selected, selectedExists]);

  const categoryLabel = useCallback((slug: string | null) => {
    if (!slug) return t('Uncategorized', 'غير مصنّف');
    return taxonomy.data?.categories.find((c) => c.slug === slug)?.label ?? slug.replace(/-/g, ' ');
  }, [taxonomy.data, t]);

  const tabLabels: Record<Tab, string> = {
    recommended: t('Recommended', 'المقترحة'),
    new: t('New', 'الجديدة'),
    saved: t('Saved', 'المحفوظة'),
    applied: t('Applied', 'المقدّم عليها'),
    invited: t('Invited', 'الدعوات'),
    closed: t('Closed', 'المغلقة'),
    expired: t('Expired', 'المنتهية'),
    dismissed: t('Dismissed', 'المتجاهلة')
  };

  const inTab = useCallback((o: Opportunity, key: Tab) => {
    const active = !o.closed && !o.expired && !o.dismissed;
    switch (key) {
      case 'recommended':
        return active && !o.proposalId && (includeIneligible || eligibility === 'ineligible' || o.match.eligibility !== 'ineligible');
      case 'new': return active && !o.viewed;
      case 'saved': return o.saved && !o.dismissed;
      case 'applied': return Boolean(o.proposalId);
      case 'invited': return o.invited && !o.dismissed;
      case 'closed': return o.closed;
      case 'expired': return o.expired;
      case 'dismissed': return o.dismissed;
    }
  }, [includeIneligible, eligibility]);

  const all = useMemo(() => data.data ?? [], [data.data]);
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    const result = all.filter((o) => {
      if (!inTab(o, tab)) return false;
      if (category && o.category !== category) return false;
      if (eligibility && o.match.eligibility !== eligibility) return false;
      if (industry && o.criteria.buyerIndustry !== industry) return false;
      if (urgentOnly && !o.criteria.urgent) return false;
      if (location) {
        if (location === '__remote') {
          if (!o.criteria.remote) return false;
        } else if ([o.criteria.location, o.criteria.country].filter(Boolean).join(', ') !== location) {
          return false;
        }
      }
      if (!q) return true;
      const c = o.criteria;
      return [
        o.title, o.brief, categoryLabel(o.category), c.buyerIndustry, c.scope, c.location, c.country,
        ...(c.requiredProducts ?? []), ...(c.requiredCapabilities ?? []), ...(c.specifications ?? [])
      ].filter(Boolean).join(' ').toLocaleLowerCase().includes(q);
    });
    if (sort === 'newest') {
      result.sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
    } else if (sort === 'deadline') {
      result.sort((a, b) => {
        if (!a.proposalDeadline) return b.proposalDeadline ? 1 : 0;
        if (!b.proposalDeadline) return -1;
        return a.proposalDeadline.localeCompare(b.proposalDeadline);
      });
    }
    return result;
  }, [all, inTab, tab, category, eligibility, industry, urgentOnly, location, query, sort, categoryLabel]);

  const categories = [...new Set(all.map((o) => o.category).filter((v): v is string => Boolean(v)))];
  const locations = [...new Set(all.map((o) => [o.criteria.location, o.criteria.country].filter(Boolean).join(', ')).filter(Boolean))];
  const industries = [...new Set(all.map((o) => o.criteria.buyerIndustry).filter((v): v is string => Boolean(v)))];

  async function changeState(o: Opportunity, change: 'save' | 'unsave' | 'dismiss' | 'restore') {
    const messages = {
      save: t('Opportunity saved.', 'تم حفظ الفرصة.'),
      unsave: t('Opportunity removed from saved.', 'تمت إزالة الفرصة من المحفوظات.'),
      dismiss: t('Opportunity dismissed.', 'تم تجاهل الفرصة.'),
      restore: t('Opportunity restored.', 'تمت استعادة الفرصة.')
    };
    const result = await action.run(
      () => call('setEcoOpportunityState', o.id, change, change === 'dismiss' ? dismissReason.trim() : ''),
      messages[change]
    );
    if (result.ok) {
      setData((prev) => prev ? prev.map((item) => item.id !== o.id ? item : {
        ...item,
        saved: change === 'save' ? true : change === 'unsave' ? false : item.saved,
        dismissed: change === 'dismiss' ? true : change === 'restore' ? false : item.dismissed
      }) : prev);
      setDismissing(null);
      setDismissReason('');
    }
  }

  function budget(o: Opportunity): ReactNode {
    if (!o.budgetVisible) return <span className={s.muted}>{t('Not disclosed', 'غير معلنة')}</span>;
    const { budgetMin, budgetMax, currency } = o.criteria;
    if (budgetMin == null && budgetMax == null) return t('Not specified', 'غير محددة');
    if (budgetMin != null && budgetMax != null) {
      return <bdi dir="ltr">{budgetMin} – {budgetMax} {currency}</bdi>;
    }
    if (budgetMin != null) return <>{t('From', 'من')} <Money amount={budgetMin} currency={currency} /></>;
    return <>{t('Up to', 'حتى')} <Money amount={budgetMax} currency={currency} /></>;
  }

  function card(o: Opportunity, detail: boolean) {
    const c = o.criteria;
    const canPropose = o.status === 'published' && !o.closed && !o.expired && !o.dismissed &&
      o.match.eligibility !== 'ineligible' &&
      (!o.proposalStatus || ['draft', 'submitted', 'under_review', 'shortlisted'].includes(o.proposalStatus));
    const locationText = [
      c.location, c.country, c.remote ? t('Remote delivery supported', 'يمكن التنفيذ عن بُعد') : ''
    ].filter(Boolean).join(' · ');
    const quantity = c.quantity != null && c.quantity !== '' ? `${trimDecimal(c.quantity)} ${c.quantityUnit ?? ''}`.trim() : '';
    return (
      <article className={s.section} key={o.id}>
        <div className={s.sectionHead}>
          <div>
            <h2 dir="auto">{o.title}</h2>
            <div className={s.meta} style={{ marginTop: 6 }}>
              <span>{categoryLabel(o.category)}</span>
              {o.publishedAt ? <span>{t('Published', 'نُشرت')} {formatDate(o.publishedAt, locale)}</span> : null}
            </div>
            <div className={s.tags}>
              <Status value={o.match.eligibility} />
              <span className={s.status}>{t('Match', 'التطابق')} {o.match.score}/100</span>
              {o.invited ? <span className={s.status}>{t('Invited', 'دعوة')}</span> : null}
              {o.saved ? <span className={s.status}>{t('Saved', 'محفوظة')}</span> : null}
              {!o.viewed ? <span className={s.status}>{t('New', 'جديدة')}</span> : null}
              {c.urgent ? <span className={`${s.status} ${s.warning}`}>{t('Urgent', 'عاجلة')}</span> : null}
              {o.closed ? <Status value={o.status === 'cancelled' ? 'cancelled' : 'closed'} /> : null}
              {o.expired ? <Status value="expired" /> : null}
              {o.dismissed ? <Status value="dismissed" /> : null}
              {o.proposalStatus ? <CommercialStatus value={o.proposalStatus} /> : null}
            </div>
          </div>
        </div>
        <div className={s.stack}>
          <p className={s.prewrap} dir="auto">{o.brief}</p>
          <Facts items={[
            [t('Buyer industry', 'قطاع المشتري'), <Text key="i" value={c.buyerIndustry} />],
            [t('Category', 'التصنيف'), categoryLabel(o.category)],
            [t('Required products and services', 'المنتجات والخدمات المطلوبة'), <Items key="p" value={c.requiredProducts} />],
            [t('Required capabilities', 'القدرات المطلوبة'), <Items key="c" value={c.requiredCapabilities} />],
            [t('Specifications', 'المواصفات'), <Items key="s" value={c.specifications} />],
            [t('Quantity and scope', 'الكمية ونطاق العمل'), (
              <div key="q">
                {quantity ? <div dir="auto">{quantity}</div> : null}
                {c.scope ? <Text value={c.scope} /> : null}
                {!quantity && !c.scope ? '—' : null}
              </div>
            )],
            [t('Location', 'الموقع'), <Text key="l" value={locationText} />],
            [t('Timeline', 'الجدول الزمني'), (
              <div key="t">
                {c.timeline ? <div dir="auto">{c.timeline}</div> : null}
                {c.maxLeadTimeDays != null ? <div>{t('Maximum lead time', 'الحد الأقصى لمدة التنفيذ')}: {c.maxLeadTimeDays} {t('days', 'يوم')}</div> : null}
                {!c.timeline && c.maxLeadTimeDays == null ? '—' : null}
              </div>
            )],
            [t('Certifications', 'الشهادات'), <Items key="cert" value={c.requiredCertifications} />],
            [t('Budget', 'الميزانية'), budget(o)],
            [t('Proposal deadline', 'الموعد النهائي لتقديم العروض'), dateTime(o.proposalDeadline, locale)],
            [t('Delivery requirements', 'متطلبات التسليم'), <Items key="d" value={c.deliveryRequirements} />],
            [t('Constraints', 'القيود'), (
              <div key="constraints">
                {c.mandatoryConstraints?.length ? (
                  <>
                    <strong>{t('Mandatory', 'إلزامية')}</strong>
                    <Items value={c.mandatoryConstraints} />
                  </>
                ) : null}
                {o.constraints.length ? <Items value={o.constraints} /> : null}
                {!c.mandatoryConstraints?.length && !o.constraints.length ? '—' : null}
              </div>
            )],
            [t('Response information', 'معلومات الرد'), <Text key="r" value={o.responseInformation} />]
          ]} />

          {detail ? (
            <div className={s.disclosure}>
              <h3 style={{ marginBottom: 12 }}>{t('Why this opportunity matches', 'أسباب تطابق هذه الفرصة')}</h3>
              <MatchDetails match={o.match} />
            </div>
          ) : (
            <LazyDetails title={t('Match details', 'تفاصيل التطابق')}><MatchDetails match={o.match} /></LazyDetails>
          )}

          <div className={s.actions}>
            {!detail ? (
              <button type="button" className={`${s.button} ${s.primary}`} onClick={() => navigate(o.id)}>
                {t('View opportunity', 'عرض الفرصة')}
              </button>
            ) : null}
            {canPropose && !editing ? (
              detail ? (
                <button type="button" className={`${s.button} ${s.primary}`} onClick={() => setEditing(true)}>
                  {o.proposalId ? t('Edit proposal', 'تعديل العرض') : t('Create proposal', 'إنشاء عرض')}
                </button>
              ) : null
            ) : null}
            {o.proposalId ? (
              <a className={s.button} href={href(`/provider-deals/${o.proposalId}`)}>{t('View proposal', 'عرض تفاصيل العرض')}</a>
            ) : null}
            <button type="button" className={s.button} disabled={action.busy}
              onClick={() => void changeState(o, o.saved ? 'unsave' : 'save')}>
              {o.saved ? t('Remove from saved', 'إزالة من المحفوظات') : t('Save', 'حفظ')}
            </button>
            {o.dismissed ? (
              <button type="button" className={s.button} disabled={action.busy} onClick={() => void changeState(o, 'restore')}>
                {t('Restore', 'استعادة')}
              </button>
            ) : (
              <button type="button" className={s.button} disabled={action.busy}
                onClick={() => { setDismissing(o.id); setDismissReason(''); }}>
                {t('Dismiss', 'تجاهل')}
              </button>
            )}
          </div>
          {dismissing === o.id ? (
            <form className={s.editor} onSubmit={(e) => { e.preventDefault(); void changeState(o, 'dismiss'); }}>
              <div className={s.stack}>
                <Field label={t('Reason for dismissing (optional)', 'سبب التجاهل (اختياري)')} type="textarea"
                  value={dismissReason} onChange={setDismissReason} maxLength={500} rows={2} />
                <div className={s.actions}>
                  <button type="submit" className={`${s.button} ${s.danger}`} disabled={action.busy}>{t('Dismiss opportunity', 'تجاهل الفرصة')}</button>
                  <button type="button" className={s.button} onClick={() => setDismissing(null)}>{t('Cancel', 'إلغاء')}</button>
                </div>
              </div>
            </form>
          ) : null}
        </div>
      </article>
    );
  }

  if (!data.data) {
    return <LoadState loading={data.loading} error={data.error} retry={data.reload} />;
  }

  if (selected) {
    return (
      <div className={s.stack}>
        <div><button type="button" className={s.button} onClick={() => navigate(null)}>{t('Back to opportunities', 'العودة إلى الفرص')}</button></div>
        <LoadState error={data.error} retry={data.reload} />
        <ActionError error={action.error} />
        {viewError ? (
          <div className={s.error} role="alert">
            <span>{t('Could not mark this opportunity as viewed.', 'تعذّر تحديد هذه الفرصة كمقروءة.')} {viewError}</span>
            <button type="button" className={s.button} onClick={() => {
              void call('setEcoOpportunityState', selected, 'view').then(() => {
                setViewError(null);
                setData((prev) => prev ? prev.map((o) => o.id === selected ? { ...o, viewed: true } : o) : prev);
              }).catch((err: unknown) => setViewError(errorText(err, locale)));
            }}>{t('Try again', 'إعادة المحاولة')}</button>
          </div>
        ) : null}
        {selectedOpportunity ? (
          <>
            {editing ? (
              <ProposalEditor
                opportunityId={selectedOpportunity.id}
                onSaved={(id) => router.push(href(`/provider-deals/${id}`))}
                onCancel={() => setEditing(false)}
              />
            ) : (
              <>
                {card(selectedOpportunity, true)}
                <Section title={t('Provider fees', 'رسوم المورد')}>
                  <ProviderFees opportunity={selectedOpportunity} onChanged={data.reload} />
                </Section>
                <Section title={t('Questions and answers', 'الأسئلة والأجوبة')}>
                  <Clarifications opportunityId={selectedOpportunity.id} />
                </Section>
              </>
            )}
          </>
        ) : (
          <Section title={t('Opportunity unavailable', 'الفرصة غير متاحة')}>
            <Empty>{t('This opportunity does not exist or is not available to your organization.', 'هذه الفرصة غير موجودة أو غير متاحة لمؤسستك.')}</Empty>
          </Section>
        )}
      </div>
    );
  }

  return (
    <div className={s.stack}>
      <LoadState error={data.error} retry={data.reload} />
      <ActionError error={action.error} />
      <section className={s.section}>
        <div className={s.tabs} role="tablist" aria-label={t('Opportunity lists', 'قوائم الفرص')}>
          {tabs.map((key) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key}
              className={`${s.tab} ${tab === key ? s.tabActive : ''}`}
              onClick={() => { setTab(key); setDismissing(null); }}>
              {tabLabels[key]} ({all.filter((o) => inTab(o, key)).length})
            </button>
          ))}
        </div>
        <div className={s.toolbar}>
          <Field label={t('Search', 'بحث')} value={query} onChange={setQuery}
            placeholder={t('Title, product, specification…', 'العنوان أو المنتج أو المواصفات…')} />
          <SelectField label={t('Category', 'التصنيف')} value={category} onChange={setCategory}>
            <option value="">{t('All categories', 'جميع التصنيفات')}</option>
            {categories.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
          </SelectField>
          <SelectField label={t('Location', 'الموقع')} value={location} onChange={setLocation}>
            <option value="">{t('All locations', 'جميع المواقع')}</option>
            <option value="__remote">{t('Remote', 'عن بُعد')}</option>
            {locations.map((l) => <option key={l} value={l}>{l}</option>)}
          </SelectField>
          <SelectField label={t('Buyer industry', 'قطاع المشتري')} value={industry} onChange={setIndustry}>
            <option value="">{t('All industries', 'جميع القطاعات')}</option>
            {industries.map((i) => <option key={i} value={i}>{i}</option>)}
          </SelectField>
          <SelectField label={t('Eligibility', 'الأهلية')} value={eligibility} onChange={setEligibility}>
            <option value="">{t('All', 'الكل')}</option>
            <option value="eligible">{label('eligible', locale)}</option>
            <option value="potential">{label('potential', locale)}</option>
            <option value="ineligible">{label('ineligible', locale)}</option>
          </SelectField>
          <SelectField label={t('Sort by', 'ترتيب حسب')} value={sort} onChange={setSort}>
            <option value="match">{t('Best match', 'أفضل تطابق')}</option>
            <option value="newest">{t('Newest', 'الأحدث')}</option>
            <option value="deadline">{t('Earliest deadline', 'أقرب موعد نهائي')}</option>
          </SelectField>
        </div>
        <div className={s.actions}>
          <Check checked={urgentOnly} onChange={setUrgentOnly}>{t('Urgent only', 'العاجلة فقط')}</Check>
          {tab === 'recommended' ? (
            <Check checked={includeIneligible} onChange={setIncludeIneligible}>
              {t('Include ineligible opportunities', 'تضمين الفرص غير المؤهلة')}
            </Check>
          ) : null}
          {query || category || location || eligibility || industry || urgentOnly ? (
            <button type="button" className={s.linkButton} onClick={() => {
              setQuery(''); setCategory(''); setLocation(''); setEligibility(''); setIndustry(''); setUrgentOnly(false);
            }}>{t('Clear filters', 'مسح عوامل التصفية')}</button>
          ) : null}
          <button type="button" className={s.linkButton} disabled={data.loading} onClick={() => void data.reload()}>
            {data.loading ? t('Refreshing…', 'جارٍ التحديث…') : t('Refresh', 'تحديث')}
          </button>
        </div>
      </section>
      {filtered.length ? filtered.map((o) => card(o, false)) : (
        <section className={s.section}>
          <Empty>
            {all.length
              ? t('No opportunities match this list and its filters.', 'لا توجد فرص تطابق هذه القائمة وعوامل التصفية.')
              : t('No opportunities are available yet. Complete and publish your provider profile to receive matching opportunities.', 'لا توجد فرص متاحة بعد. أكمل ملف المورد وانشره لتلقي الفرص المناسبة.')}
          </Empty>
        </section>
      )}
    </div>
  );
}
