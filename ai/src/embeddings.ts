import { createHash } from 'node:crypto';
import { readAiEnvironment } from './config';
import { estimateUsdCost } from './pricing';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

export const embeddingDimensions = 64;

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1)
    .slice(0, 400);
}

/** Deterministic bag-of-words hash embedding — labeled, for hybrid retrieval without inventing semantic claims. */
export function buildDeterministicHashEmbedding(text: string, dimensions = embeddingDimensions): number[] {
  const vector = Array.from({ length: dimensions }, () => 0);
  for (const token of tokenize(text)) {
    const digest = createHash('sha256').update(token).digest();
    const index = digest.readUInt16BE(0) % dimensions;
    const sign = digest[2]! % 2 === 0 ? 1 : -1;
    vector[index]! += sign;
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => Number((value / norm).toFixed(6)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < length; i += 1) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }
  if (normA === 0 || normB === 0) {
    return 0;
  }
  return Number((dot / (Math.sqrt(normA) * Math.sqrt(normB))).toFixed(6));
}

export function contentHash(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

export type EmbeddingResult = {
  adapter: 'deterministic_hash' | 'openai';
  model: string;
  vector: number[];
  dimensions: number;
  contentHash: string;
  estimatedCostUsd: string | null;
  fallbackReason: string | null;
};

export async function embedText(
  text: string,
  options: {
    environment?: Readonly<Record<string, string | undefined>>;
    usage?: AiUsageRecorder;
    organizationId?: string | null;
    projectId?: string | null;
  } = {}
): Promise<EmbeddingResult> {
  const env = readAiEnvironment(options.environment ?? process.env);
  const usage = options.usage ?? createMemoryAiUsageRecorder();
  const started = Date.now();
  const hash = contentHash(text);
  const deterministic = buildDeterministicHashEmbedding(text);

  if (env.provider === 'openai' && env.openaiConfigured) {
    try {
      const response = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.openaiApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'text-embedding-3-small',
          input: text.slice(0, 8000)
        })
      });
      if (!response.ok) {
        throw new Error(`OpenAI embeddings HTTP ${response.status}`);
      }
      const payload = await response.json() as {
        data?: Array<{ embedding?: number[] }>;
        usage?: { prompt_tokens?: number; total_tokens?: number };
      };
      const vector = payload.data?.[0]?.embedding;
      if (!vector || vector.length < 8) {
        throw new Error('Invalid embedding vector');
      }
      // Down-project to embeddingDimensions for storage consistency in this slice.
      const projected = Array.from({ length: embeddingDimensions }, (_, index) => {
        const chunk = Math.floor(vector.length / embeddingDimensions);
        const start = index * chunk;
        const slice = vector.slice(start, start + chunk);
        const avg = slice.reduce((sum, value) => sum + value, 0) / Math.max(slice.length, 1);
        return Number(avg.toFixed(6));
      });
      const norm = Math.sqrt(projected.reduce((sum, value) => sum + value * value, 0)) || 1;
      const normalized = projected.map((value) => Number((value / norm).toFixed(6)));
      const inputTokens = payload.usage?.prompt_tokens ?? payload.usage?.total_tokens ?? null;
      const estimatedCostUsd = estimateUsdCost({
        model: 'text-embedding-3-small',
        inputTokens,
        outputTokens: 0
      });
      await usage.record({
        provider: 'openai',
        model: 'text-embedding-3-small',
        promptVersion: 'embeddings.v1',
        requestType: 'embedding',
        inputTokens,
        outputTokens: 0,
        estimatedCostUsd,
        durationMs: Date.now() - started,
        success: true,
        errorCode: null,
        organizationId: options.organizationId ?? null,
        projectId: options.projectId ?? null,
        createdAt: new Date()
      });
      return {
        adapter: 'openai',
        model: 'text-embedding-3-small',
        vector: normalized,
        dimensions: embeddingDimensions,
        contentHash: hash,
        estimatedCostUsd,
        fallbackReason: null
      };
    } catch {
      // fall through to deterministic
    }
  }

  await usage.record({
    provider: 'deterministic_dev',
    model: 'deterministic_hash',
    promptVersion: 'embeddings.v1',
    requestType: 'embedding',
    inputTokens: null,
    outputTokens: null,
    estimatedCostUsd: '0.000000',
    durationMs: Date.now() - started,
    success: true,
    errorCode: env.provider === 'openai' && !env.openaiConfigured ? 'openai_credentials_missing' : null,
    organizationId: options.organizationId ?? null,
    projectId: options.projectId ?? null,
    createdAt: new Date()
  });

  return {
    adapter: 'deterministic_hash',
    model: 'deterministic_hash',
    vector: deterministic,
    dimensions: embeddingDimensions,
    contentHash: hash,
    estimatedCostUsd: '0.000000',
    fallbackReason: env.provider === 'openai'
      ? 'OpenAI embeddings unavailable; used labeled deterministic_hash embedding.'
      : null
  };
}
