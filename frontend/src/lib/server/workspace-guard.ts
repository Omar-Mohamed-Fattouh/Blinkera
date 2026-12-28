import { headers } from 'next/headers';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import {
  isPlatformFinanceRole,
  isPlatformOpsRole,
  isPlatformSupportRole
} from '@blinkera/domain/authorization';
import { workspaceHomeForKind } from '@/components/workspace';
import { getAuth } from './auth';
import { invalidateRenderCache } from './render-cache';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from './organization-session';
import { organizationPathForIntent, readSignupIntent } from './signup-intent';

type OrgKind = 'customer' | 'provider' | 'platform';

type Membership = {
  id: string;
  name: string;
  kind: string;
  role: string;
};

async function loadMemberships(userId: string): Promise<Membership[]> {
  const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  return listUserOrganizations(database, { userId }) as Promise<Membership[]>;
}

async function activateOrganization(organizationId: string) {
  try {
    await getAuth().api.setActiveOrganization({
      body: { organizationId },
      headers: await headers()
    });
  } finally {
    invalidateRenderCache();
  }
}

export async function requireCustomerWorkspace(path: string): Promise<{
  userId: string;
  organizationId: string;
}> {
  return requireWorkspaceKind('customer', path);
}

/**
 * Buyer AI Discovery is available to customers AND brand-new verified users who have not created
 * a company yet, but MUST reject Platform Ops and Provider-only users so roles never cross.
 */
export async function requireBuyerDiscoveryAccess(path: string): Promise<{
  userId: string;
  organizationId: string | null;
}> {
  const verified = await readVerifiedAccount();
  if (verified.status === 'anonymous') {
    await redirectLocalized(`/login?next=${encodeURIComponent(path)}`);
    throw new Error('Unauthenticated.');
  }
  if (verified.status === 'unverified') {
    await redirectLocalized('/account');
    throw new Error('Unverified.');
  }
  if (verified.status !== 'ready') {
    await redirectLocalized('/account');
    throw new Error('Workspace unavailable.');
  }

  const memberships = await loadMemberships(verified.userId);
  if (memberships.length === 0) {
    return { userId: verified.userId, organizationId: null };
  }

  const customerOrgs = memberships.filter((org) => org.kind === 'customer');
  if (customerOrgs.length > 0) {
    const active = await readActiveOrganization();
    if (active.status === 'ready' && customerOrgs.some((org) => org.id === active.organizationId)) {
      return { userId: verified.userId, organizationId: active.organizationId };
    }
    await activateOrganization(customerOrgs[0]!.id);
    return { userId: verified.userId, organizationId: customerOrgs[0]!.id };
  }

  const fallback = memberships[0]!;
  const flash =
    fallback.kind === 'platform'
      ? 'flash.opsWorkspaceOnly'
      : 'flash.customerWorkspaceRequired';
  await redirectWithMessage(workspaceHomeForKind(fallback.kind), 'error', flash);
  throw new Error('Buyer workspace required.');
}

/** Server-side API guard matching `requireBuyerDiscoveryAccess` (no redirects). */
export async function isBuyerDiscoveryAllowed(userId: string): Promise<boolean> {
  const memberships = await loadMemberships(userId);
  return memberships.length === 0 || memberships.some((org) => org.kind === 'customer');
}

export async function requireProviderWorkspace(path: string): Promise<{
  userId: string;
  organizationId: string;
}> {
  return requireWorkspaceKind('provider', path);
}

export async function requirePlatformWorkspace(path: string): Promise<{
  userId: string;
  organizationId: string;
  role: string;
}> {
  const access = await readVerifiedAccount();
  const anonymousTarget = path === '/platform' || path.startsWith('/platform/')
    ? '/platform'
    : path.startsWith('/blinkera-ceo')
      ? `/login?next=${encodeURIComponent(path)}`
      : '/platform';
  if (access.status === 'anonymous') {
    await redirectLocalized(anonymousTarget);
    throw new Error('Unauthenticated.');
  }
  if (access.status === 'unverified') {
    await redirectWithMessage('/account', 'error', 'flash.adminVerifiedRequired');
    throw new Error('Unverified.');
  }
  if (access.status !== 'ready') {
    await redirectLocalized(anonymousTarget);
    throw new Error('Workspace unavailable.');
  }

  const memberships = await loadMemberships(access.userId);
  const platform = memberships.find((org) => org.kind === 'platform');
  if (!platform) {
    await redirectWithMessage(
      path.startsWith('/blinkera-ceo') ? '/login?next=%2Fblinkera-ceo' : '/platform',
      'error',
      'flash.opsNotLinked'
    );
    throw new Error('Platform membership required.');
  }

  const active = await readActiveOrganization();
  if (active.status !== 'ready' || active.organizationId !== platform.id) {
    await activateOrganization(platform.id);
  }

  return { userId: access.userId, organizationId: platform.id, role: platform.role };
}

