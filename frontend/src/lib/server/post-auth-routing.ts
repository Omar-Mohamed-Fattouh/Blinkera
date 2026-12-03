import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { workspaceHomeForKind } from '@/components/workspace';
import {
  clearSignupIntent,
  organizationPathForIntent,
  readSignupIntent,
  workspaceHomeForIntent
} from './signup-intent';

type Membership = {
  id: string;
  kind: string;
};

export async function resolvePostAuthDestination(input: {
  userId: string;
  emailVerified: boolean;
  activeOrganizationId?: string | null;
  preferredPath?: string | null;
}): Promise<string> {
  if (input.preferredPath) {
    return input.preferredPath;
  }

  if (!input.emailVerified) {
    return '/account/verify-email';
  }

  const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const organizations = await listUserOrganizations(database, { userId: input.userId }) as Membership[];
  const intent = await readSignupIntent();

  if (organizations.length === 0) {
    if (intent) {
      return organizationPathForIntent(intent);
    }
    return '/account';
  }

  // Platform staff must not be diverted by a leftover buyer/provider signup intent cookie.
  const platform = organizations.find((org) => org.kind === 'platform');
  if (platform) {
    if (intent) {
      await clearSignupIntent();
    }
    const active = organizations.find((org) => org.id === input.activeOrganizationId) ?? null;
    if (active?.kind === 'platform') {
      return workspaceHomeForKind('platform');
    }
    return '/admin';
  }

  const active = organizations.find((org) => org.id === input.activeOrganizationId) ?? null;
  if (active) {
    if (intent) {
      await clearSignupIntent();
    }
    return workspaceHomeForKind(active.kind);
  }

  if (intent) {
    const matching = organizations.find((org) => org.kind === intent);
    if (matching) {
      await clearSignupIntent();
      return workspaceHomeForKind(matching.kind);
    }
    return organizationPathForIntent(intent);
  }

  return workspaceHomeForKind(organizations[0].kind);
}

export async function resolveOnboardingDestination(input: {
  userId: string;
  emailVerified: boolean;
}): Promise<string> {
  if (!input.emailVerified) {
    return '/account/verify-email';
  }

  const intent = await readSignupIntent();
  const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const organizations = await listUserOrganizations(database, { userId: input.userId }) as Membership[];

  if (organizations.length === 0) {
    return intent ? organizationPathForIntent(intent) : '/join';
  }

  if (intent) {
    const matching = organizations.find((org) => org.kind === intent);
    if (!matching) {
      return organizationPathForIntent(intent);
    }
    await clearSignupIntent();
    return workspaceHomeForIntent(intent);
  }

  return '/account';
}
