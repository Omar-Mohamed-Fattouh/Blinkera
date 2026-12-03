import { getTranslations } from 'next-intl/server';
import { FlashToasts } from '@/components/FlashToasts';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { workspaceLabels, type WorkspaceArea } from '@/components/workspace';
import { readDashboardIdentity } from '@/lib/server/dashboard';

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
  const identity = await readDashboardIdentity();
  const signedIn = Boolean(identity);

  const isAuthStage = area === 'auth' || area === 'ops';
  const isDashboard = layout === 'dashboard';

  return (
    <>
      <SiteHeader
        area={area}
        signedIn={signedIn}
        activeOrganizationName={identity?.organizationName}
        userName={identity?.userName}
        userEmail={identity?.userEmail}
        userImage={identity?.userImage}
        unreadNotificationCount={identity?.unreadNotificationCount ?? 0}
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

  function resolvePair(raw?: string): { title?: string; description?: string } {
    if (!raw) {
      return {};
    }
    if (raw.startsWith(flashKeyPrefix)) {
      const key = raw.slice(flashKeyPrefix.length);
      const title = t.has(key) ? t(key) : raw;
      const detailKey = `${key}Detail`;
      const description = t.has(detailKey) ? t(detailKey) : undefined;
      return { title, description };
    }
    return { title: raw };
  }

  const resolvedError = resolvePair(error);
  const resolvedNotice = resolvePair(notice);
  if (!resolvedError.title && !resolvedNotice.title) {
    return null;
  }

  return (
    <FlashToasts
      error={resolvedError.title}
      errorDetail={resolvedError.description}
      notice={resolvedNotice.title}
      noticeDetail={resolvedNotice.description}
    />
  );
}
