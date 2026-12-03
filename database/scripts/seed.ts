import 'dotenv/config';
import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { closeDatabase, getDatabase } from '../src/index';
import { syncCategoryCatalog } from '../src/catalog';
import { ensureDefaultCommissionPolicies } from '../src/commerce';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { member, organization, user } from '../src/schema';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../..');
for (const relative of ['.env', 'frontend/.env', 'frontend/.env.local', 'database/.env']) {
  config({ path: resolve(repoRoot, relative), override: false });
}
config({ path: resolve(repoRoot, 'database/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env.local'), override: true });

async function seed() {
  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  const db = getDatabase(DATABASE_URL);

  try {
    const count = await syncCategoryCatalog(db);
    console.info(JSON.stringify({
      level: 'info',
      event: 'seed.categories_completed',
      count
    }));

    const [platformMember] = await db
      .select({ userId: member.userId })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .where(eq(organization.kind, 'platform'))
      .limit(1);

    const actorUserId = platformMember?.userId
      ?? (await db.select({ id: user.id }).from(user).limit(1))[0]?.id;

    if (!actorUserId) {
      console.info(JSON.stringify({
        level: 'info',
        event: 'seed.commerce_skipped',
        reason: 'no_user'
      }));
      return;
    }

    const commerce = await ensureDefaultCommissionPolicies(db, {
      createdByUserId: actorUserId,
      currency: 'EGP'
    });
    console.info(JSON.stringify({
      level: 'info',
      event: 'seed.commerce_defaults',
      created: commerce.created
    }));
  } finally {
    await closeDatabase();
  }
}

seed().catch((error: unknown) => {
  console.error(JSON.stringify({
    level: 'error',
    event: 'seed.failed',
    errorType: error instanceof Error ? error.name : 'UnknownError',
    message: error instanceof Error ? error.message : 'unknown'
  }));
  process.exitCode = 1;
});
