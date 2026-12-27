import { getLocale, getTranslations } from 'next-intl/server';
import { FlashToasts } from '@/components/FlashToasts';
import { genericFeedback, userMessage } from '@/lib/user-message';
import { BrandLogo } from '@/components/BrandLogo';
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
  const tCommon = await getTranslations('Common');
  const identity = await readDashboardIdentity();
  const signedIn = Boolean(identity);
  const hideInternalLabel = area === 'ops' && identity?.workspaceArea !== 'ops';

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
              {area !== 'auth' && area !== 'marketing' && !hideInternalLabel ? (
                <p className="auth-eyebrow">{tWorkspace(workspaceLabels[area])}</p>
              ) : null}
              <h1 className="hub-title">{title}</h1>
              <p className="hub-lede">{lede}</p>
            </header>
          ) : isAuthStage ? (
            <div className="auth-card-head">
              <BrandLogo label={tCommon('brand')} size="sm" className="pub-auth-brand" />
              <h1 className="auth-title">{title}</h1>
              <p className="auth-lede">{lede}</p>
            </div>
          ) : (
            <>
              {area !== 'marketing' && !hideInternalLabel ? (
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
  const locale = await getLocale();

  function resolve(raw: unknown, kind: 'error' | 'success'): string | undefined {
    if (raw === undefined || raw === null || raw === '') {
      return undefined;
    }
    if (typeof raw !== 'string') {
      return genericFeedback(locale, kind);
    }
    if (raw.startsWith(flashKeyPrefix)) {
      const key = raw.slice(flashKeyPrefix.length);
      if (t.has(key)) {
        try {
          return userMessage(t(key), locale, kind);
        } catch {
          return genericFeedback(locale, kind);
        }
      }
      return genericFeedback(locale, kind);
    }
    return userMessage(raw, locale, kind);
  }

  const resolvedError = resolve(error, 'error');
  const resolvedNotice = resolve(notice, 'success');

  if (!resolvedError && !resolvedNotice) return null;
  return <FlashToasts error={resolvedError} notice={resolvedNotice} />;
}
