import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import {
  getMessagingThread,
  listMessagingInbox,
  listOrganizationsForMessaging
} from '@blinkera/database/conversations';
import { DashboardShell } from '@/components/DashboardShell';
import { WhatsAppInbox } from '@/components/messaging/WhatsAppInbox';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { dashboardAreaForOrganizationKind } from '@/lib/server/workspace-area';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ConversationPage({
  params
}: {
  params: Promise<{ locale: string; conversationId: string }>;
}) {
  const { locale, conversationId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');

  if (!z.uuid().safeParse(conversationId).success) {
    await redirectLocalized('/messages');
    throw new Error('Invalid conversation id');
  }

  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized(`/login?next=${encodeURIComponent(`/messages/${conversationId}`)}`);
    throw new Error('Unauthenticated');
  }
  const active = await readActiveOrganization();
  const identity = await readDashboardIdentity();
  if (!identity || active.status !== 'ready') {
    await redirectLocalized('/account');
    throw new Error('No org');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const memberships = await listUserOrganizations(db, { userId: access.userId });
  const activeMembership = memberships.find((org) => org.id === active.organizationId);
  const area = dashboardAreaForOrganizationKind(activeMembership?.kind);
  const isStaff = activeMembership?.kind === 'platform';

  const [inbox, threadResult, orgsResult] = await Promise.all([
    listMessagingInbox(db, {
      userId: access.userId,
      organizationId: active.organizationId,
      isStaff, limit: null
    }),
    getMessagingThread(db, {
      userId: access.userId,
      conversationId,
      organizationId: active.organizationId
    }),
    isStaff
      ? listOrganizationsForMessaging(db, { userId: access.userId })
      : Promise.resolve({ status: 'forbidden' as const, rows: [] })
  ]);

  if (threadResult.status === 'not_found' || threadResult.status === 'forbidden') {
    await redirectLocalized('/messages');
    throw new Error('Conversation unavailable');
  }

  const conversations = inbox.status === 'ok' ? inbox.rows : [];
  const initialThread = threadResult.status === 'ok' ? threadResult.thread : null;

  return (
    <DashboardShell
      area={area}
      title={t('messagesTitle')}
      lede={t('messagesLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      userImage={identity.userImage}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      hero={false}
      pageHead={false}
      flush
    >
      <h1 className="sr-only">{t('messagesTitle')}</h1>
      <WhatsAppInbox
        locale={locale}
        currentUserId={access.userId}
        isStaff={isStaff}
        initialConversations={conversations}
        initialActiveId={conversationId}
        initialThread={initialThread}
        organizations={orgsResult.rows}
      />
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/messages/[conversationId]');
