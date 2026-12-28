import { pageMetadata } from '@/lib/seo';
import { notFound } from 'next/navigation';
import { membershipOf } from '@blinkera/database/provider-ecosystem';
import { ecoDb } from '@/lib/server/provider-eco-api';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { EcoFrame } from '@/components/provider-ecosystem/EcoFrame';
import { ProviderNav } from '@/components/provider-ecosystem/ProviderNav';
import { providerSections } from '@/components/provider-ecosystem/sections';
import { ProfileSections } from '@/components/provider-ecosystem/ProfileSections';
import { AccountSections } from '@/components/provider-ecosystem/AccountSections';
import { Opportunities } from '@/components/provider-ecosystem/Opportunities';
import { Deals } from '@/components/provider-ecosystem/Deals';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderWorkspaceSectionPage({
  params
}: {
  params: Promise<{ locale: string; section: string }>;
}) {
  const { locale, section } = await params;
  const definition = providerSections.find((item) => item.key === section);
  if (!definition) notFound();

  const account = await readVerifiedAccount();
  const active = account.status === 'ready' ? await readActiveOrganization() : null;
  const membership = account.status === 'ready' && active?.status === 'ready'
    ? await membershipOf(ecoDb(), account.userId, active.organizationId)
    : null;
  const roles = membership?.role.split(',').map((role) => role.trim()) ?? [];
  const financeOnly = membership?.kind === 'provider' && roles.includes('finance') &&
    !roles.some((role) => ['owner', 'admin', 'member'].includes(role));
  if (financeOnly && !['billing', 'settings'].includes(section)) {
    await redirectLocalized('/provider/workspace/billing');
  }

  let content;
  if (['overview', 'assistant', 'reputation', 'billing', 'settings'].includes(section)) {
    content = <AccountSections section={section} />;
  } else if (section === 'opportunities') {
    content = <Opportunities />;
  } else if (section === 'deals') {
    content = <Deals />;
  } else {
    content = <ProfileSections section={section} />;
  }

  return (
    <EcoFrame
      locale={locale}
      path={`/provider/workspace/${section}`}
      area="provider"
      title={[definition.en, definition.ar]}
    >
      <ProviderNav section={section} financeOnly={financeOnly}>{content}</ProviderNav>
    </EcoFrame>
  );
}

export const generateMetadata = pageMetadata('/provider/workspace/[section]');
