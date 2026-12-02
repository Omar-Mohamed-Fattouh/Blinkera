import Image from 'next/image';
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

export type AuthPanel = 'login' | 'register' | 'join' | 'none';

const panelMedia: Record<Exclude<AuthPanel, 'none'>, { src: string; altKey: 'panelLoginAlt' | 'panelRegisterAlt' }> = {
  login: { src: '/auth/login.jpg', altKey: 'panelLoginAlt' },
  register: { src: '/auth/register.jpg', altKey: 'panelRegisterAlt' },
  join: { src: '/auth/register.jpg', altKey: 'panelRegisterAlt' }
};

export async function AuthShell({
  title,
  lede,
  children,
  area = 'auth',
  wide = false,
  layout = 'default',
  panel = 'none'
}: {
  title: string;
  lede: string;
  children: React.ReactNode;
  area?: WorkspaceArea;
  wide?: boolean;
  layout?: 'default' | 'dashboard';
  panel?: AuthPanel;
}) {
  const tWorkspace = await getTranslations('Workspace');
  const tAuth = await getTranslations('Auth');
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
  const showSplit = isAuthStage && panel !== 'none';
  const media = panel === 'none' ? null : panelMedia[panel];
  const panelTitle =
    panel === 'login' ? tAuth('panelLoginTitle') : panel === 'join' ? tAuth('panelJoinTitle') : tAuth('panelRegisterTitle');
  const panelBody =
    panel === 'login' ? tAuth('panelLoginBody') : panel === 'join' ? tAuth('panelJoinBody') : tAuth('panelRegisterBody');
  const panelPoints =
    panel === 'login'
      ? [tAuth('panelLoginPoint1'), tAuth('panelLoginPoint2'), tAuth('panelLoginPoint3')]
      : panel === 'join'
        ? [tAuth('panelJoinPoint1'), tAuth('panelJoinPoint2'), tAuth('panelJoinPoint3')]
        : [tAuth('panelRegisterPoint1'), tAuth('panelRegisterPoint2'), tAuth('panelRegisterPoint3')];

  const formCard = (
    <section
      className={
        showSplit
          ? `auth-form-card form-panel reveal${wide ? ' is-wide' : ''}`
          : isAuthStage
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
          <p className="auth-eyebrow">{tWorkspace(workspaceLabels[area === 'ops' ? 'ops' : 'auth'])}</p>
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
  );

  return (
    <>
      <SiteHeader
        area={area}
        signedIn={signedIn}
        activeOrganizationName={activeOrganizationName}
        unreadNotificationCount={unreadNotificationCount}
      />
      {showSplit && media ? (
        <main className="auth-split">
          <aside className="auth-brand-panel" aria-hidden={false}>
            <div className="auth-brand-media">
              <Image
                src={media.src}
                alt={tAuth(media.altKey)}
                fill
                priority
                sizes="(max-width: 960px) 100vw, 44vw"
                className="auth-brand-image"
              />
              <div className="auth-brand-scrim" />
            </div>
            <div className="auth-brand-copy">
              <p className="auth-brand-kicker">{tAuth('panelKicker')}</p>
              <h2 className="auth-brand-title">{panelTitle}</h2>
              <p className="auth-brand-body">{panelBody}</p>
              <ul className="auth-brand-points">
                {panelPoints.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>
          </aside>
          <div className="auth-form-pane">{formCard}</div>
        </main>
      ) : (
        <main className={isAuthStage ? 'auth-stage' : isDashboard ? 'hub-page' : 'page'}>{formCard}</main>
      )}
      {showSplit ? null : <SiteFooter area={area} />}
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
