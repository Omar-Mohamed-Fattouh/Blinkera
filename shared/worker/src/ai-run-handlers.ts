import { embedText } from '@blinkera/ai/embeddings';
import { runResearchAgent } from '@blinkera/ai/research';
import type { AiRunHandlers } from '@blinkera/database/ai-platform';

/** AI orchestration handlers for queued runs — kept out of `@blinkera/database`. */
export function createAiRunHandlers(): AiRunHandlers {
  return {
    async runEmbedding(input) {
      const embedded = await embedText(input.text, {
        organizationId: input.organizationId,
        projectId: input.projectId
      });
      return {
        adapter: embedded.adapter,
        model: embedded.model,
        vector: embedded.vector,
        dimensions: embedded.dimensions,
        contentHash: embedded.contentHash,
        estimatedCostUsd: embedded.estimatedCostUsd
      };
    },
    async runResearch(input) {
      const research = await runResearchAgent(
        { query: input.query, contextHints: input.contextHints },
        { organizationId: input.organizationId, projectId: input.projectId }
      );
      return {
        adapter: research.adapter,
        summary: research.summary,
        estimatedCostUsd: research.estimatedCostUsd,
        sources: research.sources
      };
    }
  };
}
