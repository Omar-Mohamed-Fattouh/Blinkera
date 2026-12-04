import { config } from 'dotenv';
import { createHash, randomBytes } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, eq } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { closeDatabase, getDatabase } from '../src/index';
import { ensureDefaultCommissionPolicies } from '../src/commerce';
import { account, member, organization, user } from '../src/schema';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../..');
for (const relative of ['.env', 'database/.env', 'frontend/.env', 'frontend/.env.local']) {
  config({ path: resolve(repoRoot, relative), override: false });
}
config({ path: resolve(repoRoot, 'frontend/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env.local'), override: true });
// Optional last-wins env file for remote DBs (e.g. SEED_ENV_FILE=.env.vercel.production).
if (process.env.SEED_ENV_FILE) {
  config({ path: resolve(repoRoot, process.env.SEED_ENV_FILE), override: true });
}

const PLATFORM_ORG_ID = 'org-blinkera-platform';

const ADMIN_EMAIL = 'ops@blinkera.local';
const ADMIN_PASSWORD = 'BlinkeraOpsLocal1!';
const ADMIN_NAME = 'Blinkera Ops Admin';

const CEO_EMAIL = 'ceo@blinkera.local';
const CEO_PASSWORD = 'BlinkeraCeoLocal1!';
const CEO_NAME = 'Blinkera CEO';

const FINANCE_EMAIL = 'finance@blinkera.local';
const FINANCE_PASSWORD = 'BlinkeraFinanceLocal1!';
const FINANCE_NAME = 'Blinkera Finance';

const SUPPORT_EMAIL = 'support@blinkera.local';
const SUPPORT_PASSWORD = 'BlinkeraSupportLocal1!';
const SUPPORT_NAME = 'Blinkera Support';

function newId(prefix: string): string {
  return `${prefix}_${createHash('sha256').update(randomBytes(24)).digest('hex').slice(0, 24)}`;
}

async function upsertStaffUser(
  db: ReturnType<typeof getDatabase>,
  input: {
    email: string;
    password: string;
    name: string;
    role: 'admin' | 'member' | 'owner' | 'finance' | 'support';
  }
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
        name: staff.name || input.name,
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
      role: input.role
    });
  } else if (membership.role !== input.role) {
    await db.update(member).set({ role: input.role }).where(eq(member.id, membership.id));
  }

  return staff;
}

async function main() {
  // Optional CLI override still seeds Admin; CEO is always ensured.
  const adminEmail = (process.argv[2] || process.env.PLATFORM_OWNER_EMAIL || ADMIN_EMAIL)
    .trim()
    .toLowerCase();
  const adminPassword = (process.argv[3] || process.env.PLATFORM_OWNER_PASSWORD || ADMIN_PASSWORD).trim();
  const adminName = (process.env.PLATFORM_OWNER_NAME || ADMIN_NAME).trim() || ADMIN_NAME;

  if (!adminEmail.includes('@')) {
    throw new Error('PLATFORM_OWNER_EMAIL must be a valid email.');
  }
  if (adminPassword.length < 12) {
    throw new Error('PLATFORM_OWNER_PASSWORD must be at least 12 characters.');
  }

  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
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

    const admin = await upsertStaffUser(db, {
      email: adminEmail,
      password: adminPassword,
      name: adminName,
      role: adminEmail === ADMIN_EMAIL ? 'admin' : 'owner'
    });

    const ceo = await upsertStaffUser(db, {
      email: CEO_EMAIL,
      password: CEO_PASSWORD,
      name: CEO_NAME,
      role: 'member'
    });

    const finance = await upsertStaffUser(db, {
      email: FINANCE_EMAIL,
      password: FINANCE_PASSWORD,
      name: FINANCE_NAME,
      role: 'finance'
    });

    const support = await upsertStaffUser(db, {
      email: SUPPORT_EMAIL,
      password: SUPPORT_PASSWORD,
      name: SUPPORT_NAME,
      role: 'support'
    });

    const commerce = await ensureDefaultCommissionPolicies(db, {
      createdByUserId: admin.id,
      currency: 'EGP'
    });

    console.info(JSON.stringify({
      level: 'info',
      event: 'seed.platform_staff_ready',
      platformOrganizationId: PLATFORM_ORG_ID,
      admin: {
        email: adminEmail,
        password: adminPassword,
        role: adminEmail === ADMIN_EMAIL ? 'admin' : 'owner',
        userId: admin.id,
        purpose: 'Ops HR — organize, match, publish, evaluate, verify'
      },
      ceo: {
        email: CEO_EMAIL,
        password: CEO_PASSWORD,
        role: 'member',
        userId: ceo.id,
        purpose: 'CEO Intelligence — reports and insights only'
      },
      finance: {
        email: FINANCE_EMAIL,
        password: FINANCE_PASSWORD,
        role: 'finance',
        userId: finance.id,
        purpose: 'Finance desk — commissions, payouts, sandbox payments'
      },
      support: {
        email: SUPPORT_EMAIL,
        password: SUPPORT_PASSWORD,
        role: 'support',
        userId: support.id,
        purpose: 'Support desk — tickets, inbox, disputes intake'
      },
      commerceDefaultsCreated: commerce.created,
      next: 'Admin → /ops · Finance → /finance · Support → /ops/inbox · CEO → /blinkera-ceo'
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
    event: 'seed.platform_staff_failed',
    message: error instanceof Error ? error.message : String(error),
    cause: cause instanceof Error ? cause.message : cause ? String(cause) : undefined
  }));
  process.exitCode = 1;
});
