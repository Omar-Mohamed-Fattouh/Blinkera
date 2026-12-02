import { Queue, Worker } from 'bullmq';
import { z } from 'zod';
import { getRedisConnectionOptions } from '@blinkera/config/env';
import { processQueuedAiRun } from '@blinkera/database/ai-platform';
import type { getDatabase } from '@blinkera/database';
import { createAiRunHandlers } from './ai-run-handlers';

export const aiJobsQueueName = 'ai-jobs';
export const processAiRunJobName = 'process-ai-run';

const aiRunJobSchema = z.object({
  runId: z.string().uuid()
}).strict();

export const aiRunJobOptions = {
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 2_000 },
  removeOnComplete: { count: 200 },
  removeOnFail: { count: 1_000 }
};

export function createAiQueue(redisUrl: string) {
  return new Queue(aiJobsQueueName, {
    connection: getRedisConnectionOptions(redisUrl)
  });
}

export function createAiWorker(redisUrl: string, database: ReturnType<typeof getDatabase>) {
  return new Worker<{ runId: string }, { status: string }>(
    aiJobsQueueName,
    async (job) => {
      if (job.name !== processAiRunJobName) {
        throw new Error(`Unsupported AI queue job: ${job.name}`);
      }
      const parsed = aiRunJobSchema.parse(job.data);
      const result = await processQueuedAiRun(database, parsed.runId, createAiRunHandlers());
      if (result.status === 'not_found') {
        throw new Error(`AI run not found: ${parsed.runId}`);
      }
      if (result.status === 'failed') {
        throw new Error(`AI run failed: ${parsed.runId}`);
      }
      return { status: result.run.status };
    },
    {
      connection: getRedisConnectionOptions(redisUrl),
      concurrency: 2
    }
  );
}

export async function enqueueAiRunJob(redisUrl: string, runId: string): Promise<void> {
  const queue = createAiQueue(redisUrl);
  try {
    await queue.add(processAiRunJobName, { runId }, { jobId: `ai-run-${runId}`, ...aiRunJobOptions });
  } finally {
    await queue.close();
  }
}
