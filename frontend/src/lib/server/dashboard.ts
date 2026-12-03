import { headers } from 'next/headers';
import { APIError } from 'better-auth/api';
import { parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { countUnreadNotifications } from '@blinkera/database/notifications';
import { getUserAvatarStorageKey } from '@blinkera/database/user-profiles';
import { getAuth } from '@/lib/server/auth';
import { logServerError } from '@/lib/server/logger';

function isExpectedSessionMiss(error: unknown): boolean {
  if (!(error instanceof APIError)) {
    return false;
  }
  const status = String(error.status ?? '');
  const message = String(error.message ?? '').toLowerCase();
  return (
    status === 'UNAUTHORIZED' ||
    status === 'FORBIDDEN' ||
    status === 'NOT_FOUND' ||
    message.includes('failed to get session') ||
    message.includes('unauthorized') ||
    message.includes('invalid session') ||
    message.includes('session not found')
  );
}

export type DashboardIdentity = {
  userId: string;
  userName: string;
  userEmail: string;
  userImage: string | null;
  organizationName: string | null;
  unreadNotificationCount: number;
};

async function resolveUserImage(userId: string, sessionImage: unknown): Promise<string | null> {
  try {
    const avatar = await getUserAvatarStorageKey(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId }
    );
    if (avatar.status === 'ok' && avatar.avatarStorageKey) {
      // Bust caches when the stored object changes.
      const stamp = encodeURIComponent(avatar.avatarStorageKey.slice(-24));
      return `/api/account/avatar?v=${stamp}`;
    }
    if (avatar.status === 'ok' && avatar.image) {
      return avatar.image;
    }
  } catch (error) {
    logServerError('dashboard.avatar_resolve_failed', 'dashboard', error);
  }

  return typeof sessionImage === 'string' && sessionImage.trim() ? sessionImage : null;
}

export async function readDashboardIdentity(): Promise<DashboardIdentity | null> {
  if (readAuthEnvironment(process.env).status !== 'configured') {
    return null;
  }

  try {
    const session = await getAuth().api.getSession({ headers: await headers() });
    if (!session) {
      return null;
    }

    let organizationName: string | null = null;
    if (session.session.activeOrganizationId) {
      const organizations = await getAuth().api.listOrganizations({ headers: await headers() });
      organizationName = organizations.find((org) => org.id === session.session.activeOrganizationId)?.name ?? null;
    }

    let unreadNotificationCount = 0;
    try {
      unreadNotificationCount = await countUnreadNotifications(
        getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
        { userId: session.user.id }
      );
    } catch (error) {
      logServerError('dashboard.unread_count_failed', 'dashboard', error);
    }

    const userImage = await resolveUserImage(session.user.id, session.user.image);

    return {
      userId: session.user.id,
      userName: session.user.name,
      userEmail: session.user.email,
      userImage,
      organizationName,
      unreadNotificationCount
    };
  } catch (error) {
    // Stale cookies after a local DB reset are normal; treat as signed-out.
    if (!isExpectedSessionMiss(error)) {
      logServerError('dashboard.session_unavailable', 'dashboard', error);
    }
    return null;
  }
}
