import { pageMetadata } from '@/lib/seo';
import {
  BanknotesIcon,
  BriefcaseIcon,
  BuildingOffice2Icon,
  ChartBarIcon,
  CheckBadgeIcon,
  DocumentDuplicateIcon,
  FolderIcon,
  FunnelIcon,
  GlobeAltIcon,
  LightBulbIcon,
  SparklesIcon,
  StarIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { interpretCeoMetrics } from '@blinkera/ai/ceo-insights';
import { resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getCeoIntelligenceSnapshot } from '@blinkera/database/ceo-intelligence';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  ExecutiveCard,
  ExecutiveHero,
  ExecutiveKpiCard,
  ExecutiveTabs,
  StatusPill
} from '@/components/executive/ExecutiveUi';
import { Link } from '@/i18n/navigation';
import { formatHumanDateTime, humanizeCode } from '@/lib/format-human';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type CeoTab = 'pulse' | 'funnel' | 'ledger';

function parseCeoTab(raw?: string): CeoTab {
  if (raw === 'funnel' || raw === 'ledger') return raw;
  return 'pulse';
}

function pct(value: number | null): string {
  if (value == null) return '—';
  return `${Math.round(value * 1000) / 10}%`;
}

function pctNum(value: number | null): number {
  if (value == null) return 0;
  return Math.max(0, Math.min(100, Math.round(value * 100)));
}

function barWidth(value: number, total: number): string {
  if (total <= 0) return '0%';
  return `${Math.max(4, Math.min(100, Math.round((value / total) * 100)))}%`;
}

