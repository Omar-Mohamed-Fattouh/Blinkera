import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { getConversationDetail, markConversationRead } from '@blinkera/database/conversations';
import {
  isPlatformOpsRole,
  isPlatformSupportRole
} from '@blinkera/domain/authorization';
import { buildChatUnlockChecklist } from '@blinkera/domain/conversations';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  addAttachmentAction,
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
import { dashboardAreaForOrganizationKind } from '@/lib/server/workspace-area';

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

  const orgId = active.status === 'ready' ? active.organizationId : null;
  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const memberships = await listUserOrganizations(db, { userId: access.userId });
  const platform = memberships.find((org) => org.kind === 'platform');
  const activeMembership = orgId
    ? memberships.find((org) => org.id === orgId)
    : undefined;
  const area = dashboardAreaForOrganizationKind(
    activeMembership?.kind ?? platform?.kind
  );
  const canUnlockChat = Boolean(platform && isPlatformOpsRole(platform.role));
  const canModerateConversation = Boolean(
    platform && (isPlatformOpsRole(platform.role) || isPlatformSupportRole(platform.role))
  );

  const detail = await getConversationDetail(db, {
    userId: access.userId,
    conversationId,
    organizationId: orgId
  });

  if (detail.status === 'ok') {
    await markConversationRead(db, {
      userId: access.userId,
      conversationId,
      organizationId: orgId
    });
  }

  if (detail.status === 'locked') {
    return (
      <DashboardShell
        area={area}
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
    await redirectLocalized('/messages');
    throw new Error('Conversation unavailable');
  }

  const isBuyerProvider = detail.conversation.type === 'BUYER_PROVIDER_TRANSACTION';
  const attachmentsByMessage = new Map<string, typeof detail.attachments>();
  for (const attachment of detail.attachments) {
    const list = attachmentsByMessage.get(attachment.messageId) ?? [];
    list.push(attachment);
    attachmentsByMessage.set(attachment.messageId, list);
  }
  const readsByMessage = new Map<string, number>();
  for (const read of detail.reads) {
    readsByMessage.set(read.messageId, (readsByMessage.get(read.messageId) ?? 0) + 1);
  }

  return (
    <DashboardShell
      area={area}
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
      {isBuyerProvider ? (
        <section className="dash-panel mt-4 mb-4">
          <h2>{t('unlockChecklist')}</h2>
          <ul className="summary-list">
            {buildChatUnlockChecklist({
              providerSelected: Boolean(detail.conversation.proposalId),
              proposalAccepted: Boolean(detail.conversation.proposalId),
              agreementRecorded: Boolean(detail.conversation.agreementId),
              initialPaymentConfirmed: false,
              opsApprovedUnlock: Boolean(detail.conversation.unlockApprovedAt),
              transactionActive: detail.conversation.status === 'open',
              transactionTerminal: detail.conversation.status === 'archived' || detail.conversation.status === 'closed',
              shortlistClarificationEnabled: detail.conversation.shortlistClarificationEnabled
            }).map((item) => (
              <li key={item.key}>
                {item.key}: {item.met ? t('checklistMet') : t('checklistPending')}
                {' · '}
                {item.required ? t('checklistRequired') : t('checklistOptional')}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <ul className="stack-list">
        {detail.messages.map((message) => (
          <li key={message.id} className={message.visibility === 'internal' ? 'internal-note' : undefined}>
            <p>{message.body}</p>
            <p className="muted">
              {message.visibility}
              {message.isSystemEvent ? ' · system' : ''}
              {' · '}
              {message.createdAt.toISOString()}
              {readsByMessage.get(message.id)
                ? ` · ${t('readByCount', { count: readsByMessage.get(message.id) ?? 0 })}`
                : ''}
            </p>
            {(attachmentsByMessage.get(message.id) ?? []).map((attachment) => (
              <p key={attachment.id}>
                <a className="text-link" href={`/api/attachments/${attachment.id}`}>
                  {attachment.fileName} ({attachment.mimeType})
                </a>
              </p>
            ))}
            <form action={reportMessageAction} className="inline-form mt-2">
              <input type="hidden" name="conversationId" value={conversationId} />
              <input type="hidden" name="messageId" value={message.id} />
              <input name="reason" required placeholder={t('reportReason')} />
              <button type="submit" className="button ghost">{t('reportMessage')}</button>
            </form>
            {detail.canPost ? (
              <form action={addAttachmentAction} className="inline-form mt-2" encType="multipart/form-data">
                <input type="hidden" name="conversationId" value={conversationId} />
                <input type="hidden" name="messageId" value={message.id} />
                <input type="file" name="file" required />
                <button type="submit" className="button ghost">{t('attachFile')}</button>
              </form>
            ) : null}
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
      {isBuyerProvider && detail.canSeeInternal && (canUnlockChat || canModerateConversation) ? (
        <div className="dash-action-buttons mt-6">
          {canUnlockChat ? (
            <>
              <form action={unlockBuyerProviderChatAction}>
                <input type="hidden" name="conversationId" value={conversationId} />
                <input type="hidden" name="agreementRecorded" value={detail.conversation.agreementId ? '1' : '0'} />
                <button type="submit" className="primary">{t('unlock')}</button>
              </form>
              <form action={syncChatUnlockAction}>
                <input type="hidden" name="conversationId" value={conversationId} />
                <input type="hidden" name="opsApproved" value="1" />
                <button type="submit" className="button ghost">{t('syncUnlock')}</button>
              </form>
              <form action={setShortlistClarificationAction}>
                <input type="hidden" name="conversationId" value={conversationId} />
                <input type="hidden" name="enabled" value="1" />
                <button type="submit" className="button ghost">{t('enableShortlist')}</button>
              </form>
            </>
          ) : null}
          {canModerateConversation ? (
            <form action={archiveConversationAction}>
              <input type="hidden" name="conversationId" value={conversationId} />
              <button type="submit" className="button ghost">{t('archiveConversation')}</button>
            </form>
          ) : null}
        </div>
      ) : null}
    </DashboardShell>
  );
}
