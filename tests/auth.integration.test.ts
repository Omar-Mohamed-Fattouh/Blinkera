import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBlinkeraAuth } from '../packages/auth/src/create-auth';
import { createOrganizationDraft, listOrganizationDrafts } from '../packages/database/src/access';
import * as schema from '../packages/database/src/schema';

const migrationDirectory = join(process.cwd(), 'packages', 'database', 'drizzle');
const migrationFiles = readdirSync(migrationDirectory)
  .filter((name) => /^\d+_.*\.sql$/.test(name))
  .sort();

function sessionCookie(headers: Headers): string {
  const cookies = headers.getSetCookie?.() ?? [];
  const cookie = cookies.map((value) => value.split(';')[0]).filter(Boolean).join('; ');
  if (!cookie) {
    throw new Error('Expected an authentication session cookie.');
  }
  return cookie;
}

describe('authentication and organization isolation', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    for (const migrationFile of migrationFiles) {
      await client.exec(readFileSync(join(migrationDirectory, migrationFile), 'utf8'));
    }
    db = drizzle(client, { schema });
    await db.insert(schema.categories).values({ slug: 'technology', label: 'Technology' });
  });

  afterEach(async () => {
    await client.close();
  });

  it('verifies email, scopes drafts to the active organization, and rotates a password', async () => {
    const auth = createBlinkeraAuth({
      db,
      baseURL: 'http://localhost:3000',
      secret: 'test-auth-secret-must-be-32-characters',
      emailDelivery: 'outbox'
    });
    const password = 'correct-horse-battery';
    const replacementPassword = 'correct-horse-battery-2';

    await auth.api.signUpEmail({
      body: {
        name: 'Amina Hassan',
        email: 'Amina@Example.Test',
        password,
        callbackURL: '/account'
      }
    });

    const [verificationMessage] = await db.select().from(schema.emailMessages)
      .where(eq(schema.emailMessages.purpose, 'verify_email'));
    const verificationToken = new URL(verificationMessage.link).searchParams.get('token');
    expect(verificationToken).toBeTruthy();
    await auth.api.verifyEmail({
      query: { token: verificationToken ?? '' }
    });

    const signedIn = await auth.api.signInEmail({
      body: { email: 'amina@example.test', password },
      returnHeaders: true
    });
    const cookie = sessionCookie(signedIn.headers);
    const organization = await auth.api.createOrganization({
      body: { name: 'Northwind Atelier', slug: 'northwind-atelier' },
      headers: new Headers({ cookie })
    });
    const session = await auth.api.getSession({
      headers: new Headers({ cookie })
    });

    if (!session) {
      throw new Error('Expected a verified session.');
    }
    expect(session.user.email).toBe('amina@example.test');
    expect(session.user.emailVerified).toBe(true);
    expect(session.session.activeOrganizationId).toBe(organization.id);

    const created = await createOrganizationDraft(db, {
      userId: session.user.id,
      organizationId: organization.id,
      categorySlug: 'technology',
      customerObjective: 'Source a private ordering portal for a furniture workshop.',
      businessContext: 'Workshop clients',
      budgetRange: 'USD 8000-12000',
      timeline: 'Eight weeks',
      capabilities: ['Customer accounts']
    });
    expect(created.status).toBe('created');

    await auth.api.signUpEmail({
      body: {
        name: 'Jonah Ellis',
        email: 'jonah@example.test',
        password,
        callbackURL: '/account'
      }
    });
    const verificationMessages = await db.select().from(schema.emailMessages)
      .where(eq(schema.emailMessages.recipient, 'jonah@example.test'));
    const jonahToken = new URL(verificationMessages[0].link).searchParams.get('token');
    await auth.api.verifyEmail({ query: { token: jonahToken ?? '' } });
    const jonahSignIn = await auth.api.signInEmail({
      body: { email: 'jonah@example.test', password },
      returnHeaders: true
    });
    const jonahCookie = sessionCookie(jonahSignIn.headers);
    const jonahOrganization = await auth.api.createOrganization({
      body: { name: 'Harbor Candle', slug: 'harbor-candle' },
      headers: new Headers({ cookie: jonahCookie })
    });
    const jonahSession = await auth.api.getSession({
      headers: new Headers({ cookie: jonahCookie })
    });
    const crossTenantRead = await listOrganizationDrafts(db, {
      userId: jonahSession?.user.id ?? '',
      organizationId: organization.id,
      limit: 50
    });
    const crossTenantWrite = await createOrganizationDraft(db, {
      userId: jonahSession?.user.id ?? '',
      organizationId: organization.id,
      categorySlug: 'technology',
      customerObjective: 'This request must not be stored for another organization.',
      businessContext: '',
      budgetRange: '',
      timeline: '',
      capabilities: []
    });
    const ownRead = await listOrganizationDrafts(db, {
      userId: jonahSession?.user.id ?? '',
      organizationId: jonahOrganization.id,
      limit: 50
    });

    expect(crossTenantRead.status).toBe('forbidden');
    expect(crossTenantWrite.status).toBe('forbidden');
    expect(ownRead.status).toBe('ok');
    if (ownRead.status === 'ok') {
      expect(ownRead.rows).toHaveLength(0);
    }

    await auth.api.requestPasswordReset({
      body: {
        email: 'amina@example.test',
        redirectTo: 'http://localhost:3000/account/password/reset'
      }
    });
    const [resetMessage] = await db.select().from(schema.emailMessages)
      .where(eq(schema.emailMessages.purpose, 'reset_password'));
    const resetToken = new URL(resetMessage.link).pathname.split('/').filter(Boolean).at(-1);
    if (!resetToken) {
      throw new Error('Expected a password reset token.');
    }
    await auth.api.resetPassword({
      body: {
        token: resetToken,
        newPassword: replacementPassword
      }
    });

    await expect(auth.api.signInEmail({
      body: { email: 'amina@example.test', password }
    })).rejects.toThrow();
    await expect(auth.api.signInEmail({
      body: { email: 'amina@example.test', password: replacementPassword }
    })).resolves.toMatchObject({
      user: { email: 'amina@example.test' }
    });
  });
});
