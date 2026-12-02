import { headers } from 'next/headers';
import { parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { countUnreadNotifications } from '@blinkera/database/notifications';
import { getAuth } from '@/lib/server/auth';
import { logServerError } from '@/lib/server/logger';

export type DashboardIdentity = {
  userId: string;
  userName: string;
  userEmail: string;
  organizationName: string | null;
  unreadNotificationCount: number;
};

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

    return {
      userId: session.user.id,
      userName: session.user.name,
      userEmail: session.user.email,
      organizationName,
      unreadNotificationCount
    };
  } catch (error) {
    logServerError('dashboard.session_unavailable', 'dashboard', error);
    return null;
  }
}
