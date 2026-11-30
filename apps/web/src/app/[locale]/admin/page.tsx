import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  listOpportunitiesForOps,
  listProjectsWithoutOpportunity
} from '@blinkera/database/opportunities';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';
import { prepareOpportunityAction } from '@/lib/server/admin-actions';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Admin');
  const query = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return (
      <AuthShell area="ops" title={t('title')} lede={t('verifiedRequired')}>
        <p className="error" role="alert">{t('verifyFirst')}</p>
      </AuthShell>
    );
  }

  let forbidden = false;
  let unavailable = false;
  let readyProjects: Array<{
    id: string;
    name: string;
    organizationName: string;
    objective: string;
  }> = [];
  let recentOpportunities: Array<{
    id: string;
    title: string;
    status: string;
    customerOrganizationName: string;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const [projectsResult, opportunitiesResult] = await Promise.all([
      listProjectsWithoutOpportunity(database, { userId: access.userId, limit: 50 }),
      listOpportunitiesForOps(database, { userId: access.userId, limit: 20 })
    ]);
    if (projectsResult.status === 'forbidden' || opportunitiesResult.status === 'forbidden') {
      forbidden = true;
    } else {
      if (projectsResult.status === 'ok') {
        readyProjects = projectsResult.rows;
      }
      if (opportunitiesResult.status === 'ok') {
        recentOpportunities = opportunitiesResult.rows;
      }
    }
  } catch (error) {
    logServerError('admin.overview_failed', 'admin', error);
    unavailable = true;
  }

  if (forbidden) {
    return (
      <AuthShell area="ops" title={t('title')} lede={t('platformRequired')}>
        <p className="notice">{t('notLinked')}</p>
        <p><Link href="/account">{t('backAccount')}</Link></p>
      </AuthShell>
    );
  }

  return (
    <AuthShell area="ops" title={t('title')} lede={t('lede')}>
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error" role="alert">{t('dataFailed')}</p> : null}

      <h2>{t('approvedHeading')}</h2>
      {readyProjects.length === 0 ? (
        <p className="notice">{t('noneWaiting')}</p>
      ) : (
        <ul className="summary-list">
          {readyProjects.map((project) => (
            <li key={project.id}>
              <strong>{project.name}</strong>
              <span className="muted"> · {project.organizationName}</span>
              <div>{project.objective}</div>
              <form action={prepareOpportunityAction}>
                <input type="hidden" name="projectId" value={project.id} />
                <div className="actions">
                  <button className="primary" type="submit">{t('prepare')}</button>
                </div>
              </form>
            </li>
          ))}
        </ul>
      )}

      <h2>{t('recentHeading')}</h2>
      {recentOpportunities.length === 0 ? (
        <p className="notice">{t('noneYet')}</p>
      ) : (
        <ul className="summary-list">
          {recentOpportunities.map((opportunity) => (
            <li key={opportunity.id}>
              <Link href={`/admin/opportunities/${opportunity.id}`}><strong>{opportunity.title}</strong></Link>
              <span className="muted"> · {opportunity.status} · {opportunity.customerOrganizationName}</span>
            </li>
          ))}
        </ul>
      )}
      <p>
        <Link href="/admin/opportunities">{t('allOpportunities')}</Link>
        {' · '}
        <Link href="/admin/proposals">{t('allProposals')}</Link>
      </p>
    </AuthShell>
  );
}
