import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { closeDatabase, getDatabase } from '@blinkera/database';
import { parseWorkerEnvironment } from '@blinkera/config/env';
import {
  createCategoryQueue,
  createCategoryWorker,
  categorySyncJobOptions,
  registerCategorySyncSchedule,
  syncCategoryCatalogJobName
} from './queue';
import { createAiQueue, createAiWorker } from './ai-queue';

async function startWorker(): Promise<void> {
  const { DATABASE_URL, REDIS_URL } = parseWorkerEnvironment(process.env);
  const database = getDatabase(DATABASE_URL);
  const queue = createCategoryQueue(REDIS_URL);
  const worker = createCategoryWorker(REDIS_URL, database);
  const aiQueue = createAiQueue(REDIS_URL);
  const aiWorker = createAiWorker(REDIS_URL, database);
  let shuttingDown = false;

  worker.on('failed', (job, error) => {
    console.error(JSON.stringify({
      level: 'error',
      event: 'worker.category_sync_failed',
      jobId: job?.id,
      errorType: error.name
    }));
  });
  worker.on('error', (error) => {
    console.error(JSON.stringify({
      level: 'error',
      event: 'worker.connection_error',
      errorType: error.name
    }));
  });
  aiWorker.on('failed', (job, error) => {
    console.error(JSON.stringify({
      level: 'error',
      event: 'worker.ai_run_failed',
      jobId: job?.id,
      errorType: error.name
    }));
  });

  try {
    await Promise.all([
      worker.waitUntilReady(),
      queue.waitUntilReady(),
      aiWorker.waitUntilReady(),
      aiQueue.waitUntilReady()
    ]);
    await registerCategorySyncSchedule(REDIS_URL);
    await queue.add(
      syncCategoryCatalogJobName,
      { trigger: 'startup' },
      { jobId: `startup-${randomUUID()}`, ...categorySyncJobOptions }
    );
  } catch (error) {
    await Promise.allSettled([worker.close(), queue.close(), aiWorker.close(), aiQueue.close()]);
    throw error;
  }
  console.info(JSON.stringify({
    level: 'info',
    event: 'worker.ready',
    queues: [queue.name, aiQueue.name]
  }));

  const shutdown = async (signal: NodeJS.Signals) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info(JSON.stringify({ level: 'info', event: 'worker.shutdown', signal }));
    try {
      await Promise.all([worker.close(), queue.close(), aiWorker.close(), aiQueue.close()]);
    } catch (error) {
      console.error(JSON.stringify({
        level: 'error',
        event: 'worker.shutdown_failed',
        errorType: error instanceof Error ? error.name : 'UnknownError'
      }));
      process.exitCode = 1;
    } finally {
      try {
        await closeDatabase();
      } catch (error) {
        console.error(JSON.stringify({
          level: 'error',
          event: 'worker.database_close_failed',
          errorType: error instanceof Error ? error.name : 'UnknownError'
        }));
        process.exitCode = 1;
      }
    }
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

startWorker().catch(async (error: unknown) => {
  console.error(JSON.stringify({
    level: 'error',
    event: 'worker.start_failed',
    errorType: error instanceof Error ? error.name : 'UnknownError'
  }));
  try {
    await closeDatabase();
  } catch (closeError) {
    console.error(JSON.stringify({
      level: 'error',
      event: 'worker.database_close_failed',
      errorType: closeError instanceof Error ? closeError.name : 'UnknownError'
    }));
  }
  process.exitCode = 1;
});
