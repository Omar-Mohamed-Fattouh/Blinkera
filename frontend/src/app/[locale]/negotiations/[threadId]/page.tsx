import { pageMetadata } from '@/lib/seo';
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
import { getCustomerNegotiationViaMarketplaceApi } from '@/lib/server/marketplace-api';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type NegotiationView = {
  projectName: string;
  providerName: string;
  thread: { id: string; status: string };
  messages: Array<{ id: string; authorKind: string; body: string; createdAt: string }>;
};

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

  let view: NegotiationView | null = null;
  let forbidden = false;
  let unavailable = false;
  let missing = false;

  try {
    const nest = await getCustomerNegotiationViaMarketplaceApi(threadId);
    if (nest.status === 'ok') {
      view = {
        projectName: nest.thread.projectName,
        providerName: nest.thread.providerName,
        thread: { id: nest.thread.id, status: nest.thread.status },
        messages: nest.messages
      };
    } else if (nest.status === 'forbidden') {
      forbidden = true;
    } else if (nest.status === 'not_found') {
      missing = true;
    } else {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      const result = await getCustomerNegotiationThread(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        threadId
      });
      if (result.status === 'forbidden') {
        forbidden = true;
      } else if (result.status === 'not_found') {
        missing = true;
      } else if (result.status === 'ok') {
        view = {
          projectName: result.projectName,
          providerName: result.providerName,
          thread: { id: result.thread.id, status: result.thread.status },
          messages: result.messages.map((message) => ({
            id: message.id,
            authorKind: message.authorKind,
            body: message.body,
            createdAt: message.createdAt.toISOString()
          }))
        };
      }
    }
  } catch (error) {
    logServerError('negotiations.read_failed', 'customer', error);
    unavailable = true;
  }

  if (unavailable) {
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
        <ToastMessage kind="error">{t('unavailable')}</ToastMessage>
      </DashboardShell>
    );
  }
  if (forbidden) {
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
  if (missing || !view) {
    notFound();
  }

  return (
    <DashboardShell
      area="customer"
      title={view.projectName}
      lede={t('detailLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <ul className="summary-list">
        <li><strong>{t('provider')}:</strong> {view.providerName}</li>
        <li><strong>{t('status')}:</strong> {view.thread.status}</li>
      </ul>
      <ul className="summary-list">
        {view.messages.map((message) => (
          <li key={message.id}>
            <strong>{message.authorKind}</strong>
            <span className="muted"> · {message.createdAt}</span>
            <div>{message.body}</div>
          </li>
        ))}
      </ul>
      {view.thread.status === 'open' ? (
        <form action={postCustomerNegotiationAction} className="stack-form">
          <input type="hidden" name="threadId" value={view.thread.id} />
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

export const generateMetadata = pageMetadata('/negotiations/[threadId]');
