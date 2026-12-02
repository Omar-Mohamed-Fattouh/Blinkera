/**
 * PE-8 labeled synthetic scale seed.
 * Refuses to run unless BLINKERA_ALLOW_SYNTHETIC_SEED=1.
 * Creates SYNTH_-prefixed orgs only — never claims production customers.
 */
import { config } from 'dotenv';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { categoryCatalog } from '@blinkera/domain/categories';
import { syncCategoryCatalog } from '../src/catalog';
import { closeDatabase, getDatabase } from '../src/index';
import {
  account,
  member,
  organization,
  projects,
  providerProfileCategories,
  providerProfiles,
  user
} from '../src/schema';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../..');
for (const relative of ['.env', 'frontend/.env', 'frontend/.env.local', 'database/.env']) {
  config({ path: resolve(repoRoot, relative), override: false });
}

function id(prefix: string, key: string): string {
  return `${prefix}_${createHash('sha256').update(key).digest('hex').slice(0, 20)}`;
}

async function main(): Promise<void> {
  if (process.env.BLINKERA_ALLOW_SYNTHETIC_SEED !== '1') {
    throw new Error('Refusing PE-8 synthetic seed: set BLINKERA_ALLOW_SYNTHETIC_SEED=1 explicitly.');
  }

  const requested = Number(process.env.BLINKERA_SYNTHETIC_COUNT ?? '100');
  const count = Number.isFinite(requested) ? Math.max(1, Math.min(10_000, Math.floor(requested))) : 100;
  if (count > 500 && process.env.BLINKERA_SYNTHETIC_CONFIRM_LARGE !== '1') {
    throw new Error('Counts above 500 require BLINKERA_SYNTHETIC_CONFIRM_LARGE=1.');
  }

  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  const db = getDatabase(DATABASE_URL);
  await syncCategoryCatalog(db);

  const passwordHash = await hashPassword('SyntheticLocalOnly1!');
  let createdProviders = 0;
  let createdBuyers = 0;

  for (let index = 0; index < count; index += 1) {
    const buyerUserId = id('user', `synth-buyer-${index}`);
    const buyerOrgId = id('org', `synth-buyer-org-${index}`);
    const providerUserId = id('user', `synth-provider-${index}`);
    const providerOrgId = id('org', `synth-provider-org-${index}`);
    const category = categoryCatalog[index % categoryCatalog.length]!;

    const [existingBuyer] = await db.select({ id: user.id }).from(user).where(eq(user.id, buyerUserId)).limit(1);
    if (!existingBuyer) {
      await db.insert(user).values({
        id: buyerUserId,
        name: `SYNTH Buyer ${index}`,
        email: `synth.buyer.${index}@example.invalid`,
        emailVerified: true
      });
      await db.insert(account).values({
        id: id('acct', `synth-buyer-acct-${index}`),
        accountId: buyerUserId,
        providerId: 'credential',
        userId: buyerUserId,
        password: passwordHash
      });
      await db.insert(organization).values({
        id: buyerOrgId,
        name: `SYNTH Buyer Org ${index}`,
        slug: `synth-buyer-${index}`,
        kind: 'customer',
        createdAt: new Date()
      });
      await db.insert(member).values({
        id: id('mem', `synth-buyer-mem-${index}`),
        organizationId: buyerOrgId,
        userId: buyerUserId,
        role: 'owner',
        createdAt: new Date()
      });
      await db.insert(projects).values({
        organizationId: buyerOrgId,
        createdByUserId: buyerUserId,
        name: `SYNTH Project ${index}`,
        objective: `Labeled synthetic buyer need ${index} for ${category.label}. Not a real customer.`,
        budget: '10000.00',
        deadline: '90 days',
        status: 'draft'
      });
      createdBuyers += 1;
    }

    const [existingProvider] = await db.select({ id: user.id }).from(user).where(eq(user.id, providerUserId)).limit(1);
    if (!existingProvider) {
      await db.insert(user).values({
        id: providerUserId,
        name: `SYNTH Provider ${index}`,
        email: `synth.provider.${index}@example.invalid`,
        emailVerified: true
      });
      await db.insert(account).values({
        id: id('acct', `synth-provider-acct-${index}`),
        accountId: providerUserId,
        providerId: 'credential',
        userId: providerUserId,
        password: passwordHash
      });
      await db.insert(organization).values({
        id: providerOrgId,
        name: `SYNTH Provider Org ${index}`,
        slug: `synth-provider-${index}`,
        kind: 'provider',
        createdAt: new Date()
      });
      await db.insert(member).values({
        id: id('mem', `synth-provider-mem-${index}`),
        organizationId: providerOrgId,
        userId: providerUserId,
        role: 'owner',
        createdAt: new Date()
      });
      await db.insert(providerProfiles).values({
        organizationId: providerOrgId,
        summary: `Labeled synthetic provider ${index}. Not a real supplier.`,
        serviceArea: 'Synthetic Region',
        status: 'listed',
        legalName: `SYNTH Provider ${index} LLC`,
        verificationStatus: 'unverified',
        profileCompleteness: 40,
        updatedByUserId: providerUserId
      });
      await db.insert(providerProfileCategories).values({
        organizationId: providerOrgId,
        categorySlug: category.slug
      });
      createdProviders += 1;
    }
  }

  console.info(JSON.stringify({
    level: 'info',
    event: 'pe8.synthetic_seed_complete',
    labeled: true,
    count,
    createdBuyers,
    createdProviders,
    honesty: 'SYNTH_ entities only. Not production customers or providers.'
  }));
}

main()
  .catch((error: unknown) => {
    console.error(JSON.stringify({
      level: 'error',
      event: 'pe8.synthetic_seed_failed',
      errorType: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message : String(error)
    }));
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await closeDatabase();
    } catch {
      // ignore
    }
  });
