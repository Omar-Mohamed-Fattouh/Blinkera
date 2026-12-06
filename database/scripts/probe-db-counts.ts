import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { closeDatabase, getDatabase } from '../src/index';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../..');
for (const relative of ['.env', 'frontend/.env', 'frontend/.env.local', 'database/.env']) {
  config({ path: resolve(repoRoot, relative), override: false });
}
config({ path: resolve(repoRoot, 'database/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env.local'), override: true });

const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
const db = getDatabase(DATABASE_URL);
const rows = await db.execute(sql`
  select
    (select count(*)::int from "user") as users,
    (select count(*)::int from organization) as orgs,
    (select count(*)::int from projects) as projects,
    (select count(*)::int from provider_profiles) as providers,
    (select count(*)::int from opportunities) as opportunities,
    (select count(*)::int from categories) as categories,
    (select count(*)::int from proposals) as proposals,
    (select count(*)::int from conversation_messages) as messages
`);
console.log(JSON.stringify(rows, null, 2));
await closeDatabase();
