import 'dotenv/config';
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { closeDatabase, getDatabase } from '../src/index';
import { syncCategoryCatalog } from '../src/catalog';
import {
  member,
  organization,
  providerProfileCapabilities,
  providerProfileCategories,
  providerProfiles,
  user
} from '../src/schema';

config({ path: resolve(process.cwd(), '../../frontend/web/.env') });

async function main() {
  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  const db = getDatabase(DATABASE_URL);
  try {
    await syncCategoryCatalog(db);

    const [demoUser] = await db
      .select()
      .from(user)
      .where(eq(user.email, 'omar.demo@example.test'))
      .limit(1);
    if (!demoUser) {
      throw new Error('Demo user omar.demo@example.test was not found. Register first.');
    }

    const [platform] = await db
      .insert(organization)
      .values({
        id: 'org-blinkera-platform',
        name: 'Blinkera Platform',
        slug: 'blinkera-platform',
        kind: 'platform',
        createdAt: new Date()
      })
      .onConflictDoNothing()
      .returning();

    const platformId = platform?.id ?? 'org-blinkera-platform';
    await db.insert(member).values({
      id: 'member-platform-omar',
      organizationId: platformId,
      userId: demoUser.id,
      role: 'admin'
    }).onConflictDoNothing();

    await db.insert(organization).values({
      id: 'org-cairo-cartons',
      name: 'Cairo Cartons',
      slug: 'cairo-cartons',
      kind: 'provider',
      createdAt: new Date()
    }).onConflictDoNothing();

    await db.insert(member).values({
      id: 'member-provider-omar',
      organizationId: 'org-cairo-cartons',
      userId: demoUser.id,
      role: 'owner'
    }).onConflictDoNothing();

    await db.insert(providerProfiles).values({
      organizationId: 'org-cairo-cartons',
      summary: 'We print and manufacture export cartons for manufacturers across Egypt.',
      serviceArea: 'Cairo and Giza',
      status: 'listed',
      updatedByUserId: demoUser.id
    }).onConflictDoNothing();

    await db.insert(providerProfileCategories).values({
      organizationId: 'org-cairo-cartons',
      categorySlug: 'packaging-and-printing'
    }).onConflictDoNothing();

    await db.insert(providerProfileCapabilities).values({
      organizationId: 'org-cairo-cartons',
      capability: 'Carton printing'
    }).onConflictDoNothing();

    console.info(JSON.stringify({
      level: 'info',
      event: 'seed.ops_demo_completed',
      platformOrganizationId: platformId,
      providerOrganizationId: 'org-cairo-cartons',
      userId: demoUser.id
    }));
  } finally {
    await closeDatabase();
  }
}

main().catch((error: unknown) => {
  console.error(JSON.stringify({
    level: 'error',
    event: 'seed.ops_demo_failed',
    message: error instanceof Error ? error.message : String(error)
  }));
  process.exitCode = 1;
});
