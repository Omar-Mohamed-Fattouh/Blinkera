import { config } from 'dotenv';
import { createHash, randomBytes } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, eq } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { closeDatabase, getDatabase } from '../src/index';
import { ensureDefaultCommissionPolicies } from '../src/commerce';
import { assertPlatformOwnerSeedAllowed } from '../src/platform-owner-seed-policy';
import { account, member, organization, user } from '../src/schema';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../..');
for (const relative of ['.env', 'database/.env', 'frontend/.env', 'frontend/.env.local']) {
  config({ path: resolve(repoRoot, relative), override: false });
}
config({ path: resolve(repoRoot, 'frontend/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env.local'), override: true });

const PLATFORM_ORG_ID = 'org-blinkera-platform';

/** Single local platform owner — ops + finance + support + CEO desk in one seat. */
const OWNER_EMAIL = 'omar@blinkera.local';
const OWNER_PASSWORD = 'BlinkeraPlatform1!';
const OWNER_NAME = 'Omar Fattouh';

function newId(prefix: string): string {
  return `${prefix}_${createHash('sha256').update(randomBytes(24)).digest('hex').slice(0, 24)}`;
}

async function upsertOwner(
  db: ReturnType<typeof getDatabase>,
  input: { email: string; password: string; name: string }
) {
  const hashedPassword = await hashPassword(input.password);
  const [existingUser] = await db
    .select()
    .from(user)
    .where(eq(user.email, input.email))
    .limit(1);

  let staff = existingUser;
  if (!staff) {
    const userId = newId('user');
    const [created] = await db
      .insert(user)
      .values({
        id: userId,
        name: input.name,
        email: input.email,
        emailVerified: true,
        createdAt: new Date(),
        updatedAt: new Date()
      })
      .returning();
    staff = created!;
  } else {
    const [updated] = await db
      .update(user)
      .set({
        name: input.name,
        emailVerified: true,
        updatedAt: new Date()
      })
      .where(eq(user.id, staff.id))
      .returning();
    staff = updated!;
  }

  const [credential] = await db
    .select()
    .from(account)
    .where(and(eq(account.userId, staff.id), eq(account.providerId, 'credential')))
    .limit(1);

  if (!credential) {
    await db.insert(account).values({
      id: newId('acct'),
      accountId: staff.id,
      providerId: 'credential',
      userId: staff.id,
      password: hashedPassword,
      createdAt: new Date(),
      updatedAt: new Date()
    });
  } else {
    await db
      .update(account)
      .set({
        password: hashedPassword,
        updatedAt: new Date()
      })
      .where(eq(account.id, credential.id));
  }

  const [membership] = await db
    .select()
    .from(member)
    .where(and(eq(member.organizationId, PLATFORM_ORG_ID), eq(member.userId, staff.id)))
    .limit(1);

  if (!membership) {
    await db.insert(member).values({
      id: `member-platform-${staff.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 18)}`,
      organizationId: PLATFORM_ORG_ID,
      userId: staff.id,
      role: 'owner'
    });
  } else if (membership.role !== 'owner') {
    await db.update(member).set({ role: 'owner' }).where(eq(member.id, membership.id));
  }

  return staff;
}

async function main() {
  const ownerEmail = (process.argv[2] || process.env.PLATFORM_OWNER_EMAIL || OWNER_EMAIL)
    .trim()
    .toLowerCase();
  const ownerPassword = (process.argv[3] || process.env.PLATFORM_OWNER_PASSWORD || OWNER_PASSWORD).trim();
  const ownerName = (process.env.PLATFORM_OWNER_NAME || OWNER_NAME).trim() || OWNER_NAME;

  if (!ownerEmail.includes('@')) {
    throw new Error('PLATFORM_OWNER_EMAIL must be a valid email.');
  }
  if (ownerPassword.length < 12) {
    throw new Error('PLATFORM_OWNER_PASSWORD must be at least 12 characters.');
  }

  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  assertPlatformOwnerSeedAllowed({
    nodeEnv: process.env.NODE_ENV,
    databaseUrl: DATABASE_URL,
    explicitEmail: Boolean((process.argv[2] || process.env.PLATFORM_OWNER_EMAIL || '').trim()),
    explicitPassword: Boolean((process.argv[3] || process.env.PLATFORM_OWNER_PASSWORD || '').trim()),
    password: ownerPassword
  });
  const db = getDatabase(DATABASE_URL);

  try {
    await db
      .insert(organization)
      .values({
        id: PLATFORM_ORG_ID,
        name: 'Blinkera Platform',
        slug: 'blinkera-platform',
        kind: 'platform',
        createdAt: new Date()
      })
      .onConflictDoNothing();

    const owner = await upsertOwner(db, {
      email: ownerEmail,
      password: ownerPassword,
      name: ownerName
    });

    const commerce = await ensureDefaultCommissionPolicies(db, {
      createdByUserId: owner.id,
      currency: 'EGP'
    });

    console.info(JSON.stringify({
      level: 'info',
      event: 'seed.platform_owner_ready',
      platformOrganizationId: PLATFORM_ORG_ID,
      owner: {
        email: ownerEmail,
        name: ownerName,
        role: 'owner',
        userId: owner.id,
        purpose: 'Single platform seat — operations, finance, support, and CEO intelligence'
      },
      commerceDefaultsCreated: commerce.created,
      next: 'Open /platform → sign in → platform command center'
    }, null, 2));
  } finally {
    await closeDatabase();
  }
}

main().catch((error: unknown) => {
  const cause =
    error && typeof error === 'object' && 'cause' in error
      ? (error as { cause?: unknown }).cause
      : undefined;
  console.error(JSON.stringify({
    level: 'error',
    event: 'seed.platform_owner_failed',
    message: error instanceof Error ? error.message : String(error),
    cause: cause instanceof Error ? cause.message : cause ? String(cause) : undefined
  }));
  process.exitCode = 1;
});
