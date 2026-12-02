import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getCategorySourcingRole } from '@blinkera/domain/categories';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listOpenClarificationsForCustomer } from '@blinkera/database/requirements';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { answerRequirementClarificationAction } from '@/lib/server/clarification-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ClarificationsPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; projectId?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Clarifications');
  const query = await searchParams;

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('title')} status={access.status} area="customer" />;
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let forbidden = false;
  let unavailable = false;
  let rows: Array<{
    requirementId: string;
    title: string;
    categorySlug: string | null;
    priority: string;
    status: string;
    clarificationQuestion: string | null;
    clarificationAnswer: string | null;
    clarificationAskedAt: Date | null;
    clarificationAnsweredAt: Date | null;
    projectId: string;
    projectName: string;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await listOpenClarificationsForCustomer(database, {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId: query.projectId,
      limit: 50
    });
    if (result.status === 'forbidden') {
      forbidden = true;
    } else {
      rows = result.rows;
    }
  } catch (error) {
    logServerError('clarifications.list_failed', 'customer', error);
    unavailable = true;
  }

  return (
    <DashboardShell
      area="customer"
      title={t('title')}
      lede={forbidden ? t('forbidden') : t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      {forbidden ? (
        <p><Link href="/account">{t('openAccount')}</Link></p>
      ) : (
        <>
          <p className="notice">{t('honesty')}</p>
          {unavailable ? <p className="error" role="alert">{t('unavailable')}</p> : null}
          {rows.length === 0 ? (
            <p className="notice">{t('empty')}</p>
          ) : (
            <ul className="ops-card-list">
              {rows.map((row) => (
                <li key={row.requirementId} className="ops-work-card">
                  <div className="ops-work-card-head">
                    <div>
                      <p className="ops-work-kicker">{row.projectName}</p>
                      <h3>{row.title}</h3>
                      <p className="ops-work-meta">
                        {row.categorySlug ?? t('uncategorized')}
                        {' · '}
                        {getCategorySourcingRole(row.categorySlug)}
                      </p>
                    </div>
                    <Link className="button ghost" href={`/projects/${row.projectId}`}>{t('openProject')}</Link>
                  </div>
                  <div className="ops-analysis-panel">
                    <p className="ops-analysis-kicker">{t('opsQuestion')}</p>
                    <p>{row.clarificationQuestion}</p>
                  </div>
                  <form action={answerRequirementClarificationAction} className="ops-req-form">
                    <input type="hidden" name="requirementId" value={row.requirementId} />
                    <label>
                      <span>{t('yourAnswer')}</span>
                      <textarea name="answer" required minLength={8} maxLength={2000} rows={4} />
                    </label>
                    <button className="primary" type="submit">{t('submitAnswer')}</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <div className="dash-action-buttons mt-6">
            <Link href="/projects" className="button ghost">{t('backProjects')}</Link>
          </div>
        </>
      )}
    </DashboardShell>
  );
}