function formatWeekLabel(weekStart: string, locale: string): string {
  const date = new Date(weekStart);
  if (Number.isNaN(date.getTime())) return weekStart;
  return date.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function statusLabel(status: string, labels: Record<string, string>): string {
  return labels[status] ?? humanizeCode(status);
}

export default async function BlinkeraCeoPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; tab?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('CeoIntelligence');
  const query = await searchParams;
  const activeTab = parseCeoTab(query.tab);
  const access = await requirePlatformWorkspace('/blinkera-ceo');
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login?next=%2Fblinkera-ceo');
    throw new Error('Expected identity.');
  }

  const staffMode = resolvePlatformStaffNavMode(access.role);

  let snapshot: Awaited<ReturnType<typeof getCeoIntelligenceSnapshot>> | { status: 'unavailable' };
  try {
    const base = await getCeoIntelligenceSnapshot(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: identity.userId }
    );
    if (base.status === 'ok') {
      const insights = await interpretCeoMetrics({
        customerOrganizations: base.metrics.customerOrganizations,
        providerOrganizations: base.metrics.providerOrganizations,
        listedProviders: base.metrics.listedProviders,
        verifiedProviders: base.metrics.verifiedProviders,
        projects: base.metrics.projects,
        opportunities: base.metrics.opportunities,
        publishedOpportunities: base.metrics.publishedOpportunities,
        proposals: base.metrics.proposals,
        agreements: base.metrics.agreements,
        recordedAgreements: base.metrics.recordedAgreements,
        publishedReviews: base.metrics.publishedReviews
      });
      snapshot = {
        ...base,
        insights: {
          adapter: insights.adapter,
          narrative: insights.narrative,
          observations: insights.observations,
          attentionItems: insights.attentionItems,
          honesty: insights.honesty,
          fallbackReason: insights.fallbackReason,
          estimatedCostUsd: insights.estimatedCostUsd
        }
      };
    } else {
      snapshot = base;
    }
  } catch (error) {
    logServerError('ceo.snapshot_failed', 'admin', error);
    snapshot = { status: 'unavailable' };
  }

  if (snapshot.status === 'forbidden') {
    return (
      <DashboardShell
        area="ops"
        staffMode={staffMode}
        title={t('title')}
        lede={t('forbidden')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p className="notice">{t('forbidden')}</p>
      </DashboardShell>
    );
  }

  if (snapshot.status !== 'ok') {
    return (
      <DashboardShell
        area="ops"
        staffMode={staffMode}
        title={t('title')}
        lede={t('unavailable')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <ToastMessage kind="error">{t('unavailable')}</ToastMessage>
      </DashboardShell>
    );
  }

  const { metrics, funnel, breakdowns, ledger, recentActivity } = snapshot;
  const opportunityTotal = Object.values(breakdowns.opportunitiesByStatus).reduce((sum, value) => sum + value, 0);
  const proposalTotal = Object.values(breakdowns.proposalsByStatus).reduce((sum, value) => sum + value, 0);
  const activityPeak = Math.max(
    1,
    ...recentActivity.weeks.flatMap((week) => [
      week.projectsCreated,
      week.opportunitiesCreated,
      week.proposalsCreated
    ])
  );
  const statusLabels: Record<string, string> = {
    draft: t('statusDraft'),
    published: t('statusPublished'),
    closed: t('statusClosed'),
    archived: t('statusArchived'),
    submitted: t('statusSubmitted'),
    shortlisted: t('statusShortlisted'),
    withdrawn: t('statusWithdrawn'),
    rejected: t('statusRejected'),
    accepted: t('statusAccepted')
  };

  const funnelStages = [
    { label: t('publishRate'), value: funnel.publishRate, color: 'bg-emerald-600' },
    { label: t('proposalCoverage'), value: funnel.proposalCoverage, color: 'bg-indigo-600' },
    { label: t('shortlistRate'), value: funnel.shortlistRate, color: 'bg-sky-600' },
    { label: t('agreementRecordRate'), value: funnel.agreementRecordRate, color: 'bg-amber-500' }
  ];

  return (
    <DashboardShell
      area="ops"
      staffMode={staffMode}
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow="Executive Intelligence Briefing"
        title={t('title')}
        subtitle={t('lede')}
        meta={
          <span className="inline-flex items-center rounded-full bg-white/12 px-3 py-0.5 text-xs text-emerald-100">
            {t('generatedAt')}: {formatHumanDateTime(snapshot.generatedAt, locale)}
          </span>
        }
        actions={
          staffMode === 'ops' ? (
            <>
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-4 py-2 text-[13px] font-semibold text-white no-underline hover:bg-white/20 transition"
              >
                {t('backAdmin')}
              </Link>
              <Link
                href="/admin/verification"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-[#18442e] no-underline shadow-xs hover:bg-emerald-50 transition"
              >
                {t('openVerification')}
              </Link>
            </>
          ) : null
        }
      />

      {/* Always-visible 7-card Executive Pulse Strip */}
      <section className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3.5 mb-6" aria-label={t('metricsLabel')}>
        <ExecutiveKpiCard label={t('customers')} value={metrics.customerOrganizations} icon={<BuildingOffice2Icon className="h-4 w-4" />} tone="emerald" />
        <ExecutiveKpiCard
          label={t('providers')}
          value={metrics.providerOrganizations}
          hint={t('listedVerified', { listed: metrics.listedProviders, verified: metrics.verifiedProviders })}
          icon={<GlobeAltIcon className="h-4 w-4" />}
          tone="indigo"
        />
        <ExecutiveKpiCard label={t('projects')} value={metrics.projects} icon={<FolderIcon className="h-4 w-4" />} tone="sky" />
        <ExecutiveKpiCard
          label={t('opportunities')}
          value={metrics.opportunities}
          hint={t('publishedCount', { count: metrics.publishedOpportunities })}
          icon={<BriefcaseIcon className="h-4 w-4" />}
          tone="amber"
        />
        <ExecutiveKpiCard label={t('proposals')} value={metrics.proposals} icon={<DocumentDuplicateIcon className="h-4 w-4" />} tone="indigo" />
        <ExecutiveKpiCard
          label={t('agreements')}
          value={metrics.agreements}
          hint={t('recordedCount', { count: metrics.recordedAgreements })}
          icon={<CheckBadgeIcon className="h-4 w-4" />}
          tone="emerald"
        />
        <ExecutiveKpiCard label={t('reviews')} value={metrics.publishedReviews} icon={<StarIcon className="h-4 w-4" />} tone="slate" />
      </section>

      <ExecutiveTabs
        activeId={activeTab}
        tabs={[
          {
            id: 'pulse',
            label: 'Executive Insights',
            href: '/blinkera-ceo?tab=pulse',
            icon: <SparklesIcon className="h-4 w-4" />,
            description: 'AI-assisted executive summary, marketplace observations, and key attention areas.'
          },
          {
            id: 'funnel',
            label: 'Funnel & Momentum',
            href: '/blinkera-ceo?tab=funnel',
            icon: <FunnelIcon className="h-4 w-4" />,
            description: 'Conversion rates across the sourcing lifecycle, weekly creation velocity, and status breakdowns.'
          },
          {
            id: 'ledger',
            label: 'Commercial Ledger',
            href: '/blinkera-ceo?tab=ledger',
            icon: <BanknotesIcon className="h-4 w-4" />,
            description: 'Earned commissions, recorded GMV, and collected receipts segmented by currency.'
          }
        ]}
      />

      {/* TAB 1: Executive Insights */}
      {activeTab === 'pulse' ? (
        <div className="space-y-6">
          {snapshot.insights ? (
            <ExecutiveCard
              title={t('insightsTitle')}
              subtitle={t('insightsHonesty')}
              icon={<SparklesIcon className="h-5 w-5" />}
              action={
                <StatusPill
                  label={
                    snapshot.insights.adapter === 'deterministic_dev'
                      ? t('adapterDeterministic')
                      : humanizeCode(snapshot.insights.adapter)
                  }
                  tone="indigo"
                />
              }
            >
              <p className="mt-0 mb-5 text-sm text-slate-700 leading-relaxed">{t('insightsNarrative')}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
                  <h3 className="m-0 mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                    <LightBulbIcon className="h-4 w-4 text-[#18442e]" />
                    <span>{t('observations')}</span>
                  </h3>
                  <ul className="m-0 ps-4 space-y-2 text-xs text-slate-700">
                    <li>{t('obsOrgs', { customers: metrics.customerOrganizations, providers: metrics.providerOrganizations })}</li>
                    <li>{t('obsListed', { listed: metrics.listedProviders, verified: metrics.verifiedProviders })}</li>
                    <li>{t('obsPublished', { published: metrics.publishedOpportunities, total: metrics.opportunities })}</li>
                    <li>{t('obsProposals', { proposals: metrics.proposals, agreements: metrics.recordedAgreements })}</li>
                  </ul>
                </div>

                <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-4">
                  <h3 className="m-0 mb-2.5 text-xs font-bold uppercase tracking-wider text-amber-800">
                    {t('attention')}
                  </h3>
                  <ul className="m-0 ps-4 space-y-2 text-xs text-amber-950">
                    {metrics.listedProviders > 0 && metrics.verifiedProviders === 0 ? (
                      <li>{t('attentionVerification')}</li>
                    ) : (
                      <li>{t('attentionNone')}</li>
                    )}
                  </ul>
                </div>
              </div>
            </ExecutiveCard>
          ) : null}

          <div className="rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 text-xs text-slate-500">
            {t('countsHonesty')}
          </div>
        </div>
      ) : null}

      {/* TAB 2: Funnel & Momentum */}
      {activeTab === 'funnel' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <ExecutiveCard
              title={t('funnelTitle')}
              subtitle={t('funnelHonesty')}
              icon={<FunnelIcon className="h-5 w-5" />}
              className="xl:col-span-5"
            >
              <div className="space-y-4">
                {funnelStages.map((stage) => (
                  <div key={stage.label}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-slate-700">{stage.label}</span>
                      <span className="font-bold text-slate-900 tabular-nums">{pct(stage.value)}</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${stage.color}`}
                        style={{ width: `${pctNum(stage.value)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </ExecutiveCard>

            <ExecutiveCard
              title={t('activityTitle')}
              subtitle={t('activityHonesty')}
              icon={<ChartBarIcon className="h-5 w-5" />}
              className="xl:col-span-7"
            >
              <div className="space-y-3.5" aria-label={t('activityTitle')}>
                {recentActivity.weeks.map((week) => (
                  <div key={week.weekStart}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
                      <span className="font-semibold text-slate-800">
                        {t('activityWeek', { week: formatWeekLabel(week.weekStart, locale) })}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {t('activityCounts', {
                          projects: week.projectsCreated,
                          opportunities: week.opportunitiesCreated,
                          proposals: week.proposalsCreated
                        })}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#18442e] to-emerald-500"
                        style={{
                          width: barWidth(
                            week.projectsCreated + week.opportunitiesCreated + week.proposalsCreated,
                            activityPeak * 3
                          )
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </ExecutiveCard>
          </div>

          <ExecutiveCard title={t('breakdownTitle')} icon={<ChartBarIcon className="h-5 w-5" />}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div>
                <h3 className="m-0 mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t('opportunitiesByStatus')}
                </h3>
                <div className="space-y-3" aria-label={t('opportunitiesByStatus')}>
                  {Object.entries(breakdowns.opportunitiesByStatus).map(([key, value]) => (
                    <div key={key}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700">{statusLabel(key, statusLabels)}</span>
                        <span className="font-bold text-slate-900 tabular-nums">{value}</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full bg-[#18442e]" style={{ width: barWidth(value, opportunityTotal) }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="m-0 mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t('proposalsByStatus')}
                </h3>
                <div className="space-y-3" aria-label={t('proposalsByStatus')}>
                  {Object.entries(breakdowns.proposalsByStatus).map(([key, value]) => (
                    <div key={key}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700">{statusLabel(key, statusLabels)}</span>
                        <span className="font-bold text-slate-900 tabular-nums">{value}</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full bg-indigo-600" style={{ width: barWidth(value, proposalTotal) }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </ExecutiveCard>
        </div>
      ) : null}

      {/* TAB 3: Commercial Ledger */}
      {activeTab === 'ledger' ? (
        <ExecutiveCard
          title={t('ledgerTitle')}
          subtitle={t('ledgerHonesty')}
          icon={<BanknotesIcon className="h-5 w-5" />}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#18442e]">
                {t('earnedCommission')}
              </div>
              {ledger.entryCount === 0 ? (
                <p className="mt-3 mb-0 text-xs text-slate-500">{t('ledgerEmpty')}</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {ledger.byCurrency.map((row) => (
                    <div key={`earned-${row.currency}`} className="text-lg font-bold text-slate-900 tabular-nums">
                      {row.currency} {row.totalAmount}
                      <span className="block text-xs font-normal text-slate-500">
                        {row.entryCount} {t('ledgerEntries')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                {t('recordedGmv')}
              </div>
              {ledger.gmvByCurrency.length === 0 ? (
                <p className="mt-3 mb-0 text-xs text-slate-500">{t('gmvEmpty')}</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {ledger.gmvByCurrency.map((row) => (
                    <div key={`gmv-${row.currency}`} className="text-lg font-bold text-slate-900 tabular-nums">
                      {row.currency} {row.totalAmount}
                      <span className="block text-xs font-normal text-slate-500">
                        {row.entryCount} {t('ledgerEntries')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-sky-200/80 bg-sky-50/50 p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-800">
                {t('collectedReceipts')}
              </div>
              {ledger.collectedByCurrency.length === 0 ? (
                <p className="mt-3 mb-0 text-xs text-slate-500">{t('collectedEmpty')}</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {ledger.collectedByCurrency.map((row) => (
                    <div key={`collected-${row.currency}`} className="text-lg font-bold text-slate-900 tabular-nums">
                      {row.currency} {row.totalAmount}
                      <span className="block text-xs font-normal text-slate-500">
                        {row.entryCount} {t('ledgerEntries')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <p className="mt-4 mb-0 text-xs text-slate-500">{t('earnedVsCollectedNote')}</p>
        </ExecutiveCard>
      ) : null}
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/blinkera-ceo');
