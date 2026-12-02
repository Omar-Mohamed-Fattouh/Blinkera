import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getCustomerNegotiationThread } from '@blinkera/database/negotiations';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { postCustomerNegotiationAction } from '@/lib/server/negotiation-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function NegotiationThreadPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; threadId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const [{ locale, threadId }, query] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  const t = await getTranslations('Negotiations');

  if (!z.uuid().safeParse(threadId).success) {
    notFound();
  }

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('detailTitle')} status={access.status} area="customer" />;
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let result: Awaited<ReturnType<typeof getCustomerNegotiationThread>> | { status: 'unavailable' };
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    result = await getCustomerNegotiationThread(database, {
      userId: access.userId,
      organizationId: access.organizationId,
      threadId
    });
  } catch (error) {
    logServerError('negotiations.read_failed', 'customer', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <DashboardShell
        area="customer"
        title={t('detailTitle')}
        lede={t('unavailable')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p className="error" role="alert">{t('unavailable')}</p>
      </DashboardShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <DashboardShell
        area="customer"
        title={t('detailTitle')}
        lede={t('forbidden')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p><Link href="/account">{t('openAccount')}</Link></p>
      </DashboardShell>
    );
  }
  if (result.status !== 'ok') {
    notFound();
  }

  return (
    <DashboardShell
      area="customer"
      title={result.projectName}
      lede={t('detailLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <ul className="summary-list">
        <li><strong>{t('provider')}:</strong> {result.providerName}</li>
        <li><strong>{t('status')}:</strong> {result.thread.status}</li>
      </ul>
      <ul className="summary-list">
        {result.messages.map((message) => (
          <li key={message.id}>
            <strong>{message.authorKind}</strong>
            <span className="muted"> · {message.createdAt.toISOString()}</span>
            <div>{message.body}</div>
          </li>
        ))}
      </ul>
      {result.thread.status === 'open' ? (
        <form action={postCustomerNegotiationAction} className="stack-form">
          <input type="hidden" name="threadId" value={result.thread.id} />
          <label>
            {t('messageLabel')}
            <textarea name="body" rows={3} required minLength={1} maxLength={2000} />
          </label>
          <div className="actions">
            <button className="primary" type="submit">{t('postMessage')}</button>
          </div>
        </form>
      ) : (
        <p className="notice">{t('closed')}</p>
      )}
      <div className="dash-action-buttons">
        <Link className="button ghost" href="/negotiations">{t('backList')}</Link>
      </div>
    </DashboardShell>
  );
}
