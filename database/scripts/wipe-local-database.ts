/**
 * Destructive local-only wipe. Requires explicit flags and a localhost DATABASE_URL.
 * Never runs against remote/production hosts.
 */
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

function assertLocalDatabaseUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('DATABASE_URL is not a valid URL.');
  }
  const host = parsed.hostname.toLowerCase();
  const localHosts = new Set(['127.0.0.1', 'localhost', '::1']);
  if (!localHosts.has(host)) {
    throw new Error(`Refusing wipe: host "${host}" is not localhost.`);
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing wipe: NODE_ENV=production.');
  }
}

async function main(): Promise<void> {
  if (process.env.BLINKERA_ALLOW_LOCAL_WIPE !== '1') {
    throw new Error('Refusing wipe: set BLINKERA_ALLOW_LOCAL_WIPE=1 explicitly.');
  }
  if (process.env.BLINKERA_CONFIRM_LOCAL_WIPE !== 'WIPE_LOCAL_ALL_DATA') {
    throw new Error('Refusing wipe: set BLINKERA_CONFIRM_LOCAL_WIPE=WIPE_LOCAL_ALL_DATA.');
  }

  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  assertLocalDatabaseUrl(DATABASE_URL);

  const db = getDatabase(DATABASE_URL);
  // Drop app data and the migration ledger so migrate recreates tables.
  await db.execute(sql.raw('DROP SCHEMA IF EXISTS public CASCADE'));
  await db.execute(sql.raw('DROP SCHEMA IF EXISTS drizzle CASCADE'));
  await db.execute(sql.raw('CREATE SCHEMA public'));
  await db.execute(sql.raw('GRANT ALL ON SCHEMA public TO CURRENT_USER'));
  await db.execute(sql.raw('GRANT ALL ON SCHEMA public TO public'));

  console.info(
    JSON.stringify({
      level: 'info',
      event: 'local.database_wiped',
      honesty: 'Local schema dropped. Re-run db:migrate then staff/synthetic seeds.',
      host: new URL(DATABASE_URL).hostname
    })
  );
}

main()
  .catch((error: unknown) => {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'local.database_wipe_failed',
        errorType: error instanceof Error ? error.name : 'UnknownError',
        message: error instanceof Error ? error.message : String(error)
      })
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await closeDatabase();
    } catch {
      // ignore
    }
  });
