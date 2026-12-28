import { pageMetadata } from '@/lib/seo';
import { headers } from 'next/headers';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { safeWorkspacePath } from '@blinkera/contracts/auth';
import { parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { isPlatformOpsRole, resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { OrganizationCreateForm } from '@/components/OrganizationCreateForm';
import { Link } from '@/i18n/navigation';
import { getAuth } from '@/lib/server/auth';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized, redirectWithMessage } from '@/lib/server/locale-redirect';
import { readSignupIntent } from '@/lib/server/signup-intent';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function NewOrganizationPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; kind?: string; next?: string; confirmTenant?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Org');
  const query = await searchParams;
  const intent = await readSignupIntent();
  const preferredKind =
    query.kind === 'provider' || (!query.kind && intent === 'provider')
      ? 'provider'
      : 'customer';
  const nextPath = safeWorkspacePath(query.next);

  if (readAuthEnvironment(process.env).status !== 'configured') {
    await redirectLocalized('/account');
  }

  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) {
    await redirectLocalized(`/login?next=${encodeURIComponent(`/organizations/new?kind=${preferredKind}`)}`);
    throw new Error('Expected authenticated session.');
  }
  if (!session.user.emailVerified) {
    await redirectLocalized('/account');
    throw new Error('Expected verified email.');
  }

  const organizations = await listUserOrganizations(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { userId: session.user.id }
  );
  const platform = organizations.find((org) => org.kind === 'platform');
  const confirmTenant = query.confirmTenant === '1';

  // Platform owner desk is /platform — don't dump staff into buyer/provider company setup by accident.
  if (platform && isPlatformOpsRole(platform.role) && !confirmTenant) {
    await redirectWithMessage('/platform', 'notice', 'flash.platformOwnerHome');
    throw new Error('Platform owner redirected to command center.');
  }

  if (preferredKind === 'provider' && !platform) {
    await redirectLocalized('/provider-start');
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Expected identity.');
  }

  const staffMode = platform ? resolvePlatformStaffNavMode(platform.role) : undefined;
  const shellArea = platform && isPlatformOpsRole(platform.role)
    ? 'ops'
    : preferredKind === 'provider'
      ? 'provider'
      : 'customer';

  return (
    <DashboardShell
      area={shellArea}
      staffMode={staffMode}
      title={t('createTitle')}
      lede={preferredKind === 'customer' ? t('createBuyerLede') : t('createProviderLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} />
      {platform ? (
        <p className="notice">
          {t('platformOwnerTenantHint')}{' '}
          <Link href="/platform" className="text-link">{t('platformOwnerTenantLink')}</Link>
        </p>
      ) : null}
      <OrganizationCreateForm preferredKind={preferredKind} lockedKind nextPath={nextPath} />
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/organizations/new');
