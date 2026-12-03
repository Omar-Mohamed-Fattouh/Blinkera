import { Queue, Worker } from 'bullmq';
import { z } from 'zod';
import { getRedisConnectionOptions } from '@blinkera/config/env';
import { syncCategoryCatalog } from '@blinkera/database/catalog';
import type { getDatabase } from '@blinkera/database';

export const categoryCatalogQueueName = 'category-catalog';
export const syncCategoryCatalogJobName = 'sync-category-catalog';

const categorySyncJobSchema = z.object({
  trigger: z.enum(['startup', 'scheduled', 'smoke'])
}).strict();

export const categorySyncJobOptions = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 1_000 },
  removeOnComplete: { count: 100 },
  removeOnFail: { count: 1_000 }
};

export function createCategoryQueue(redisUrl: string) {
  return new Queue(categoryCatalogQueueName, {
    connection: getRedisConnectionOptions(redisUrl)
  });
}

export function createCategoryWorker(redisUrl: string, database: ReturnType<typeof getDatabase>) {
  return new Worker<{ trigger: string }, { categoryCount: number }>(
    categoryCatalogQueueName,
    async (job) => {
      if (job.name !== syncCategoryCatalogJobName) {
        throw new Error(`Unsupported category queue job: ${job.name}`);
      }

      categorySyncJobSchema.parse(job.data);
      return { categoryCount: await syncCategoryCatalog(database) };
    },
    {
      connection: getRedisConnectionOptions(redisUrl),
      concurrency: 1
    }
  );
}

export async function registerCategorySyncSchedule(redisUrl: string): Promise<void> {
  const queue = createCategoryQueue(redisUrl);
  try {
    await queue.upsertJobScheduler(
      'daily-category-catalog-sync',
      { every: 24 * 60 * 60 * 1_000 },
      {
        name: syncCategoryCatalogJobName,
        data: { trigger: 'scheduled' },
        opts: categorySyncJobOptions
      }
    );
  } finally {
    await queue.close();
  }
}
