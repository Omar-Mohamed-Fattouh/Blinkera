import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { workspaceLabels, workspaceNav, type WorkspaceArea } from '@/components/workspace';

export async function SiteHeader({
  area = 'marketing',
  signedIn = false,
  activeOrganizationName
}: {
  area?: WorkspaceArea;
  signedIn?: boolean;
  activeOrganizationName?: string | null;
}) {
  const tNav = await getTranslations('Nav');
  const tCommon = await getTranslations('Common');
  const tWorkspace = await getTranslations('Workspace');

  const labelMap: Record<string, string> = {
    howItWorks: tNav('howItWorks'),
    providerDirectory: tNav('providerDirectory'),
    workspaces: tNav('workspaces'),
    newOrganization: tNav('newOrganization'),
    myProjects: tNav('myProjects'),
    newProject: tNav('newProject'),
    submitProject: tNav('submitProject'),
    becomeProvider: tNav('becomeProvider'),
    describeNeed: tNav('describeNeed'),
    recommendations: tNav('recommendations'),
    agreements: tNav('agreements'),
    opportunities: tNav('opportunities'),
    myProposals: tNav('myProposals'),
    companyProfile: tNav('companyProfile'),
    operationsHome: tNav('operationsHome'),
    adminOpportunities: tNav('adminOpportunities'),
    adminProposals: tNav('adminProposals'),
    adminCommerce: tNav('adminCommerce'),
    signIn: tCommon('signIn'),
    createAccount: tCommon('createAccount')
  };

  const links = workspaceNav[area]
    .filter((link) => {
      if (signedIn && (link.href === '/login' || link.href === '/register')) {
        return false;
      }
      return true;
    })
    .map((link) => ({
      ...link,
      label: labelMap[link.labelKey] ?? link.labelKey
    }));

  return (
    <header className="sticky top-0 z-40 border-b border-ink/5 bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 w-[min(1120px,calc(100%-40px))] flex-wrap items-center justify-between gap-x-4 gap-y-3 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" className="font-display text-[1.35rem] font-bold tracking-tight no-underline">
            {tCommon('brand')}
          </Link>
          {area !== 'marketing' && area !== 'auth' ? (
            <span className="area-badge">{tWorkspace(workspaceLabels[area])}</span>
          ) : null}
        </div>

        <nav
          className="flex flex-wrap items-center gap-x-4 gap-y-2"
          aria-label={tWorkspace(workspaceLabels[area])}
        >
          {links.map((link) => (
            <Link
              key={`${link.href}-${link.labelKey}`}
              href={link.href}
              className="text-[0.92rem] font-medium text-charcoal no-underline hover:text-ink"
            >
              {link.label}
            </Link>
          ))}

          <LanguageSwitcher />

          <div className="flex items-center gap-2.5">
            {signedIn ? (
              <>
                {activeOrganizationName ? (
                  <span className="hidden text-[0.82rem] text-muted sm:inline">
                    {activeOrganizationName}
                  </span>
                ) : null}
                <Link href="/account" className="button ghost">{tCommon('account')}</Link>
              </>
            ) : area === 'marketing' ? (
              <Link href="/register" className="button primary">{tCommon('createAccount')}</Link>
            ) : area === 'auth' ? (
              <Link href="/" className="button ghost">{tCommon('backToSite')}</Link>
            ) : (
              <>
                <Link href="/login" className="button ghost">{tCommon('signIn')}</Link>
                <Link href="/register" className="button primary">{tCommon('createAccount')}</Link>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
