import { headers } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { workspaceLabels, type WorkspaceArea } from '@/components/workspace';
import { readAuthEnvironment } from '@blinkera/config/env';
import { getAuth } from '@/lib/server/auth';

export async function AuthShell({
  title,
  lede,
  children,
  area = 'auth',
  wide = false
}: {
  title: string;
  lede: string;
  children: React.ReactNode;
  area?: WorkspaceArea;
  wide?: boolean;
}) {
  const tWorkspace = await getTranslations('Workspace');
  let signedIn = false;
  let activeOrganizationName: string | null = null;

  if (readAuthEnvironment(process.env).status === 'configured') {
    try {
      const requestHeaders = await headers();
      const session = await getAuth().api.getSession({ headers: requestHeaders });
      if (session) {
        signedIn = true;
        if (session.session.activeOrganizationId) {
          const organizations = await getAuth().api.listOrganizations({ headers: requestHeaders });
          activeOrganizationName = organizations.find(
            (org) => org.id === session.session.activeOrganizationId
          )?.name ?? null;
        }
      }
    } catch {
      signedIn = false;
    }
  }

  return (
    <>
      <SiteHeader
        area={area}
        signedIn={signedIn}
        activeOrganizationName={activeOrganizationName}
      />
      <main className="page">
        <section className={`panel form-panel ${wide ? 'workspace-panel' : 'auth-panel'}`}>
          {area !== 'auth' && area !== 'marketing' ? (
            <p className="kicker text-accent">{tWorkspace(workspaceLabels[area])}</p>
          ) : null}
          <h1 className="auth-title">{title}</h1>
          <p className="subhead">{lede}</p>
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
      {resolvedError ? <p className="error" role="alert">{resolvedError}</p> : null}
      {resolvedNotice ? <p role="status">{resolvedNotice}</p> : null}
    </>
  );
}
