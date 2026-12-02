import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import { WorkspaceNav } from '@/components/WorkspaceNav';
import { workspaceLabels, type WorkspaceArea } from '@/components/workspace';

export async function SiteHeader({
  area = 'marketing',
  signedIn = false,
  activeOrganizationName,
  unreadNotificationCount = 0
}: {
  area?: WorkspaceArea;
  signedIn?: boolean;
  activeOrganizationName?: string | null;
  unreadNotificationCount?: number;
}) {
  const tNav = await getTranslations('Nav');
  const tCommon = await getTranslations('Common');
  const tWorkspace = await getTranslations('Workspace');

  const labels: Record<string, string> = {
    howItWorks: tNav('howItWorks'),
    forBuyers: tNav('forBuyers'),
    forProviders: tNav('forProviders'),
    about: tNav('about'),
    contact: tNav('contact'),
    faq: tNav('faq'),
    terms: tNav('terms'),
    privacy: tNav('privacy'),
    providerDirectory: tNav('providerDirectory'),
    workspaces: tNav('workspaces'),
    newOrganization: tNav('newOrganization'),
    myProjects: tNav('myProjects'),
    newProject: tNav('newProject'),
    submitProject: tNav('submitProject'),
    startJourney: tNav('startJourney'),
    becomeProvider: tNav('becomeProvider'),
    describeNeed: tNav('describeNeed'),
    clarifications: tNav('clarifications'),
    recommendations: tNav('recommendations'),
    negotiations: tNav('negotiations'),
    agreements: tNav('agreements'),
    opportunities: tNav('opportunities'),
    myProposals: tNav('myProposals'),
    companyProfile: tNav('companyProfile'),
    operationsHome: tNav('operationsHome'),
    adminOpportunities: tNav('adminOpportunities'),
    adminProposals: tNav('adminProposals'),
    adminCommerce: tNav('adminCommerce'),
    commercialAudit: tNav('commercialAudit'),
    adminVerification: tNav('adminVerification'),
    platformAdmin: tNav('platformAdmin'),
    ceoCenter: tNav('ceoCenter'),
    marketplace: tNav('marketplace'),
    opsInbox: tNav('opsInbox'),
    finance: tNav('finance'),
    support: tNav('support'),
    messages: tNav('messages'),
    transactions: tNav('transactions'),
    accountFinance: tNav('accountFinance'),
    notifications: tNav('notifications'),
    signIn: tCommon('signIn'),
    createAccount: tCommon('createAccount')
  };

  return (
    <header className="site-header sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur-md">
      <div className="site-header-inner mx-auto flex min-h-16 w-[min(1120px,calc(100%-40px))] items-center justify-between gap-x-4 py-2.5">
        <div className="flex shrink-0 items-center gap-3">
          <Link href="/" className="site-brand-link no-underline">
            <BrandLogo
              label={tCommon('brand')}
              size="md"
              wordmarkClassName="text-[1.35rem]"
            />
          </Link>
          {area !== 'marketing' && area !== 'auth' ? (
            <span className="area-badge hidden sm:inline-flex">
              {tWorkspace(workspaceLabels[area])}
            </span>
          ) : null}
        </div>

        <WorkspaceNav
          area={area}
          signedIn={signedIn}
          activeOrganizationName={activeOrganizationName}
          unreadNotificationCount={unreadNotificationCount}
          labels={labels}
        />
      </div>
    </header>
  );
}
