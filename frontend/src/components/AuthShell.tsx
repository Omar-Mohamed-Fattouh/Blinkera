import { headers } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { countUnreadNotifications } from '@blinkera/database/notifications';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { workspaceLabels, type WorkspaceArea } from '@/components/workspace';
import { getAuth } from '@/lib/server/auth';
import { logServerError } from '@/lib/server/logger';

export async function AuthShell({
  title,
  lede,
  children,
  area = 'auth',
  wide = false,
  layout = 'default'
}: {
  title: string;
  lede: string;
  children: React.ReactNode;
  area?: WorkspaceArea;
  wide?: boolean;
  layout?: 'default' | 'dashboard';
  /** @deprecated Kept so older call sites compile; ignored. */
  panel?: 'login' | 'register' | 'join' | 'none';
}) {
  const tWorkspace = await getTranslations('Workspace');
  let signedIn = false;
  let activeOrganizationName: string | null = null;
  let unreadNotificationCount = 0;

  if (readAuthEnvironment(process.env).status === 'configured') {
    try {
      const requestHeaders = await headers();
      const session = await getAuth().api.getSession({ headers: requestHeaders });
      if (session) {
        signedIn = true;
        if (session.session.activeOrganizationId) {
          const organizations = await getAuth().api.listOrganizations({ headers: requestHeaders });
          activeOrganizationName =
            organizations.find((org) => org.id === session.session.activeOrganizationId)?.name ?? null;
        }
        try {
          unreadNotificationCount = await countUnreadNotifications(
            getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
            { userId: session.user.id }
          );
        } catch (error) {
          logServerError('notifications.unread_count_failed', area, error);
        }
      }
    } catch {
      signedIn = false;
    }
  }

  const isAuthStage = area === 'auth' || area === 'ops';
  const isDashboard = layout === 'dashboard';

  return (
    <>
      <SiteHeader
        area={area}
        signedIn={signedIn}
        activeOrganizationName={activeOrganizationName}
        unreadNotificationCount={unreadNotificationCount}
      />
      <main className={isAuthStage ? 'auth-stage' : isDashboard ? 'hub-page' : 'page'}>
        <section
          className={
            isAuthStage
              ? `auth-card form-panel reveal${wide ? ' is-wide' : ''}`
              : isDashboard
                ? 'hub-shell'
                : `panel form-panel ${wide ? 'workspace-panel' : 'auth-panel'}`
          }
        >
          {isDashboard ? (
            <header className="hub-hero reveal">
              {area !== 'auth' && area !== 'marketing' ? (
                <p className="auth-eyebrow">{tWorkspace(workspaceLabels[area])}</p>
              ) : null}
              <h1 className="hub-title">{title}</h1>
              <p className="hub-lede">{lede}</p>
            </header>
          ) : isAuthStage ? (
            <div className="auth-card-head">
              <h1 className="auth-title">{title}</h1>
              <p className="auth-lede">{lede}</p>
            </div>
          ) : (
            <>
              {area !== 'marketing' ? (
                <p className="kicker text-accent">{tWorkspace(workspaceLabels[area])}</p>
              ) : null}
              <h1 className="auth-title">{title}</h1>
              <p className="subhead">{lede}</p>
            </>
          )}
          {children}
        </section>
      </main>
      <SiteFooter area={area} />
    </>
  );
}

const flashKeyPrefix = 'flash.';

export async function FormMessage({
  error,
  notice
}: {
  error?: string;
  notice?: string;
}) {
  const t = await getTranslations('Flash');

  function resolve(raw?: string): string | undefined {
    if (!raw) {
      return undefined;
    }
    if (raw.startsWith(flashKeyPrefix)) {
      const key = raw.slice(flashKeyPrefix.length);
      if (t.has(key)) {
        return t(key);
      }
    }
    return raw;
  }

  const resolvedError = resolve(error);
  const resolvedNotice = resolve(notice);

  return (
    <>
      {resolvedError ? <p className="error auth-alert" role="alert">{resolvedError}</p> : null}
      {resolvedNotice ? <p className="auth-notice" role="status">{resolvedNotice}</p> : null}
    </>
  );
}
