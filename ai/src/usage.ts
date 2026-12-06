export type AiUsageRecord = {
  provider: 'deterministic_dev' | 'openai' | 'python_nlp' | 'gemini';
  model: string | null;
  promptVersion: string;
  requestType: string;
  inputTokens: number | null;
  outputTokens: number | null;
  estimatedCostUsd: string | null;
  durationMs: number;
  success: boolean;
  errorCode: string | null;
  organizationId: string | null;
  projectId: string | null;
  createdAt: Date;
};

export type AiUsageRecorder = {
  record(entry: AiUsageRecord): Promise<void>;
};

/** In-memory recorder for development. Replace with DB persistence in a later slice. */
export function createMemoryAiUsageRecorder(): AiUsageRecorder & { entries: AiUsageRecord[] } {
  const entries: AiUsageRecord[] = [];
  return {
    entries,
    async record(entry) {
      entries.push(entry);
    }
  };
}
