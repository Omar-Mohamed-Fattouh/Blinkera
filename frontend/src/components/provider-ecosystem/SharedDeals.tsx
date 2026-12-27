'use client';

import { useState } from 'react';
import { platformRoleAllows, roleAllows } from '@blinkera/domain/authorization';
import { BriefcaseBusiness } from 'lucide-react';
import { Empty, LoadState, Section, Status, styles as s, useEco, useEcoAction, useEcoData } from './common';
import { Clarifications, Facts, Field, Items, Text, dateTime, str, useAccount } from './commercial-common';
import { Deals } from './Deals';
import { OpportunityRequirementsEditor } from './OpportunityRequirements';

type OpportunityRow = {
  id: string;
  title: string;
  status: string;
  category: string | null;
  projectId?: string;
};

export function SharedDeals({ initialOpportunity = null }: { initialOpportunity?: string | null }) {
  const { t, custom, call, href, organizationId } = useEco();
  const account = useAccount();
  const switching = useEcoAction();

  const current = account.data?.organizations.find((o) => o.id === organizationId);
  const kind = current?.kind;
  const isBuyer = kind === 'customer';
  const isProvider = kind === 'provider';

  const opportunities = useEcoData<OpportunityRow[]>(async () => {
    if (!account.data) return [];
    if (isBuyer) return custom<OpportunityRow[]>('buyerOpportunities');
    if (!isProvider) {
      // An operations user may not have an active platform organization.
      try {
        return await call('listEcoOpsOpportunities');
      } catch (error) {
        if (kind === 'platform') throw error;
        return [];
      }
    }
    return [];
  }, [organizationId, account.data, isBuyer, isProvider]);

  if (!account.data) {
    return <LoadState loading={account.loading || !account.error} error={account.error} retry={account.reload} />;
  }

  const platformMember = account.data.organizations.some((o) =>
    o.kind === 'platform' && platformRoleAllows(o.role, 'provider:verify')
  );
  const canRead = (isBuyer && current && roleAllows(current.role, 'project:read'))
    || (isProvider && current && roleAllows(current.role, 'provider:read'))
    || platformMember;

  if (!canRead) {
    const organizations = account.data.organizations;
    return (
      <section className={`${s.section} bk-workspace-empty`}>
        <div className="bk-workspace-empty-icon" aria-hidden="true">
          <BriefcaseBusiness size={28} />
        </div>
        <h2>
          {organizations.length === 0
            ? t('Set up your workspace to see proposals', 'أنشئ مساحة عملك لعرض العروض')
            : !current
              ? t('Choose a workspace', 'اختر مساحة العمل')
              : t('Proposals are unavailable in this workspace', 'العروض غير متاحة في مساحة العمل هذه')}
        </h2>
        <p className={s.muted}>
          {organizations.length === 0
            ? t('Create a buyer workspace to receive and compare proposals, or register as a provider to send proposals and follow your deals.', 'أنشئ مساحة عمل كمشتري لاستلام العروض ومقارنتها، أو سجّل كمورد لإرسال العروض ومتابعة صفقاتك.')
            : !current
              ? t('Select the workspace whose proposals and deals you want to view.', 'اختر مساحة العمل التي تريد عرض عروضها وصفقاتها.')
              : t('Your role in this workspace does not include access to proposals. Ask the workspace owner for access or switch to another workspace.', 'دورك في مساحة العمل هذه لا يتيح الوصول إلى العروض. اطلب الصلاحية من مالك مساحة العمل أو انتقل إلى مساحة أخرى.')}
        </p>
        {organizations.length === 0 ? (
          <div className="bk-workspace-empty-actions">
            <a className={`${s.button} ${s.primary}`} href={href('/organizations/new?kind=customer&next=%2Fprovider-deals')}>
              {t('Create buyer workspace', 'إنشاء مساحة عمل للمشتري')}
            </a>
            <a className={s.button} href={href('/provider-start')}>
              {t('Register as a provider', 'التسجيل كمورد')}
            </a>
          </div>
        ) : (
          <div className="bk-workspace-empty-actions">
            {organizations.filter((o) => o.id !== organizationId).map((o) => (
              <button
                key={o.id}
                type="button"
                className={s.button}
                disabled={switching.busy}
                onClick={async () => {
                  const result = await switching.run(() => custom('switchOrganization', o.id));
                  if (result.ok) window.location.reload();
                }}
              >
                <bdi>{o.name}</bdi>
              </button>
            ))}
            <a className={s.button} href={href('/support')}>{t('Contact support', 'التواصل مع الدعم')}</a>
          </div>
        )}
        {switching.error ? <p className={s.error} role="alert">{switching.error}</p> : null}
      </section>
    );
  }

  return (
    <div className={s.stack}>
      <LoadState error={account.error} retry={account.reload} />
      {isBuyer || (!isProvider && (kind === 'platform' || (opportunities.data?.length ?? 0) > 0)) ? (
        <OpportunityManager
          key={`${organizationId ?? 'ops'}:${initialOpportunity ?? ''}`}
          rows={opportunities.data ?? []}
          loading={opportunities.loading}
          error={opportunities.error}
          retry={opportunities.reload}
          buyer={isBuyer}
          canEdit={!isBuyer || Boolean(current && roleAllows(current.role, 'project:update'))}
          initialOpportunity={initialOpportunity}
        />
      ) : null}
      {isProvider ? (
        <div className={s.actions}>
          <a className={s.button} href={href('/provider/workspace/opportunities')}>{t('Discover opportunities', 'اكتشاف الفرص')}</a>
        </div>
      ) : null}
      <Deals />
    </div>
  );
}

