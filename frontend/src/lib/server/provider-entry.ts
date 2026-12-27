import { cache } from 'react';
import { listUserOrganizations } from '@blinkera/database/access';
import { ecoDb } from './provider-eco-api';
import { readVerifiedAccount } from './organization-session';

export const readProviderEntry = cache(async () => {
  const account = await readVerifiedAccount();
  if (account.status !== 'ready') return null;
  const organizations = await listUserOrganizations(ecoDb(), { userId: account.userId });
  const providers = organizations.filter((org) => org.kind === 'provider');
  const platform = organizations.some((org) => org.kind === 'platform');
  if (providers.length === 1) {
    const roles = providers[0]!.role.split(',').map((role) => role.trim());
    const financeOnly = roles.includes('finance') && !roles.some((role) => ['owner', 'admin', 'member'].includes(role));
    return {
      exists: true,
      platform,
      href: financeOnly ? '/provider/workspace/billing' : '/provider/workspace/overview',
      profileHref: financeOnly ? '/provider/workspace/billing' : '/provider/workspace/profile'
    };
  }
  if (providers.length > 1) {
    return { exists: true, platform, href: '/provider-start', profileHref: '/provider-start' };
  }
  return { exists: false, platform, href: '/provider-start', profileHref: '/provider-start' };
});
