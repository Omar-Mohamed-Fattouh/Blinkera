import { headers } from 'next/headers';
import { readRequestSession } from '@/lib/server/organization-session';
import { renderCached } from '@/lib/server/render-cache';
import { parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { countUnreadMessagesForUser } from '@blinkera/database/conversations';
import { countUnreadNotifications } from '@blinkera/database/notifications';
import { getUserAvatarStorageKey } from '@blinkera/database/user-profiles';
import { resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import { getAuth } from '@/lib/server/auth';
import { logServerError } from '@/lib/server/logger';

export type DashboardWorkspaceArea = 'customer' | 'provider' | 'ops' | 'hub';
export type DashboardStaffMode = 'ops' | 'ceo' | 'finance' | 'support';

export type DashboardIdentity = {
  userId: string;
  userName: string;
  userEmail: string;
  userImage: string | null;
  organizationId: string | null;
  organizationName: string | null;
  organizationKind: 'customer' | 'provider' | 'platform' | null;
  workspaceArea: DashboardWorkspaceArea;
  staffMode: DashboardStaffMode;
  unreadNotificationCount: number;
  unreadMessageCount: number;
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

export function readDashboardIdentity(): Promise<DashboardIdentity | null> {
  if (readAuthEnvironment(process.env).status !== 'configured') {
    return Promise.resolve(null);
  }
  return renderCached('dashboard-identity', loadDashboardIdentity);
}

async function loadDashboardIdentity(): Promise<DashboardIdentity | null> {
  if (readAuthEnvironment(process.env).status !== 'configured') {
    return null;
  }

  try {
    const session = await readRequestSession();
    if (!session) {
      return null;
    }

    const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    let organizationId: string | null = session.session.activeOrganizationId ?? null;
    let organizationName: string | null = null;
    let organizationKind: 'customer' | 'provider' | 'platform' | null = null;
    let workspaceArea: DashboardWorkspaceArea = 'hub';
    let staffMode: DashboardStaffMode = 'ops';

    try {
      const memberships = await listUserOrganizations(db, { userId: session.user.id });
      const active =
        (organizationId ? memberships.find((org) => org.id === organizationId) : null)
        ?? memberships.find((org) => org.kind === 'platform')
        ?? (memberships.length === 1 ? memberships[0] : null)
        ?? null;

      if (active) {
        organizationId = active.id;
        organizationName = active.name;
        if (active.kind === 'platform') {
          organizationKind = 'platform';
          workspaceArea = 'ops';
          staffMode = resolvePlatformStaffNavMode(active.role);
        } else if (active.kind === 'provider') {
          organizationKind = 'provider';
          workspaceArea = 'provider';
        } else if (active.kind === 'customer') {
          organizationKind = 'customer';
          workspaceArea = 'customer';
        }
      }
    } catch (error) {
      logServerError('dashboard.memberships_resolve_failed', 'dashboard', error);
      if (session.session.activeOrganizationId) {
        const organizations = await getAuth().api.listOrganizations({ headers: await headers() });
        organizationName = organizations.find((org) => org.id === session.session.activeOrganizationId)?.name ?? null;
      }
    }

    const imagePromise = resolveUserImage(session.user.id, session.user.image);
    let unreadNotificationCount = 0;
    let unreadMessageCount = 0;
    try {
      const [notifCount, msgCount] = await Promise.all([
        countUnreadNotifications(db, { userId: session.user.id }),
        organizationId
          ? countUnreadMessagesForUser(db, {
              userId: session.user.id,
              organizationId,
              isStaff: organizationKind === 'platform'
            })
          : Promise.resolve(0)
      ]);
      unreadNotificationCount = notifCount;
      unreadMessageCount = msgCount;
    } catch (error) {
      logServerError('dashboard.unread_count_failed', 'dashboard', error);
    }

    const userImage = await imagePromise;

    return {
      userId: session.user.id,
      userName: session.user.name,
      userEmail: session.user.email,
      userImage,
      organizationId,
      organizationName,
      organizationKind,
      workspaceArea,
      staffMode,
      unreadNotificationCount,
      unreadMessageCount
    };
  } catch (error) {
    logServerError('dashboard.session_unavailable', 'dashboard', error);
    return null;
  }
}