function OpportunityManager({
  rows, loading, error, retry, buyer, canEdit, initialOpportunity
}: {
  rows: OpportunityRow[];
  loading: boolean;
  error: string | null;
  retry: () => unknown;
  buyer: boolean;
  canEdit: boolean;
  initialOpportunity: string | null;
}) {
  const { t, href } = useEco();
  const [selected, setSelected] = useState<string | null>(initialOpportunity);
  const [query, setQuery] = useState('');

  const filtered = rows.filter((r) =>
    !query.trim() || `${r.title} ${r.category ?? ''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  );

  return (
    <Section
      title={buyer ? t('Your opportunities', 'فرصك') : t('Opportunities', 'الفرص')}
      description={t('Define requirements and answer clarification questions.', 'حدّد المتطلبات وأجب عن أسئلة الاستيضاح.')}
    >
      <div className={s.stack}>
        <LoadState loading={loading && !rows.length} error={error} retry={retry} />
        {!loading || rows.length ? (
          rows.length ? (
            <>
              {rows.length > 5 ? <Field label={t('Search opportunities', 'البحث في الفرص')} value={query} onChange={setQuery} /> : null}
              <ul className={s.rows}>
                {filtered.map((r) => (
                  <li className={s.row} key={r.id}>
                    <div className={s.rowHead} style={{ marginBottom: 0 }}>
                      <div>
                        <h3 dir="auto">{r.title}</h3>
                        <div className={s.meta} style={{ marginTop: 4 }}>
                          <Status value={r.status} />
                          {r.category ? <span>{r.category.replace(/-/g, ' ')}</span> : null}
                          {r.projectId ? <a href={href(`/projects/${r.projectId}`)}>{t('View project', 'عرض المشروع')}</a> : null}
                        </div>
                      </div>
                      <button type="button" className={s.button} aria-expanded={selected === r.id}
                        onClick={() => setSelected(selected === r.id ? null : r.id)}>
                        {selected === r.id ? t('Close', 'إغلاق') : t('Manage opportunity', 'إدارة الفرصة')}
                      </button>
                    </div>
                    {selected === r.id ? (
                      <div style={{ marginTop: 16 }}>
                        <ManagedOpportunity row={r} buyer={buyer} canEdit={canEdit} />
                      </div>
                    ) : null}
                  </li>
                ))}
                {!filtered.length ? <li><Empty>{t('No opportunities match your search.', 'لا توجد فرص تطابق بحثك.')}</Empty></li> : null}
              </ul>
            </>
          ) : !error ? (
            <Empty>{t('No opportunities yet. Opportunities are created from your projects.', 'لا توجد فرص بعد. تُنشأ الفرص من مشاريعك.')}{' '}
              {buyer ? <a href={href('/projects')}>{t('View projects', 'عرض المشاريع')}</a> : null}
            </Empty>
          ) : null
        ) : null}
      </div>
    </Section>
  );
}

function ManagedOpportunity({ row, buyer, canEdit }: { row: OpportunityRow; buyer: boolean; canEdit: boolean }) {
  const { t, call, href, organizationId } = useEco();
  const [tab, setTab] = useState<'requirements' | 'questions'>('requirements');
  const [provider, setProvider] = useState('');

  const data = useEcoData(async () => {
    if (buyer) {
      const [result, deals, clarifications] = await Promise.all([
        call('getEcoBuyerOpportunity', row.id),
        call('listEcoDeals'),
        call('listEcoBuyerClarifications', row.id)
      ]);
      const providers = deals
        .filter((d) => d.opportunityId === row.id)
        .map((d) => ({
          id: d.providerOrganizationId,
          name: d.providerName,
          proposalId: d.id,
          status: d.status,
          early: !['shortlisted', 'accepted'].includes(d.status) &&
            clarifications.some((c) => c.id === d.providerOrganizationId && !c.released)
        }));
      clarifications.forEach((c, index) => {
        if (!providers.some((p) => p.id === c.id)) {
          providers.push({
            id: c.id,
            name: t(`Provider ${index + 1} — before shortlisting`, `المورد ${index + 1} — قبل القائمة المختصرة`),
            proposalId: '',
            status: '',
            early: true
          });
        }
      });
      return {
        requirements: result.requirements,
        status: result.opportunity.status,
        providers
      };
    }
    const result = await call('getEcoOpsOpportunity', row.id);
    return {
      requirements: result.requirements,
      status: result.opportunity.status,
      providers: result.providers
        .filter((p) => p.invitationStatus && p.invitationStatus !== 'withdrawn')
        .map((p) => ({ id: p.organizationId, name: p.name, proposalId: '', status: '', early: false }))
    };
  }, [row.id, buyer, organizationId, t]);

  const d = data.data;
  const closed = d ? ['closed', 'cancelled'].includes(d.status) : false;
  const selectedProvider = d?.providers.find((p) => p.id === provider) ?? d?.providers[0];

  return (
    <div>
      <div className={s.tabs} role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'requirements'}
          className={`${s.tab} ${tab === 'requirements' ? s.tabActive : ''}`}
          onClick={() => setTab('requirements')}>{t('Requirements', 'المتطلبات')}</button>
        <button type="button" role="tab" aria-selected={tab === 'questions'}
          className={`${s.tab} ${tab === 'questions' ? s.tabActive : ''}`}
          onClick={() => setTab('questions')}>{t('Questions and answers', 'الأسئلة والأجوبة')}</button>
      </div>
      <LoadState loading={data.loading && !d} error={data.error} retry={data.reload} />
      {d ? (
        <>
        <div hidden={tab !== 'requirements'}>
          {closed || !canEdit ? (
            <div className={s.stack}>
              <p className={s.notice}>
                {closed
                  ? t('This opportunity is closed. Its requirements cannot be changed.', 'هذه الفرصة مغلقة ولا يمكن تغيير متطلباتها.')
                  : t('Your role allows you to view these requirements.', 'يسمح دورك بعرض هذه المتطلبات.')}
              </p>
              <RequirementSummary value={d.requirements} />
            </div>
          ) : (
            <OpportunityRequirementsEditor opportunityId={row.id} initial={d.requirements} />
          )}
        </div>
        {tab === 'questions' ? (
          <div className={s.stack}>
            {d.providers.length && selectedProvider ? (
              <>
                <div className={s.field}>
                  <label htmlFor={`provider-${row.id}`}>{t('Provider', 'المورد')}</label>
                  <select id={`provider-${row.id}`} value={selectedProvider.id} onChange={(e) => setProvider(e.target.value)}>
                    {d.providers.map((p, index) => (
                      <option key={p.id} value={p.id}>
                        {buyer && p.early
                          ? t(`Provider ${index + 1} — before shortlisting`, `المورد ${index + 1} — قبل القائمة المختصرة`)
                          : p.name}
                      </option>
                    ))}
                  </select>
                </div>
                {buyer && !['shortlisted', 'accepted'].includes(selectedProvider.status) && !selectedProvider.early ? (
                  <p className={s.notice}>
                    {t('Clarifications for this provider are unavailable while the proposal is not shortlisted.', 'توضيحات هذا المورد غير متاحة ما دام العرض خارج القائمة المختصرة.')}{' '}
                    {selectedProvider.proposalId ? <a href={href(`/provider-deals/${selectedProvider.proposalId}`)}>{t('Open deal', 'فتح الصفقة')}</a> : null}
                  </p>
                ) : (
                  <Clarifications key={selectedProvider.id} opportunityId={row.id} providerOrganizationId={selectedProvider.id}
                    replyOnly={buyer && selectedProvider.early} />
                )}
              </>
            ) : (
              <Empty>
                {buyer
                  ? t('Provider questions will appear here when providers ask for clarification.', 'ستظهر أسئلة الموردين هنا عندما يطلبون توضيحًا.')
                  : t('No providers are matched to this opportunity.', 'لا يوجد موردون مطابقون لهذه الفرصة.')}
              </Empty>
            )}
          </div>
        ) : null}
        </>
      ) : null}
    </div>
  );
}

function RequirementSummary({ value }: { value: Record<string, unknown> }) {
  const { t, locale } = useEco();
  const names: Record<string, [string, string]> = {
    publicSummary: ['Summary', 'الملخص'],
    buyerIndustry: ['Buyer industry', 'قطاع المشتري'],
    requiredProducts: ['Products and services', 'المنتجات والخدمات'],
    requiredCapabilities: ['Capabilities', 'القدرات'],
    specifications: ['Specifications', 'المواصفات'],
    quantity: ['Quantity', 'الكمية'],
    quantityUnit: ['Unit', 'الوحدة'],
    scope: ['Scope', 'نطاق العمل'],
    location: ['Location', 'الموقع'],
    country: ['Country', 'الدولة'],
    remote: ['Remote', 'عن بُعد'],
    timeline: ['Timeline', 'الجدول الزمني'],
    maxLeadTimeDays: ['Maximum lead time (days)', 'الحد الأقصى لمدة التنفيذ (أيام)'],
    requiredCertifications: ['Certifications', 'الشهادات'],
    deliveryRequirements: ['Delivery requirements', 'متطلبات التسليم'],
    mandatoryConstraints: ['Mandatory requirements', 'المتطلبات الإلزامية'],
    constraints: ['Other constraints', 'قيود أخرى'],
    budgetMin: ['Minimum budget', 'الحد الأدنى للميزانية'],
    budgetMax: ['Maximum budget', 'الحد الأقصى للميزانية'],
    currency: ['Currency', 'العملة'],
    budgetVisible: ['Budget visible to providers', 'الميزانية ظاهرة للموردين'],
    proposalDeadline: ['Proposal deadline', 'الموعد النهائي للعروض'],
    responseInformation: ['Response instructions', 'تعليمات الرد'],
    urgent: ['Urgent', 'عاجلة']
  };
  return (
    <Facts items={Object.entries(names)
      .filter(([key]) => {
        const v = value[key];
        return v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length);
      })
      .map(([key, name]) => {
        const v = value[key];
        return [
          name[locale === 'ar' ? 1 : 0],
          typeof v === 'boolean' ? (v ? t('Yes', 'نعم') : t('No', 'لا'))
            : Array.isArray(v) ? <Items key={key} value={v} />
              : key === 'proposalDeadline' ? dateTime(str(v), locale)
                : <Text key={key} value={v} />
        ];
      })} />
  );
}
