import type { ReactNode } from 'react';
import { listUserOrganizations } from '@blinkera/database/access';
import { ecoDb } from '@/lib/server/provider-eco-api';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { requireProviderWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderLayout({ children }: { children: ReactNode }) {
  const account = await readVerifiedAccount();
  if (account.status === 'ready') {
    const organizations = await listUserOrganizations(ecoDb(), { userId: account.userId });
    if (!organizations.some((org) => org.kind === 'provider')) {
      await redirectLocalized('/provider-start');
    }
  }
  await requireProviderWorkspace('/provider');
  return children;
}
