import { pageMetadata } from '@/lib/seo';
import { invalidateRenderCache } from '@/lib/server/render-cache';
import { headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { getCeoIntelligenceSnapshot } from '@blinkera/database/ceo-intelligence';
import { isPlatformOpsRole, resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import {
  BanknotesIcon,
  BriefcaseIcon,
  BuildingOffice2Icon,
  ChartBarIcon,
  CheckBadgeIcon,
  DocumentCheckIcon,
  InboxStackIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Squares2X2Icon
} from '@heroicons/react/24/outline';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  ExecutiveCard,
  ExecutiveHero,
  ExecutiveKpiCard,
  ExecutiveNavTile,
  StatusPill
} from '@/components/executive/ExecutiveUi';
import { FormField } from '@/components/FormField';
import { PasswordField } from '@/components/PasswordField';
import { PlatformCommandCharts } from '@/components/PlatformCommandCharts';
import { Link } from '@/i18n/navigation';
import { getAuth } from '@/lib/server/auth';
import { signInAction } from '@/lib/server/auth-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized, redirectWithMessage } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const localOwnerEmail = 'omar@blinkera.local';
const localOwnerPassword = 'BlinkeraPlatform1!';

export default async function PlatformPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('PlatformCommand');
  const tAuth = await getTranslations('Auth');
  const tCommon = await getTranslations('Common');
  const query = await searchParams;
  const showLocalPrefill = process.env.NODE_ENV !== 'production';

  if (readAuthEnvironment(process.env).status !== 'configured') {
    return (
      <AuthShell area="ops" title={t('signInTitle')} lede={t('signInLede')}>
        <ToastMessage kind="error">{t('unconfigured')}</ToastMessage>
      </AuthShell>
    );
  }

  let session: Awaited<ReturnType<ReturnType<typeof getAuth>['api']['getSession']>> = null;
  try {
    session = await getAuth().api.getSession({ headers: await headers() });
  } catch (error) {
    logServerError('platform.session_unavailable', 'ops', error);
  }

  if (!session?.user) {
    return (
      <AuthShell area="auth" title={tAuth('signInTitle')} lede={tAuth('signInLede')}>
        <FormMessage error={query.error} notice={query.notice} />
        {showLocalPrefill ? (
          <p className="auth-notice">
            {t('localPrefillHint', {
              email: localOwnerEmail,
              name: 'Omar Fattouh'
            })}
          </p>
        ) : null}
        <form action={signInAction} className="auth-form">
          <input type="hidden" name="next" value="/platform" />
          <FormField
            id="email"
            label={tCommon('email')}
            required
            inputProps={{
              name: 'email',
              type: 'email',
              autoComplete: 'username',
              maxLength: 254,
              defaultValue: showLocalPrefill ? localOwnerEmail : undefined,
              placeholder: tAuth('emailPlaceholder')
            }}
          />
          <PasswordField
            id="password"
            name="password"
            label={tCommon('password')}
            autoComplete="current-password"
            placeholder={tAuth('passwordPlaceholder')}
            defaultValue={showLocalPrefill ? localOwnerPassword : undefined}
          />
          <div className="auth-actions auth-actions-stack">
            <button className="primary auth-submit" type="submit">
              {tCommon('signIn')}
            </button>
          </div>
        </form>
      </AuthShell>
    );
  }

  const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  let memberships: Awaited<ReturnType<typeof listUserOrganizations>> = [];
  try {
    memberships = await listUserOrganizations(database, { userId: session.user.id });
  } catch (error) {
    logServerError('platform.memberships_failed', 'ops', error);
  }

  const platform = memberships.find((org) => org.kind === 'platform');
  if (!platform) {
    await redirectWithMessage('/account', 'error', 'flash.opsNotLinked');
    throw new Error('Platform membership required.');
  }

  if (!isPlatformOpsRole(platform.role)) {
    await redirectWithMessage('/blinkera-ceo', 'error', 'flash.opsAdminRequired');
    throw new Error('Platform owner role required.');
  }

  try {
    await getAuth().api.setActiveOrganization({
      body: { organizationId: platform.id },
      headers: await headers()
    });
  } catch (error) {
    unstable_rethrow(error);
    logServerError('platform.activate_failed', 'ops', error);
  } finally {
    invalidateRenderCache();
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/platform');
    throw new Error('Expected identity.');
  }

  const staffMode = resolvePlatformStaffNavMode(platform.role);
  let snapshot: Awaited<ReturnType<typeof getCeoIntelligenceSnapshot>> | { status: 'unavailable' };
  try {
    snapshot = await getCeoIntelligenceSnapshot(database, { userId: session.user.id });
  } catch (error) {
    logServerError('platform.snapshot_failed', 'ops', error);
    snapshot = { status: 'unavailable' };
  }

  const metrics = snapshot.status === 'ok' ? snapshot.metrics : null;
  const funnel = [
    { name: t('chartProjects'), value: metrics?.projects ?? 0 },
    { name: t('chartOpportunities'), value: metrics?.opportunities ?? 0 },
    { name: t('chartPublished'), value: metrics?.publishedOpportunities ?? 0 },
    { name: t('chartProposals'), value: metrics?.proposals ?? 0 },
    { name: t('chartAgreements'), value: metrics?.agreements ?? 0 }
  ];
  const organizationMix = [
    { name: t('chartCustomers'), value: metrics?.customerOrganizations ?? 0 },
    { name: t('chartProviders'), value: metrics?.providerOrganizations ?? 0 },
    { name: t('chartVerifiedProviders'), value: metrics?.verifiedProviders ?? 0 }
  ];

  const desks = [
    {
      href: '/admin',
      title: t('deskOps'),
      body: t('deskOpsBody'),
      icon: <Squares2X2Icon className="h-5 w-5" />,
      stat: metrics?.projects ?? 0
    },
    {
      href: '/finance',
      title: t('deskFinance'),
      body: t('deskFinanceBody'),
      icon: <BanknotesIcon className="h-5 w-5" />,
      stat: metrics?.recordedAgreements ?? 0
    },
    {
      href: '/ops/inbox',
      title: t('deskSupport'),
      body: t('deskSupportBody'),
      icon: <InboxStackIcon className="h-5 w-5" />
    },
    {
      href: '/blinkera-ceo',
      title: t('deskCeo'),
      body: t('deskCeoBody'),
      icon: <ChartBarIcon className="h-5 w-5" />
    },
    {
      href: '/admin/commerce',
      title: t('deskCommerce'),
      body: t('deskCommerceBody'),
      icon: <ShieldCheckIcon className="h-5 w-5" />
    },
    {
      href: '/admin/platform',
      title: t('deskDirectory'),
      body: t('deskDirectoryBody'),
      icon: <BuildingOffice2Icon className="h-5 w-5" />,
      stat: (metrics?.customerOrganizations ?? 0) + (metrics?.providerOrganizations ?? 0)
    }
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
        eyebrow={identity.organizationName ?? 'Blinkera Platform'}
        title={t('title')}
        subtitle={t('lede')}
        meta={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-medium text-emerald-50">
              {identity.userName} · {identity.userEmail}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 border border-emerald-300/25 px-3 py-1 text-xs font-semibold text-emerald-100">
              {t('ownerScope')}
            </span>
          </>
        }
        actions={
          <>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-[#18442e] no-underline shadow-xs hover:bg-emerald-50 transition"
            >
              {t('deskOps')}
            </Link>
            <Link
              href="/blinkera-ceo"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-[13px] font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              {t('deskCeo')}
            </Link>
          </>
        }
      />

      {/* Executive KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6" aria-label={t('metricsLabel')}>
        <ExecutiveKpiCard
          label={t('chartProjects')}
          value={metrics?.projects ?? 0}
          icon={<BriefcaseIcon className="h-4.5 w-4.5" />}
          tone="emerald"
          href="/admin"
        />
        <ExecutiveKpiCard
          label={t('chartPublished')}
          value={metrics?.publishedOpportunities ?? 0}
          icon={<SparklesIcon className="h-4.5 w-4.5" />}
          tone="sky"
          href="/admin/opportunities"
        />
        <ExecutiveKpiCard
          label={t('chartProposals')}
          value={metrics?.proposals ?? 0}
          icon={<DocumentCheckIcon className="h-4.5 w-4.5" />}
          tone="indigo"
          href="/admin/proposals"
        />
        <ExecutiveKpiCard
          label={t('chartAgreements')}
          value={metrics?.recordedAgreements ?? 0}
          icon={<CheckBadgeIcon className="h-4.5 w-4.5" />}
          tone="emerald"
          href="/finance"
        />
      </section>

      {/* Analytics Charts */}
      <div className="mb-6">
        <PlatformCommandCharts
          funnel={funnel}
          organizationMix={organizationMix}
          emptyLabel={t('chartsEmpty')}
        />
      </div>

      {/* Command Desks Grid */}
      <ExecutiveCard
        title={t('desksTitle')}
        badge={desks.length}
        icon={<Squares2X2Icon className="h-5 w-5" />}
        action={<StatusPill label="Live Workspace" tone="emerald" />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {desks.map((desk) => (
            <ExecutiveNavTile
              key={desk.href}
              href={desk.href}
              title={desk.title}
              description={desk.body}
              icon={desk.icon}
              stat={desk.stat}
            />
          ))}
        </div>
      </ExecutiveCard>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/platform');
