import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { QueueEvents } from 'bullmq';
import { categoryCatalog } from '@blinkera/domain/categories';
import { closeDatabase, getDatabase } from '@blinkera/database';
import { parseWorkerEnvironment, getRedisConnectionOptions } from '@blinkera/config/env';
import {
  createCategoryQueue,
  createCategoryWorker,
  registerCategorySyncSchedule,
  syncCategoryCatalogJobName
} from './queue';

async function runWorkerSmokeTest(): Promise<void> {
  const { DATABASE_URL, REDIS_URL } = parseWorkerEnvironment(process.env);
  const database = getDatabase(DATABASE_URL);
  const worker = createCategoryWorker(REDIS_URL, database);
  const queue = createCategoryQueue(REDIS_URL);
  const events = new QueueEvents('category-catalog', {
    connection: getRedisConnectionOptions(REDIS_URL)
  });

  try {
    await Promise.all([worker.waitUntilReady(), queue.waitUntilReady(), events.waitUntilReady()]);
    await registerCategorySyncSchedule(REDIS_URL);
    const job = await queue.add(
      syncCategoryCatalogJobName,
      { trigger: 'smoke' },
      { jobId: `smoke-${randomUUID()}`, attempts: 1, removeOnComplete: true, removeOnFail: true }
    );
    const result = await job.waitUntilFinished(events, 30_000);
    if (result.categoryCount !== categoryCatalog.length) {
      throw new Error(`Worker synchronized ${result.categoryCount} categories; expected ${categoryCatalog.length}.`);
    }

    console.info(JSON.stringify({
      level: 'info',
      event: 'worker.smoke_passed',
      categoryCount: result.categoryCount
    }));
  } finally {
    try {
      await Promise.all([worker.close(), queue.close(), events.close()]);
    } finally {
      await closeDatabase();
    }
  }
}

runWorkerSmokeTest().catch((error: unknown) => {
  console.error(JSON.stringify({
    level: 'error',
    event: 'worker.smoke_failed',
    errorType: error instanceof Error ? error.name : 'UnknownError'
  }));
  process.exitCode = 1;
});
