import { getTranslations, setRequestLocale } from 'next-intl/server';
import { categoryCatalog, categoryParentGroups } from '@blinkera/domain/categories';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getPlatformAdminDirectory } from '@blinkera/database/platform-admin';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { updatePlatformMemberRoleAction } from '@/lib/server/admin-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function PlatformAdminConsolePage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('PlatformAdmin');
  const query = await searchParams;
  const access = await requirePlatformWorkspace('/admin/platform');
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/ops');
    throw new Error('Expected identity.');
  }

  let directory: Awaited<ReturnType<typeof getPlatformAdminDirectory>> | { status: 'unavailable' };
  try {
    directory = await getPlatformAdminDirectory(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: access.userId }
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
        <p className="error">{t('unavailable')}</p>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell
      area="ops"
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="notice">{directory.honesty}</p>
      <p className="muted">{t(directory.canManagePlatformRoles ? 'roleWriteHint' : 'readOnlyHint')}</p>

      <section className="dash-metrics" aria-label={t('totalsLabel')}>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('customers')}</p>
          <p className="dash-metric-value">{directory.totals.customers}</p>
          <p className="dash-metric-hint">{t('syntheticHint', { count: directory.totals.syntheticCustomers })}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('providers')}</p>
          <p className="dash-metric-value">{directory.totals.providers}</p>
          <p className="dash-metric-hint">{t('syntheticHint', { count: directory.totals.syntheticProviders })}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('users')}</p>
          <p className="dash-metric-value">{directory.totals.users}</p>
          <p className="dash-metric-hint">{t('syntheticUsersHint', { count: directory.totals.syntheticUsers })}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('projects')}</p>
          <p className="dash-metric-value">{directory.totals.projects}</p>
          <p className="dash-metric-hint">{t('requirementsHint', { count: directory.totals.requirements })}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('listedProviders')}</p>
          <p className="dash-metric-value">{directory.totals.listedProviders}</p>
          <p className="dash-metric-hint">{t('opportunitiesHint', { count: directory.totals.opportunities })}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('platformOrgs')}</p>
          <p className="dash-metric-value">{directory.totals.platform}</p>
        </article>
      </section>

      <section className="dash-panel mt-6">
        <h2>{t('projectsByStatus')}</h2>
        <p className="notice">{t('projectsByStatusCopy')}</p>
        <ul className="summary-list">
          <li>{t('statusAwaitingReview')}: <strong>{directory.projectsByStatus.awaitingReview}</strong></li>
          <li>{t('statusApproved')}: <strong>{directory.projectsByStatus.approved}</strong></li>
          <li>{t('statusDraft')}: <strong>{directory.projectsByStatus.draft}</strong></li>
          <li>{t('statusSubmitted')}: <strong>{directory.projectsByStatus.submitted}</strong></li>
          <li>{t('statusUnderAnalysis')}: <strong>{directory.projectsByStatus.underAnalysis}</strong></li>
          <li>{t('statusNeedsClarification')}: <strong>{directory.projectsByStatus.needsClarification}</strong></li>
          <li>{t('statusActive')}: <strong>{directory.projectsByStatus.active}</strong></li>
          <li>{t('statusCompleted')}: <strong>{directory.projectsByStatus.completed}</strong></li>
          <li>{t('statusCancelled')}: <strong>{directory.projectsByStatus.cancelled}</strong></li>
        </ul>
      </section>

      <section className="dash-panel mt-6">
        <h2>{t('awaitingReviewSample')}</h2>
        <p className="muted">{t('awaitingReviewSampleCopy')}</p>
        {directory.awaitingReviewSample.length === 0 ? (
          <p className="notice">{t('awaitingReviewEmpty')}</p>
        ) : (
          <ul className="summary-list">
            {directory.awaitingReviewSample.map((row) => (
              <li key={row.id}>
                <strong>{row.name}</strong>
                <span className="muted">
                  {' · '}
                  {row.organizationName}
                  {' · '}
                  {row.budget || '—'}
                  {' · '}
                  {row.organizationSlug}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="dash-panel mt-6">
        <h2>{t('platformStaff')}</h2>
        {directory.platformMembers.length === 0 ? (
          <p className="notice">{t('platformStaffEmpty')}</p>
        ) : (
          <ul className="summary-list">
            {directory.platformMembers.map((row) => (
              <li key={row.memberId}>
                <strong>{row.name || row.email}</strong>
                <span className="muted"> · {row.email} · {row.role}</span>
                {directory.canManagePlatformRoles ? (
                  <form action={updatePlatformMemberRoleAction} className="inline-form mt-2">
                    <input type="hidden" name="memberId" value={row.memberId} />
                    <select name="nextRole" defaultValue={row.role}>
                      <option value="owner">{t('roleOwner')}</option>
                      <option value="admin">{t('roleAdmin')}</option>
                      <option value="member">{t('roleMember')}</option>
                      <option value="finance">{t('roleFinance')}</option>
                      <option value="support">{t('roleSupport')}</option>
                    </select>
                    <button type="submit" className="button ghost">{t('updateRole')}</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="dash-panel mt-6">
        <h2>{t('recentOrganizations')}</h2>
        <ul className="summary-list">
          {directory.organizations.map((row) => (
            <li key={row.id}>
              <strong>{row.name}</strong>
              <span className="muted"> · {row.kind} · {row.slug}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="dash-panel mt-6">
        <h2>{t('recentUsers')}</h2>
        <ul className="summary-list">
          {directory.users.map((row) => (
            <li key={row.id}>
              <strong>{row.name || row.email}</strong>
              <span className="muted">
                {' · '}
                {row.email}
                {' · '}
                {row.emailVerified ? t('verified') : t('unverified')}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="dash-panel mt-6">
        <h2>{t('categoryCatalog')}</h2>
        <p className="notice">{t('categoryCatalogHint')}</p>
        <p className="muted">{t('categoryCounts', { groups: categoryParentGroups.length, leaves: categoryCatalog.length })}</p>
        <ul className="summary-list">
          {categoryParentGroups.slice(0, 12).map((group) => (
            <li key={group.slug}>
              <strong>{group.label}</strong>
              <span className="muted"> · {group.slug}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="dash-panel mt-6">
        <h2>{t('mutationsTitle')}</h2>
        <p className="notice">{t('mutationsCopy')}</p>
        <div className="dash-action-buttons">
          <Link className="button primary" href="/account">{t('openInvites')}</Link>
          <Link className="button ghost" href="/admin/verification">{t('openVerification')}</Link>
        </div>
      </section>

      <div className="dash-action-buttons mt-6">
        <Link className="button ghost" href="/admin">{t('backAdmin')}</Link>
        <Link className="button ghost" href="/ops/audit">{t('openAudit')}</Link>
      </div>
    </DashboardShell>
  );
}
