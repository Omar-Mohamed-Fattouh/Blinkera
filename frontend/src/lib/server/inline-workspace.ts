import { headers } from 'next/headers';
import { eq } from 'drizzle-orm';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { organization } from '@blinkera/database/schema';
import { getAuth } from './auth';
import { logServerError } from './logger';

export type InlineWorkspaceResult =
  | { status: 'ok'; organizationId: string }
  | { status: 'invalid' | 'failed'; reason: string };

/**
 * Builds a URL-safe, collision-resistant slug for a buyer workspace.
 * The slug is never shown to the user; it is derived from the company name.
 */
export function workspaceSlugFromName(name: string): string {
  const base =
    name
      .trim()
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'workspace';
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

/**
 * Creates a customer (buyer) organization for a signed-in, verified user during
 * the project-creation flow, and makes it the active organization.
 *
 * This is intentionally NOT a server action: it is only called from other
 * server actions after the caller's session has been verified.
 */
export async function createCustomerWorkspaceInline(rawName: string): Promise<InlineWorkspaceResult> {
  const name = rawName.trim();
  if (name.length < 2 || name.length > 120) {
    return { status: 'invalid', reason: 'Company name must be between 2 and 120 characters.' };
  }

  const requestHeaders = await headers();
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const created = await getAuth().api.createOrganization({
      body: { name, slug: workspaceSlugFromName(name) },
      headers: requestHeaders
    });
    const organizationId = created?.id ?? null;
    if (!organizationId) {
      return { status: 'failed', reason: 'The company workspace could not be created. Try again.' };
    }

    await database
      .update(organization)
      .set({ kind: 'customer' })
      .where(eq(organization.id, organizationId));
    await getAuth().api.setActiveOrganization({
      body: { organizationId },
      headers: requestHeaders
    });

    return { status: 'ok', organizationId };
  } catch (error) {
    logServerError('workspace.inline_create_failed', 'projects', error);
    return { status: 'failed', reason: 'The company workspace could not be created. Try again.' };
  }
}
