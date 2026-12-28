import { headers } from 'next/headers';
import { readAuthEnvironment } from '@blinkera/config/env';
import { getAuth } from './auth';
import { logServerError } from './logger';
import { renderCached } from './render-cache';

export function readRequestSession() {
  return renderCached('session', async () => getAuth().api.getSession({ headers: await headers() }));
}

export type WorkspaceAccess =
  | { status: 'unconfigured' }
  | { status: 'unavailable' }
  | { status: 'anonymous' }
  | { status: 'unverified' }
  | { status: 'no_organization' }
  | { status: 'ready'; userId: string; organizationId: string };

async function readSession() {
  if (readAuthEnvironment(process.env).status !== 'configured') {
    return { status: 'unconfigured' as const };
  }

  try {
    const session = await readRequestSession();
    if (!session) {
      return { status: 'anonymous' as const };
    }
    if (!session.user.emailVerified) {
      return { status: 'unverified' as const };
    }
    return { status: 'verified' as const, session };
  } catch (error) {
    logServerError('workspace.session_unavailable', 'workspace', error);
    return { status: 'unavailable' as const };
  }
}

export async function readVerifiedAccount(): Promise<Exclude<WorkspaceAccess, { status: 'no_organization' | 'ready' }> | { status: 'ready'; userId: string }> {
  const result = await readSession();
  if (result.status !== 'verified') {
    return result;
  }
  return { status: 'ready', userId: result.session.user.id };
}

export async function readActiveOrganization(): Promise<WorkspaceAccess> {
  const result = await readSession();
  if (result.status !== 'verified') {
    return result;
  }
  const organizationId = result.session.session.activeOrganizationId;
  if (!organizationId) {
    return { status: 'no_organization' };
  }
  return {
    status: 'ready',
    userId: result.session.user.id,
    organizationId
  };
}
