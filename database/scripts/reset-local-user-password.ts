/**
 * Local-only password reset for a known email. Refuses production NODE_ENV.
 */
import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, eq } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { closeDatabase, getDatabase } from '../src/index';
import { account, member, organization, user } from '../src/schema';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../..');
for (const relative of ['.env', 'database/.env', 'frontend/.env', 'frontend/.env.local']) {
  config({ path: resolve(repoRoot, relative), override: false });
}
config({ path: resolve(repoRoot, 'frontend/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env.local'), override: true });

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing local password reset in production.');
  }

  const email = (process.argv[2] || '').trim().toLowerCase();
  const password = (process.argv[3] || 'SoftaLocalReset1!').trim();
  if (!email.includes('@')) {
    throw new Error('Usage: tsx scripts/reset-local-user-password.ts <email> [password]');
  }
  if (password.length < 12) {
    throw new Error('Password must be at least 12 characters.');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const [row] = await db.select().from(user).where(eq(user.email, email)).limit(1);
  if (!row) {
    throw new Error(`No user found for ${email}`);
  }

  const hashed = await hashPassword(password);
  const [cred] = await db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, row.id), eq(account.providerId, 'credential')))
    .limit(1);

  if (cred) {
    await db.update(account).set({ password: hashed }).where(eq(account.id, cred.id));
  } else {
    await db.insert(account).values({
      id: `acct_${row.id}`,
      accountId: row.id,
      providerId: 'credential',
      userId: row.id,
      password: hashed
    });
  }

  await db.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, row.id));

  const orgs = await db
    .select({
      name: organization.name,
      slug: organization.slug,
      kind: organization.kind
    })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.userId, row.id));

  console.log(JSON.stringify({
    event: 'local.password_reset',
    email: row.email,
    name: row.name,
    password,
    organizations: orgs
  }, null, 2));
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await closeDatabase();
    } catch {
      // ignore
    }
  });
