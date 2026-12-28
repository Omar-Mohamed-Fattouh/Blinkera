import { pageMetadata } from '@/lib/seo';
import {
  BuildingOffice2Icon,
  FolderIcon,
  GlobeAltIcon,
  ShieldCheckIcon,
  Squares2X2Icon,
  UserGroupIcon,
  UsersIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { categoryCatalog, categoryParentGroups } from '@blinkera/domain/categories';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getPlatformAdminDirectory } from '@blinkera/database/platform-admin';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  ExecutiveCard,
  ExecutiveEmpty,
  ExecutiveHero,
  ExecutiveKpiCard,
  ExecutiveTabs,
  StatusPill
} from '@/components/executive/ExecutiveUi';
import { Link } from '@/i18n/navigation';
import { humanizeCode } from '@/lib/format-human';
import { updatePlatformMemberRoleAction } from '@/lib/server/admin-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type PlatformTab = 'overview' | 'directory' | 'governance';

function parsePlatformTab(raw?: string): PlatformTab {
  if (raw === 'directory' || raw === 'governance') return raw;
  return 'overview';
}

export default async function PlatformAdminConsolePage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; tab?: string; q?: string; kind?: string; page?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('PlatformAdmin');
  const query = await searchParams;
  const activeTab = parsePlatformTab(query.tab);
  const access = await requirePlatformWorkspace('/admin/platform');
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/ops');
    throw new Error('Expected identity.');
  }

  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 200) : '';
  const kind = query.kind === 'customer' || query.kind === 'provider' || query.kind === 'platform' ? query.kind : undefined;
  const requestedPage = typeof query.page === 'string' && /^\d{1,6}$/.test(query.page) ? Math.max(1, Number(query.page)) : 1;
  const isAr = locale === 'ar';
  const directoryHref = (page: number) => {
    const p = new URLSearchParams({ tab: 'directory', page: String(page) });
    if (search) p.set('q', search);
    if (kind) p.set('kind', kind);
    return `/admin/platform?${p.toString()}`;
  };

  let directory: Awaited<ReturnType<typeof getPlatformAdminDirectory>> | { status: 'unavailable' };
  try {
    directory = await getPlatformAdminDirectory(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: access.userId, search, kind, page: requestedPage }
    );
  } catch (error) {
    logServerError('platform_admin.directory_failed', 'admin', error);
    directory = { status: 'unavailable' };
  }

  if (directory.status === 'forbidden') {
    return (
      <DashboardShell
        area="ops"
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

  if (directory.status !== 'ok') {
    return (
      <DashboardShell
        area="ops"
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

  const statusBreakdown = [
    { label: t('statusAwaitingReview'), value: directory.projectsByStatus.awaitingReview, tone: 'amber' as const },
    { label: t('statusApproved'), value: directory.projectsByStatus.approved, tone: 'emerald' as const },
    { label: t('statusActive'), value: directory.projectsByStatus.active, tone: 'sky' as const },
    { label: t('statusDraft'), value: directory.projectsByStatus.draft, tone: 'slate' as const },
    { label: t('statusSubmitted'), value: directory.projectsByStatus.submitted, tone: 'indigo' as const },
    { label: t('statusUnderAnalysis'), value: directory.projectsByStatus.underAnalysis, tone: 'indigo' as const },
    { label: t('statusNeedsClarification'), value: directory.projectsByStatus.needsClarification, tone: 'amber' as const },
    { label: t('statusCompleted'), value: directory.projectsByStatus.completed, tone: 'emerald' as const },
    { label: t('statusCancelled'), value: directory.projectsByStatus.cancelled, tone: 'rose' as const }
  ];

  return (
    <DashboardShell
      area="ops"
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
        eyebrow="Platform Governance & Directory"
        title={t('title')}
        subtitle={t('lede')}
        actions={
          <>
            <Link
              href="/ops/audit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-4 py-2 text-[13px] font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              {t('openAudit')}
            </Link>
            <Link
              href="/admin/verification"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-[#18442e] no-underline shadow-xs hover:bg-emerald-50 transition"
            >
              {t('openVerification')}
            </Link>
          </>
        }
      />

      {directory.simulatedAccountCount > 0 ? (
        <p role="note" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {isAr
            ? `تتضمن بيانات هذه المنصة ${directory.simulatedAccountCount} حساباً من المحاكاة المحلية، بالإضافة إلى الحسابات الأخرى. هذه الحسابات ليست عملاء حقيقيين.`
            : `This platform includes ${directory.simulatedAccountCount} accounts from the local simulation alongside other accounts. These simulated accounts are not real customers.`}
        </p>
      ) : null}

      {/* Always-visible 6-card platform inventory bar */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5 mb-6" aria-label={t('totalsLabel')}>
        <ExecutiveKpiCard
          label={t('customers')}
          value={directory.totals.customers}
          hint={directory.simulatedAccountCount > 0
            ? (isAr ? 'تشمل حسابات المحاكاة المحلية' : 'Includes local simulation accounts')
            : t('syntheticHint', { count: directory.totals.syntheticCustomers })}
          icon={<BuildingOffice2Icon className="h-4 w-4" />}
          tone="emerald"
        />
        <ExecutiveKpiCard
          label={t('providers')}
          value={directory.totals.providers}
          hint={directory.simulatedAccountCount > 0
            ? (isAr ? 'تشمل حسابات المحاكاة المحلية' : 'Includes local simulation accounts')
            : t('syntheticHint', { count: directory.totals.syntheticProviders })}
          icon={<GlobeAltIcon className="h-4 w-4" />}
          tone="indigo"
        />
        <ExecutiveKpiCard
          label={t('users')}
          value={directory.totals.users}
          hint={directory.simulatedAccountCount > 0
            ? (isAr ? `منها ${directory.simulatedAccountCount} حساب محاكاة` : `Includes ${directory.simulatedAccountCount} simulation accounts`)
            : t('syntheticUsersHint', { count: directory.totals.syntheticUsers })}
          icon={<UsersIcon className="h-4 w-4" />}
          tone="sky"
        />
        <ExecutiveKpiCard
          label={t('projects')}
          value={directory.totals.projects}
          hint={t('requirementsHint', { count: directory.totals.requirements })}
          icon={<FolderIcon className="h-4 w-4" />}
          tone="amber"
        />
        <ExecutiveKpiCard
          label={t('listedProviders')}
          value={directory.totals.listedProviders}
          hint={t('opportunitiesHint', { count: directory.totals.opportunities })}
          icon={<ShieldCheckIcon className="h-4 w-4" />}
          tone="emerald"
        />
        <ExecutiveKpiCard
          label={t('platformOrgs')}
          value={directory.totals.platform}
          icon={<Squares2X2Icon className="h-4 w-4" />}
          tone="slate"
        />
      </section>

      <ExecutiveTabs
        activeId={activeTab}
        tabs={[
          {
            id: 'overview',
            label: 'Projects & Staff',
            href: '/admin/platform?tab=overview',
            icon: <FolderIcon className="h-4 w-4" />,
            badge: directory.totals.projects,
            description:
              'Monitor project lifecycle breakdown, projects awaiting buyer handoff, and manage platform staff seat roles.'
          },
          {
            id: 'directory',
            label: 'Organizations & Users',
            href: '/admin/platform?tab=directory',
            icon: <UsersIcon className="h-4 w-4" />,
            badge: directory.directoryPagination.organizations + directory.directoryPagination.users,
            description:
              'Inspect recently onboarded customer companies, providers, and verified user accounts.'
          },
          {
            id: 'governance',
            label: 'Taxonomy & Provisioning',
            href: '/admin/platform?tab=governance',
            icon: <Squares2X2Icon className="h-4 w-4" />,
            badge: categoryParentGroups.length,
            description:
              'Browse Blinkera service categories and navigate to staff invitations and provider verification.'
          }
        ]}
      />

      {/* TAB 1: Projects & Staff */}
      {activeTab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <ExecutiveCard
              title={t('projectsByStatus')}
              subtitle={t('projectsByStatusCopy')}
              icon={<FolderIcon className="h-5 w-5" />}
              className="xl:col-span-6"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {statusBreakdown.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-200/75 bg-slate-50/50 p-3 flex flex-col items-center justify-center gap-1.5 min-w-0"
                  >
                    <div className="text-xl font-bold text-slate-900 tabular-nums leading-none">
                      {item.value}
                    </div>
                    <StatusPill label={item.label} tone={item.tone} />
                  </div>
                ))}
              </div>
            </ExecutiveCard>

            <ExecutiveCard
              title={t('awaitingReviewSample')}
              subtitle={t('awaitingReviewSampleCopy')}
              badge={directory.awaitingReviewSample.length}
              icon={<ShieldCheckIcon className="h-5 w-5" />}
              flush
              className="xl:col-span-6"
            >
              {directory.awaitingReviewSample.length === 0 ? (
                <ExecutiveEmpty title={t('awaitingReviewEmpty')} />
              ) : (
                <div className="divide-y divide-slate-100">
                  {directory.awaitingReviewSample.map((row) => (
                    <div key={row.id} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/60 transition">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{row.name}</div>
                        <div className="text-xs text-slate-500">
                          {row.organizationName}
                        </div>
                      </div>
                      <div className="shrink-0 text-xs font-bold text-[#18442e] bg-emerald-50 border border-emerald-200/70 rounded-lg px-2.5 py-1">
                        {row.budget || '—'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ExecutiveCard>
          </div>

          <ExecutiveCard
            title={t('platformStaff')}
            subtitle={t(directory.canManagePlatformRoles ? 'roleWriteHint' : 'readOnlyHint')}
            badge={directory.platformMembers.length}
            icon={<UserGroupIcon className="h-5 w-5" />}
            flush
          >
            {directory.platformMembers.length === 0 ? (
              <ExecutiveEmpty title={t('platformStaffEmpty')} />
            ) : (
              <div className="divide-y divide-slate-100">
                {directory.platformMembers.map((row) => (
                  <div
                    key={row.memberId}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/60 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-9 w-9 rounded-full bg-[#18442e] text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {(row.name || row.email).slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {row.name || row.email}
                          </span>
                          <StatusPill label={humanizeCode(row.role)} tone="emerald" />
                        </div>
                        <div className="text-xs text-slate-500 truncate">{row.email}</div>
                      </div>
                    </div>

                    {directory.canManagePlatformRoles ? (
                      <form action={updatePlatformMemberRoleAction} className="flex items-center gap-2">
                        <input type="hidden" name="memberId" value={row.memberId} />
                        <select name="nextRole" defaultValue={row.role} className="!w-auto !py-1.5 !px-3 !text-xs !rounded-xl">
                          <option value="owner">{t('roleOwner')}</option>
                          <option value="admin">{t('roleAdmin')}</option>
                          <option value="member">{t('roleMember')}</option>
                          <option value="finance">{t('roleFinance')}</option>
                          <option value="support">{t('roleSupport')}</option>
                        </select>
                        <button type="submit" className="button ghost !py-1.5 !px-3 !text-xs !rounded-xl">
                          {t('updateRole')}
                        </button>
                      </form>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </ExecutiveCard>
        </div>
      ) : null}

      {/* TAB 2: Organizations & Users */}
      {activeTab === 'directory' ? (
        <div className="space-y-4">
          <form method="get" action={`/${locale}/admin/platform`} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="tab" value="directory" />
            <label className="flex-1 min-w-[200px] text-sm">
              {isAr ? 'بحث' : 'Search'}
              <input name="q" type="search" defaultValue={search} maxLength={200}
                placeholder={isAr ? 'الاسم أو البريد الإلكتروني أو المؤسسة' : 'Name, email, or organization'}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
            </label>
            <label className="text-sm">
              {isAr ? 'نوع الحساب' : 'Account type'}
              <select name="kind" defaultValue={kind ?? ''} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2">
                <option value="">{isAr ? 'الكل' : 'All'}</option>
                <option value="customer">{isAr ? 'المشترون' : 'Buyers'}</option>
                <option value="provider">{isAr ? 'الموردون' : 'Providers'}</option>
                <option value="platform">{isAr ? 'فريق بلينكيرا' : 'Blinkera team'}</option>
              </select>
            </label>
            <button type="submit" className="button primary">{isAr ? 'بحث' : 'Search'}</button>
            {search || kind ? <Link href="/admin/platform?tab=directory" className="button ghost">{isAr ? 'مسح التصفية' : 'Clear filters'}</Link> : null}
          </form>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          <ExecutiveCard
            title={isAr ? 'المؤسسات' : 'Organizations'}
            badge={directory.directoryPagination.organizations}
            icon={<BuildingOffice2Icon className="h-5 w-5" />}
            flush
          >
            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {directory.organizations.length === 0 ? <p className="px-5 py-4 text-sm text-slate-500">{isAr ? 'لا توجد مؤسسات في هذه الصفحة' : 'No organizations on this page'}</p> : null}
              {directory.organizations.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/60 transition">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{row.name}</div>
                    <div className="text-xs text-slate-400 truncate">@{row.slug}</div>
                  </div>
                  <StatusPill
                    label={humanizeCode(row.kind)}
                    tone={row.kind === 'platform' ? 'emerald' : row.kind === 'provider' ? 'indigo' : 'sky'}
                  />
                </div>
              ))}
            </div>
          </ExecutiveCard>

          <ExecutiveCard
            title={t('users')}
            badge={directory.directoryPagination.users}
            icon={<UsersIcon className="h-5 w-5" />}
            flush
          >
            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {directory.users.length === 0 ? <p className="px-5 py-4 text-sm text-slate-500">{isAr ? 'لا يوجد مستخدمون في هذه الصفحة' : 'No users on this page'}</p> : null}
              {directory.users.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/60 transition">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{row.name || row.email}</div>
                    <div className="text-xs text-slate-500 truncate">{row.email}</div>
                  </div>
                  <StatusPill
                    label={row.emailVerified ? t('verified') : t('unverified')}
                    tone={row.emailVerified ? 'emerald' : 'amber'}
                  />
                </div>
              ))}
            </div>
          </ExecutiveCard>
        </div>
        <nav aria-label={isAr ? 'صفحات الدليل' : 'Directory pages'} className="flex items-center justify-between gap-3">
          {requestedPage > 1 ? <Link className="button ghost" href={directoryHref(requestedPage - 1)}>{isAr ? 'السابق' : 'Previous'}</Link> : <span />}
          <span className="text-sm text-slate-600">
            {isAr ? `صفحة ${requestedPage} من ${directory.directoryPagination.pages}` : `Page ${requestedPage} of ${directory.directoryPagination.pages}`}
          </span>
          {requestedPage < directory.directoryPagination.pages ? <Link className="button ghost" href={directoryHref(requestedPage + 1)}>{isAr ? 'التالي' : 'Next'}</Link> : <span />}
        </nav>
        </div>
      ) : null}

      {/* TAB 3: Taxonomy & Provisioning */}
      {activeTab === 'governance' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <ExecutiveCard
            title={t('categoryCatalog')}
            subtitle={t('categoryCounts', { groups: categoryParentGroups.length, leaves: categoryCatalog.length })}
            icon={<Squares2X2Icon className="h-5 w-5" />}
            className="xl:col-span-8"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {categoryParentGroups.slice(0, 12).map((group) => (
                <div
                  key={group.slug}
                  className="rounded-xl border border-slate-200/75 bg-slate-50/50 px-3.5 py-3"
                >
                  <div className="text-[13px] font-semibold text-slate-900 leading-snug">{group.label}</div>
                </div>
              ))}
            </div>
          </ExecutiveCard>

          <ExecutiveCard
            title={t('mutationsTitle')}
            subtitle={t('mutationsCopy')}
            icon={<ShieldCheckIcon className="h-5 w-5" />}
            className="xl:col-span-4"
          >
            <div className="flex flex-col gap-2.5">
              <Link className="button primary w-full text-center" href="/account">
                {t('openInvites')}
              </Link>
              <Link className="button ghost w-full text-center" href="/admin/verification">
                {t('openVerification')}
              </Link>
              <Link className="button ghost w-full text-center" href="/admin">
                {t('backAdmin')}
              </Link>
            </div>
          </ExecutiveCard>
        </div>
      ) : null}
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/admin/platform');
