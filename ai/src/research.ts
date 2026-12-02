import { z } from 'zod';
import { readAiEnvironment, type AiEnvironment } from './config';
import { promptVersionLabel } from './prompt-registry';
import { estimateUsdCost } from './pricing';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

const researchSourceSchema = z.object({
  title: z.string().min(2).max(300),
  url: z.string().max(1000),
  snippet: z.string().max(2000),
  reliability: z.enum(['catalog', 'customer_confirmed', 'unverified', 'needs_human_review'])
});

const researchResultSchema = z.object({
  summary: z.string().min(8).max(1200),
  sources: z.array(researchSourceSchema).max(12),
  openQuestions: z.array(z.string().max(300)).max(10),
  honesty: z.string().min(8).max(500)
});

export type ResearchResult = z.infer<typeof researchResultSchema> & {
  adapter: 'deterministic_dev' | 'openai';
  requestedProvider: AiEnvironment['provider'];
  fallbackReason: string | null;
  promptVersion: string;
  estimatedCostUsd: string | null;
};

function catalogSourcesForQuery(query: string) {
  const q = query.toLowerCase();
  const sources: z.infer<typeof researchSourceSchema>[] = [];
  if (/cloth|apparel|fashion|garment/.test(q)) {
    sources.push({
      title: 'Blinkera catalog: apparel manufacturing category',
      url: '',
      snippet: 'Internal category guidance for garment production, sampling, and MOQ clarification — not a supplier quote.',
      reliability: 'catalog'
    });
  }
  if (/software|saas|app|platform|web/.test(q)) {
    sources.push({
      title: 'Blinkera catalog: software / digital product sourcing',
      url: '',
      snippet: 'Internal checklist for scope, stack constraints, and acceptance criteria. No invented vendor pricing.',
      reliability: 'catalog'
    });
  }
  if (/food|restaurant|cafe|kitchen/.test(q)) {
    sources.push({
      title: 'Blinkera catalog: F&B operations sourcing',
      url: '',
      snippet: 'Internal notes on equipment, fit-out, and compliance questions that buyers must confirm locally.',
      reliability: 'catalog'
    });
  }
  if (sources.length === 0) {
    sources.push({
      title: 'Blinkera research stub: category-agnostic discovery checklist',
      url: '',
      snippet: 'No live web search adapter is configured. Use discovery answers and ops review — do not invent market statistics.',
      reliability: 'catalog'
    });
  }
  return sources;
}

function buildDeterministicResearch(query: string): ResearchResult {
  const sources = catalogSourcesForQuery(query);
  return {
    adapter: 'deterministic_dev',
    requestedProvider: 'deterministic_dev',
    fallbackReason: null,
    promptVersion: promptVersionLabel('research.gather.v1'),
    estimatedCostUsd: '0.000000',
    summary:
      `Research for "${query.slice(0, 120)}" used labeled internal catalog notes only. External URLs and market stats were not fabricated.`,
    sources,
    openQuestions: [
      'Which claims from customer answers need independent verification?',
      'Is a licensed advisor required before commercial commitments?'
    ],
    honesty:
      'Research sources without a live search API are catalog stubs. Empty URLs mean no external citation was invented.'
  };
}

export async function runResearchAgent(
  input: { query: string; contextHints?: string[] },
  options: {
    environment?: Readonly<Record<string, string | undefined>>;
    usage?: AiUsageRecorder;
    organizationId?: string | null;
    projectId?: string | null;
  } = {}
): Promise<ResearchResult> {
  const env = readAiEnvironment(options.environment ?? process.env);
  const usage = options.usage ?? createMemoryAiUsageRecorder();
  const started = Date.now();
  const baseline = buildDeterministicResearch(input.query);
  researchResultSchema.parse(baseline);

  if (env.provider === 'openai' && env.openaiConfigured) {
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.openaiApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: env.model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'You are Blinkera research. Never invent URLs, prices, or statistics. Prefer empty url when unsure. Return JSON: summary, sources[{title,url,snippet,reliability}], openQuestions, honesty.'
            },
            {
              role: 'user',
              content: JSON.stringify({
                query: input.query,
                contextHints: input.contextHints ?? [],
                baselineSources: baseline.sources
              })
            }
          ]
        })
      });
      if (!response.ok) {
        throw new Error(`OpenAI research HTTP ${response.status}`);
      }
      const payload = await response.json() as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error('Empty research completion');
      }
      const parsed = researchResultSchema.parse(JSON.parse(content));
      const estimatedCostUsd = estimateUsdCost({
        model: env.model,
        inputTokens: payload.usage?.prompt_tokens ?? null,
        outputTokens: payload.usage?.completion_tokens ?? null
      });
      await usage.record({
        provider: 'openai',
        model: env.model,
        promptVersion: promptVersionLabel('research.gather.v1'),
        requestType: 'research',
        inputTokens: payload.usage?.prompt_tokens ?? null,
        outputTokens: payload.usage?.completion_tokens ?? null,
        estimatedCostUsd,
        durationMs: Date.now() - started,
        success: true,
        errorCode: null,
        organizationId: options.organizationId ?? null,
        projectId: options.projectId ?? null,
        createdAt: new Date()
      });
      return {
        ...parsed,
        adapter: 'openai',
        requestedProvider: env.provider,
        fallbackReason: null,
        promptVersion: promptVersionLabel('research.gather.v1'),
        estimatedCostUsd
      };
    } catch {
      // fall through
    }
  }

  await usage.record({
    provider: 'deterministic_dev',
    model: null,
    promptVersion: promptVersionLabel('research.gather.v1'),
    requestType: 'research',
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
    ...baseline,
    requestedProvider: env.provider,
    fallbackReason: env.provider === 'openai'
      ? 'OpenAI research unavailable; used labeled catalog research stubs.'
      : null
  };
}
