import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import {
  ensureWelcomeConversationForOrganization,
  ensureWelcomeConversationForUser,
  getMessagingThread,
  listMessagingInbox,
  listOrganizationsForMessaging,
  listUserDirectInbox,
  repairLegacyProviderWelcomes
} from '@blinkera/database/conversations';
import { DashboardShell } from '@/components/DashboardShell';
import { WhatsAppInbox } from '@/components/messaging/WhatsAppInbox';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { dashboardAreaForOrganizationKind } from '@/lib/server/workspace-area';
import { readSignupIntent } from '@/lib/server/signup-intent';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function MessagesIndexPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');

  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login?next=%2Fmessages');
    throw new Error('Unauthenticated');
  }
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/account');
    throw new Error('No identity');
  }

  // A buyer without a company yet still sees the real inbox, just empty.
  const active = await readActiveOrganization();
  const organizationId = active.status === 'ready' ? active.organizationId : null;

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const memberships = await listUserOrganizations(db, { userId: access.userId });
  const activeMembership = memberships.find((org) => org.id === organizationId);
  const area = dashboardAreaForOrganizationKind(activeMembership?.kind ?? 'customer');
  const isStaff = activeMembership?.kind === 'platform';

  if (isStaff) {
    await repairLegacyProviderWelcomes(db);
  }

  if (organizationId && !isStaff) {
    await ensureWelcomeConversationForOrganization(db, {
      userId: access.userId,
      organizationId,
      locale
    }).catch(() => undefined);
  } else if (!organizationId) {
    await ensureWelcomeConversationForUser(db, {
      userId: access.userId,
      userName: identity.userName,
      userEmail: identity.userEmail,
      locale,
      intent: await readSignupIntent()
    }).catch(() => undefined);
  }

  const [inbox, orgsResult] = organizationId
    ? await Promise.all([
        listMessagingInbox(db, {
          userId: access.userId,
          organizationId,
          isStaff, limit: null
        }),
        isStaff
          ? listOrganizationsForMessaging(db, { userId: access.userId })
          : Promise.resolve({ status: 'forbidden' as const, rows: [] })
      ])
    : [
        await listUserDirectInbox(db, { userId: access.userId }),
        { status: 'forbidden' as const, rows: [] }
      ];

  const conversations = inbox.status === 'ok' ? inbox.rows : [];
  const firstId = conversations[0]?.id ?? null;
  const firstThreadResult = firstId
    ? await getMessagingThread(db, {
        userId: access.userId,
        conversationId: firstId,
        organizationId
      })
    : null;
  const initialThread =
    firstThreadResult && firstThreadResult.status === 'ok' ? firstThreadResult.thread : null;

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
        initialActiveId={firstId}
        initialThread={initialThread}
        organizations={orgsResult.rows}
      />
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/messages');
