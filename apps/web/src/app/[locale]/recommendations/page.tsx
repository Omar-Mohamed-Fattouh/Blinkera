import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listCustomerRecommendations } from '@blinkera/database/proposals';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function parseRisks(value: string | null): string[] {
  if (!value) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export default async function RecommendationsPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; projectId?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Recommendations');
  const query = await searchParams;

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('title')} status={access.status} />;
  }

  let forbidden = false;
  let unavailable = false;
  let rows: Array<{
    proposalId: string;
    projectId: string;
    projectName: string;
    opportunityId: string;
    opportunityTitle: string;
    providerName: string;
    priceAmount: string;
    currency: string;
    deliveryTimeline: string;
    commercialTerms: string;
    summary: string;
    shortlistReason: string;
    shortlistedAt: Date;
    evaluationAdapter: string | null;
    evaluationScore: number | null;
    evaluationSummary: string | null;
    evaluationRisksJson: string | null;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await listCustomerRecommendations(database, {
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
    logServerError('recommendations.list_failed', 'customer', error);
    unavailable = true;
  }

  if (forbidden) {
    return (
      <AuthShell area="customer" title={t('title')} lede={t('forbidden')}>
        <p><Link href="/account">{t('openAccount')}</Link></p>
      </AuthShell>
    );
  }

  return (
    <AuthShell area="customer" title={t('title')} lede={t('lede')} wide>
      <FormMessage error={query.error} notice={query.notice} />
      <p className="notice">{t('honesty')}</p>
      {unavailable ? <p className="error" role="alert">{t('unavailable')}</p> : null}
      {rows.length === 0 ? (
        <p className="notice">{t('empty')}</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t('project')}</th>
                <th>{t('provider')}</th>
                <th>{t('price')}</th>
                <th>{t('delivery')}</th>
                <th>{t('score')}</th>
                <th>{t('blinkeraNote')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const risks = parseRisks(row.evaluationRisksJson);
                return (
                  <tr key={row.proposalId}>
                    <td>
                      <Link href={`/projects/${row.projectId}`} className="font-semibold no-underline">
                        {row.projectName}
                      </Link>
                      <div className="muted">{row.opportunityTitle}</div>
                    </td>
                    <td>{row.providerName}</td>
                    <td>{row.currency} {row.priceAmount}</td>
                    <td>{row.deliveryTimeline}</td>
                    <td>
                      {row.evaluationScore !== null ? (
                        <>
                          {row.evaluationScore}/100
                          <div className="muted">{row.evaluationAdapter}</div>
                        </>
                      ) : (
                        t('noScore')
                      )}
                    </td>
                    <td>
                      <div>{row.shortlistReason}</div>
                      {risks.length > 0 ? (
                        <div className="muted">{t('risks')}: {risks.slice(0, 2).join(' · ')}</div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-6">
        <Link href="/projects" className="text-link">{t('backProjects')}</Link>
      </p>
    </AuthShell>
  );
}
