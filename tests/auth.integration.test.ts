import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBlinkeraAuth } from '../shared/auth/src/create-auth';
import { createOrganizationDraft, listOrganizationDrafts } from '../database/src/access';
import * as schema from '../database/src/schema';

const migrationDirectory = join(process.cwd(), 'database', 'drizzle');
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

function otpFromOutboxBody(body: string | null | undefined): string {
  const match = body?.match(/\b(\d{6})\b/);
  if (!match?.[1]) {
    throw new Error('Expected a 6-digit OTP in the outbox body.');
  }
  return match[1];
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
    await db.insert(schema.categories).values({ slug: 'technology', label: 'Technology' }).onConflictDoNothing();
  });

  afterEach(async () => {
    await client.close();
  });

  it('verifies email via OTP, scopes drafts to the active organization, and rotates a password via OTP', async () => {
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
    const verificationOtp = otpFromOutboxBody(verificationMessage.body);
    await auth.api.verifyEmailOTP({
      body: {
        email: 'amina@example.test',
        otp: verificationOtp
      }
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
    const jonahOtp = otpFromOutboxBody(verificationMessages[0].body);
    await auth.api.verifyEmailOTP({
      body: { email: 'jonah@example.test', otp: jonahOtp }
    });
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

    await auth.api.requestPasswordResetEmailOTP({
      body: { email: 'amina@example.test' }
    });
    const resetMessages = await db.select().from(schema.emailMessages)
      .where(eq(schema.emailMessages.purpose, 'reset_password'));
    const resetOtp = otpFromOutboxBody(resetMessages.at(-1)?.body);
    await auth.api.resetPasswordEmailOTP({
      body: {
        email: 'amina@example.test',
        otp: resetOtp,
        password: replacementPassword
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