/** Admin/Ops HR only — CEO (platform member) is redirected to intelligence. */
export async function requirePlatformOpsWorkspace(path: string): Promise<{
  userId: string;
  organizationId: string;
  role: string;
}> {
  const access = await requirePlatformWorkspace(path);
  if (!isPlatformOpsRole(access.role)) {
    await redirectWithMessage('/blinkera-ceo', 'error', 'flash.opsAdminRequired');
    throw new Error('Ops admin role required.');
  }
  return access;
}

export async function requirePlatformSupportWorkspace(path: string): Promise<{
  userId: string;
  organizationId: string;
  role: string;
}> {
  const access = await requirePlatformWorkspace(path);
  if (!isPlatformOpsRole(access.role) && !isPlatformSupportRole(access.role)) {
    await redirectWithMessage('/account', 'error', 'flash.opsAdminRequired');
    throw new Error('Support role required.');
  }
  return access;
}

export async function requirePlatformFinanceWorkspace(path: string): Promise<{
  userId: string;
  organizationId: string;
  role: string;
}> {
  const access = await requirePlatformWorkspace(path);
  if (!isPlatformOpsRole(access.role) && !isPlatformFinanceRole(access.role)) {
    await redirectWithMessage('/account', 'error', 'flash.opsAdminRequired');
    throw new Error('Finance role required.');
  }
  return access;
}

async function requireWorkspaceKind(kind: Exclude<OrgKind, 'platform'>, path: string): Promise<{
  userId: string;
  organizationId: string;
}> {
  const verified = await readVerifiedAccount();
  if (verified.status === 'anonymous') {
    await redirectLocalized(`/login?next=${encodeURIComponent(path)}`);
    throw new Error('Unauthenticated.');
  }
  if (verified.status === 'unverified') {
    await redirectLocalized('/account');
    throw new Error('Unverified.');
  }
  if (verified.status !== 'ready') {
    await redirectLocalized('/account');
    throw new Error('Workspace unavailable.');
  }

  const memberships = await loadMemberships(verified.userId);
  const matchingOfKind = memberships.filter((org) => org.kind === kind);

  const access = await readActiveOrganization();
  if (access.status === 'ready') {
    const active = memberships.find((org) => org.id === access.organizationId) ?? null;
    if (active?.kind === kind) {
      return { userId: verified.userId, organizationId: access.organizationId };
    }
  }

  // Auto-activate when the user already has a matching org (including no active org yet).
  if (matchingOfKind.length === 1) {
    await activateOrganization(matchingOfKind[0]!.id);
    return { userId: verified.userId, organizationId: matchingOfKind[0]!.id };
  }
  if (matchingOfKind.length > 1) {
    await activateOrganization(matchingOfKind[0]!.id);
    return { userId: verified.userId, organizationId: matchingOfKind[0]!.id };
  }

  if (memberships.length === 0) {
    const intent = (await readSignupIntent()) ?? kind;
    const createPath = organizationPathForIntent(intent === 'provider' ? 'provider' : 'customer');
    const separator = createPath.includes('?') ? '&' : '?';
    await redirectLocalized(
      `${createPath}${separator}next=${encodeURIComponent(path)}`
    );
    throw new Error('Organization required.');
  }

  const fallback = memberships[0];
  if (fallback) {
    const flash =
      fallback.kind === 'platform'
        ? 'flash.opsWorkspaceOnly'
        : kind === 'customer'
          ? 'flash.customerWorkspaceRequired'
          : 'flash.providerWorkspaceRequired';
    await redirectWithMessage(workspaceHomeForKind(fallback.kind), 'error', flash);
  }
  await redirectLocalized('/account');
  throw new Error('Wrong workspace kind.');
}
