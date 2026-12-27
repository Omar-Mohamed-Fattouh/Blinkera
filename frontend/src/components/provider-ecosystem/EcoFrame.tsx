import type { ReactNode } from 'react';
import { setRequestLocale } from 'next-intl/server';
import { listUserOrganizations } from '@blinkera/database/access';
import { isOps } from '@blinkera/database/provider-ecosystem';
import { DashboardShell } from '@/components/DashboardShell';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { requireProviderWorkspace } from '@/lib/server/workspace-guard';
import { ecoDb } from '@/lib/server/provider-eco-api';
import { EcoProvider, type EcoLocale } from './common';

export async function EcoFrame({
  locale,
  path,
  area,
  title,
  lede,
  children
}: {
  locale: string;
  path: string;
  area: 'provider' | 'ops' | 'shared' | 'account';
  title: [string, string];
  lede?: [string, string];
  children: ReactNode;
}) {
  setRequestLocale(locale);
  const lang: EcoLocale = locale === 'ar' ? 'ar' : 'en';
  const tr = (value: [string, string]) => value[lang === 'ar' ? 1 : 0];
  const account = await readVerifiedAccount();
  if (account.status === 'anonymous') {
    await redirectLocalized(`/login?next=${encodeURIComponent(path)}`);
    throw new Error('Unauthenticated.');
  }
  if (account.status !== 'ready') {
    await redirectLocalized('/account');
    throw new Error('Verified account required.');
  }

  let organizationId: string | null = null;
  let shellArea: 'provider' | 'customer' | 'hub' | 'ops' = 'hub';
  const db = ecoDb();
  if (area === 'provider') {
    const orgs = await listUserOrganizations(db, { userId: account.userId });
    if (!orgs.some((o) => o.kind === 'provider')) {
      await redirectLocalized('/provider-start');
      throw new Error('Provider account required.');
    }
    organizationId = (await requireProviderWorkspace(path)).organizationId;
    shellArea = 'provider';
  } else if (area === 'ops') {
    if (!(await isOps(db, account.userId))) {
      await redirectLocalized('/account');
      throw new Error('Operations access required.');
    }
    const orgs = await listUserOrganizations(db, { userId: account.userId });
    organizationId = orgs.find((o) => o.kind === 'platform')?.id ?? null;
    shellArea = 'ops';
  } else {
    const active = await readActiveOrganization();
    const orgs = await listUserOrganizations(db, { userId: account.userId });
    // Match the workspace shown by the dashboard when the session has no active organization.
    const activeId = active.status === 'ready' ? active.organizationId : null;
    const current = orgs.find((o) => o.id === activeId)
      ?? orgs.find((o) => o.kind === 'platform')
      ?? (orgs.length === 1 ? orgs[0] : null);
    organizationId = current?.id ?? null;
    shellArea = current?.kind === 'provider' ? 'provider'
      : current?.kind === 'customer' ? 'customer'
      : current?.kind === 'platform' ? 'ops' : 'hub';
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  return (
    <DashboardShell
      area={shellArea}
      providerSetup={path === '/provider-start' || path.startsWith('/provider-start?')}
      title={tr(title)}
      lede={lede ? tr(lede) : ''}
      hero={false}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <EcoProvider locale={lang} organizationId={organizationId} userId={account.userId}>
        {children}
      </EcoProvider>
    </DashboardShell>
  );
}
