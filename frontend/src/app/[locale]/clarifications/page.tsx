import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getCategorySourcingRole } from '@blinkera/domain/categories';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listOpenClarificationsForCustomer } from '@blinkera/database/requirements';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { ClarificationRow } from '@/components/project-workspace/ClarificationRow';
import { previewLine } from '@/components/project-workspace/analysis-display';
import { Link } from '@/i18n/navigation';
import { answerRequirementClarificationAction } from '@/lib/server/clarification-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { ToastMessage } from '@/components/ToastMessage';

class NoCompanyYet extends Error {}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function formatAskedAt(value: Date | null, locale: string): string | null {
  if (!value) return null;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(value);
}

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
    messages: Array<{
      id: string;
      authorKind: string;
      body: string;
      createdAt: Date;
    }>;
  }> = [];

  // Without a company yet there are no clarifications; the page still renders empty.
  try {
    if (access.status !== 'ready') {
      throw new NoCompanyYet();
    }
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
    if (error instanceof NoCompanyYet) {
      rows = [];
    } else {
      logServerError('clarifications.list_failed', 'customer', error);
      unavailable = true;
    }
  }

  const pendingCount = rows.length;

  return (
    <DashboardShell
      area="customer"
      title={t('title')}
      lede={forbidden ? t('forbidden') : t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      heroCompact
    >
      <FormMessage error={query.error} notice={query.notice} />
      {forbidden ? (
        <p><Link href="/account">{t('openAccount')}</Link></p>
      ) : (
        <div className="pw">
          <section className="pw-metrics" aria-label={t('title')}>
            <article className="pw-metric">
              <span className="pw-metric-label">{t('metricOpen')}</span>
              <strong>{pendingCount}</strong>
              <span className="pw-metric-hint">{t('metricOpenHint')}</span>
            </article>
            <article className="pw-metric">
              <span className="pw-metric-label">{t('honesty')}</span>
              <strong className="pw-metric-soft">{t('honestyShort')}</strong>
            </article>
          </section>

          {unavailable ? <ToastMessage kind="error">{t('unavailable')}</ToastMessage> : null}

          {rows.length === 0 ? (
            <p className="notice">{t('empty')}</p>
          ) : (
            <ul className="pw-clarify-list">
              {rows.map((row) => {
                const latestOps = [...row.messages].reverse().find((message) => message.authorKind === 'ops');
                const question = latestOps?.body ?? row.clarificationQuestion ?? '';
                const askedLabel = formatAskedAt(row.clarificationAskedAt, locale);
                return (
                  <ClarificationRow
                    key={row.requirementId}
                    kicker={row.projectName}
                    title={row.title}
                    meta={[
                      row.categorySlug ?? t('uncategorized'),
                      getCategorySourcingRole(row.categorySlug),
                      askedLabel
                    ].filter(Boolean).join(' · ')}
                    preview={previewLine(question, 140)}
                    expandLabel={t('showThread')}
                    collapseLabel={t('hideThread')}
                    openProject={(
                      <Link className="button ghost" href={`/projects/${row.projectId}`}>
                        {t('openProject')}
                      </Link>
                    )}
                    thread={(
                      <div className="pw-clarify-thread">
                        <p className="pw-clarify-kicker">{t('threadHeading')}</p>
                        {row.messages.length > 0 ? (
                          <ul className="pw-clarify-messages">
                            {row.messages.map((message) => (
                              <li key={message.id} className={`pw-clarify-message is-${message.authorKind}`}>
                                <div className="pw-clarify-message-meta">
                                  <strong>
                                    {message.authorKind === 'ops' ? t('opsAuthor') : t('customerAuthor')}
                                  </strong>
                                  <span>
                                    {new Intl.DateTimeFormat(locale, {
                                      dateStyle: 'medium',
                                      timeStyle: 'short'
                                    }).format(message.createdAt)}
                                  </span>
                                </div>
                                <p>{message.body}</p>
                              </li>
                            ))}
                          </ul>
                        ) : row.clarificationQuestion ? (
                          <p className="pw-body">{row.clarificationQuestion}</p>
                        ) : null}
                      </div>
                    )}
                    answerForm={(
                      <form action={answerRequirementClarificationAction} className="pw-clarify-form">
                        <input type="hidden" name="requirementId" value={row.requirementId} />
                        <label>
                          <span>{t('yourAnswer')}</span>
                          <textarea name="answer" required minLength={8} maxLength={2000} rows={3} />
                        </label>
                        <button className="primary" type="submit">{t('submitAnswer')}</button>
                      </form>
                    )}
                  />
                );
              })}
            </ul>
          )}

          <div className="dash-action-buttons">
            <Link href="/projects" className="button ghost">{t('backProjects')}</Link>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/clarifications');
