import 'dotenv/config';
import { closeDatabase, getDatabase } from '../src/index';
import { syncCategoryCatalog } from '../src/catalog';
import { parseDatabaseEnvironment } from '@blinkera/config/env';

async function seedCategories() {
  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  const db = getDatabase(DATABASE_URL);

  try {
    const count = await syncCategoryCatalog(db);
    console.info(JSON.stringify({
      level: 'info',
      event: 'seed.categories_completed',
      count
    }));
  } finally {
    await closeDatabase();
  }
}

seedCategories().catch((error: unknown) => {
  console.error(JSON.stringify({
    level: 'error',
    event: 'seed.categories_failed',
    errorType: error instanceof Error ? error.name : 'UnknownError'
  }));
  process.exitCode = 1;
});
