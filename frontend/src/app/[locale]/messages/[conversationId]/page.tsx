import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getConversationDetail } from '@blinkera/database/conversations';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  archiveConversationAction,
  postConversationMessageAction,
  reportMessageAction,
  setShortlistClarificationAction,
  syncChatUnlockAction,
  unlockBuyerProviderChatAction
} from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';

export default async function ConversationPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; conversationId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale, conversationId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated');
  }
  const active = await readActiveOrganization();
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/account');
    throw new Error('No identity');
  }

  const detail = await getConversationDetail(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    {
      userId: access.userId,
      conversationId,
      organizationId: active.status === 'ready' ? active.organizationId : null
    }
  );

  if (detail.status === 'locked') {
    return (
      <DashboardShell
        area="hub"
        title={t('messagesTitle')}
        lede={t('messagesLede')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p>{t('locked')}</p>
        <p className="muted">{detail.conversation.unlockReason}</p>
      </DashboardShell>
    );
  }

  if (detail.status !== 'ok') {
    await redirectLocalized('/support');
    throw new Error('Conversation unavailable');
  }

  const isBuyerProvider = detail.conversation.type === 'BUYER_PROVIDER_TRANSACTION';

  return (
    <DashboardShell
      area="hub"
      title={`${t('messagesTitle')} · ${detail.conversation.type}`}
      lede={t('messagesLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="muted">
        Status {detail.conversation.status}
        {detail.conversation.unlockStage ? ` · stage ${detail.conversation.unlockStage}` : ''}
      </p>
      <ul className="stack-list">
        {detail.messages.map((message) => (
          <li key={message.id} className={message.visibility === 'internal' ? 'internal-note' : undefined}>
            <p>{message.body}</p>
            <p className="muted">
              {message.visibility}
              {message.isSystemEvent ? ' · system' : ''}
              {' · '}
              {message.createdAt.toISOString()}
            </p>
          </li>
        ))}
      </ul>
      {detail.canPost ? (
        <form action={postConversationMessageAction} className="journey-form dash-panel mt-6">
          <input type="hidden" name="conversationId" value={conversationId} />
          <textarea name="body" required maxLength={4000} rows={4} />
          {detail.canSeeInternal ? (
            <label>
              <input type="checkbox" name="visibility" value="internal" /> {t('internalNote')}
            </label>
          ) : null}
          <button type="submit" className="primary">{t('postMessage')}</button>
        </form>
      ) : (
        <p className="muted mt-6">{t('locked')}</p>
      )}
      {detail.messages[0] ? (
        <form action={reportMessageAction} className="journey-form mt-4">
          <input type="hidden" name="conversationId" value={conversationId} />
          <input type="hidden" name="messageId" value={detail.messages[0].id} />
          <input name="reason" required placeholder="Report reason" />
          <button type="submit" className="button ghost">Report latest message</button>
        </form>
      ) : null}
      {isBuyerProvider && detail.canSeeInternal ? (
        <div className="dash-action-buttons mt-6">
          <form action={unlockBuyerProviderChatAction}>
            <input type="hidden" name="conversationId" value={conversationId} />
            <input type="hidden" name="agreementRecorded" value={detail.conversation.agreementId ? '1' : '0'} />
            <button type="submit" className="primary">{t('unlock')}</button>
          </form>
          <form action={syncChatUnlockAction}>
            <input type="hidden" name="conversationId" value={conversationId} />
            <input type="hidden" name="opsApproved" value="1" />
            <button type="submit" className="button ghost">Sync unlock from live state</button>
          </form>
          <form action={setShortlistClarificationAction}>
            <input type="hidden" name="conversationId" value={conversationId} />
            <input type="hidden" name="enabled" value="1" />
            <button type="submit" className="button ghost">Enable shortlist clarification</button>
          </form>
          <form action={archiveConversationAction}>
            <input type="hidden" name="conversationId" value={conversationId} />
            <button type="submit" className="button ghost">Archive</button>
          </form>
        </div>
      ) : null}
    </DashboardShell>
  );
}
