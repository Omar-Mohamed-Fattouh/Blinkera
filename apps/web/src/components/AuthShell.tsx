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
        {area !== 'auth' && area !== 'marketing' ? (
          <p className="kicker">{tWorkspace(workspaceLabels[area])}</p>
        ) : null}
        <section className={`panel form-panel ${wide ? 'workspace-panel' : 'auth-panel'}`}>
          <h1 className="auth-title">{title}</h1>
          <p className="subhead">{lede}</p>
          {children}
        </section>
      </main>
      <SiteFooter area={area} />
    </>
  );
}

export function FormMessage({
  error,
  notice
}: {
  error?: string;
  notice?: string;
}) {
  return (
    <>
      {error ? <p className="error" role="alert">{error}</p> : null}
      {notice ? <p role="status">{notice}</p> : null}
    </>
  );
}
