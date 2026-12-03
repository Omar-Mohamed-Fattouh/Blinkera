/**
 * Versioned model pricing for usage/cost tracking.
 * Rates are approximate public list estimates — labeled, never presented as invoices.
 */
export const aiPricingVersion = 'pricing.v1';

const usdPer1MTokens: Record<string, { input: number; output: number }> = {
  'gpt-4.1-mini': { input: 0.4, output: 1.6 },
  'gpt-4.1': { input: 2, output: 8 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'text-embedding-3-small': { input: 0.02, output: 0 },
  'deterministic_dev': { input: 0, output: 0 },
  'python_nlp': { input: 0, output: 0 }
};

export function estimateUsdCost(input: {
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
}): string | null {
  if (input.inputTokens == null && input.outputTokens == null) {
    return null;
  }
  const key = input.model && usdPer1MTokens[input.model] ? input.model : 'gpt-4.1-mini';
  const rates = usdPer1MTokens[key] ?? usdPer1MTokens['gpt-4.1-mini']!;
  const inputCost = ((input.inputTokens ?? 0) / 1_000_000) * rates.input;
  const outputCost = ((input.outputTokens ?? 0) / 1_000_000) * rates.output;
  return (inputCost + outputCost).toFixed(6);
}
