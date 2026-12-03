import 'dotenv/config';
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { sql } from 'drizzle-orm';
import { closeDatabase, getDatabase } from '../src/index';
import { user } from '../src/schema';

config({ path: resolve(process.cwd(), '../../frontend/web/.env') });

async function main() {
  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  const db = getDatabase(DATABASE_URL);
  try {
    const ping = await db.execute(sql`select 1 as ok`);
    console.log(JSON.stringify({ ping: true, rows: ping }));
    const kind = await db.execute(sql`
      select column_name
      from information_schema.columns
      where table_name = 'organization' and column_name = 'kind'
    `);
    console.log(JSON.stringify({ organizationKindColumn: kind }));
    const users = await db.select({ id: user.id, email: user.email }).from(user).limit(5);
    console.log(JSON.stringify({ users }));
  } finally {
    await closeDatabase();
  }
}

main().catch((error: unknown) => {
  console.error(JSON.stringify({
    level: 'error',
    event: 'probe.failed',
    message: error instanceof Error ? error.message : String(error),
    name: error instanceof Error ? error.name : 'UnknownError'
  }));
  process.exitCode = 1;
});
