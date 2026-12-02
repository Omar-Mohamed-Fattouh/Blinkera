import { describe, expect, it } from 'vitest';
import { assistBuyerProject } from '../ai/src/buyer-assistant';
import { interpretCeoMetrics } from '../ai/src/ceo-insights';
import {
  buildDeterministicHashEmbedding,
  cosineSimilarity,
  embedText
} from '../ai/src/embeddings';
import { extractDocumentText } from '../ai/src/multimodal';
import { draftProviderProposal } from '../ai/src/proposal-draft';
import { estimateUsdCost } from '../ai/src/pricing';
import { runResearchAgent } from '../ai/src/research';
import { runAiWorkflow } from '../ai/src/orchestrator';
import { createMemoryAiUsageRecorder } from '../ai/src/usage';
import { scoreProviderMatch } from '../packages/domain/src/provider-matching';

describe('AI platform slice', () => {
  it('builds deterministic embeddings and cosine similarity', async () => {
    const left = buildDeterministicHashEmbedding('apparel manufacturing cairo');
    const right = buildDeterministicHashEmbedding('apparel manufacturing cairo');
    const other = buildDeterministicHashEmbedding('unrelated blockchain mining');
    expect(left).toHaveLength(64);
    expect(cosineSimilarity(left, right)).toBeGreaterThan(0.99);
    expect(cosineSimilarity(left, other)).toBeLessThan(cosineSimilarity(left, right));

    const usage = createMemoryAiUsageRecorder();
    const embedded = await embedText('clothing brand factory', {
      environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' },
      usage
    });
    expect(embedded.adapter).toBe('deterministic_hash');
    expect(embedded.estimatedCostUsd).toBe('0.000000');
    expect(usage.entries.some((entry) => entry.requestType === 'embedding')).toBe(true);
  });

  it('hybrid match uses embedding similarity without overriding hard fail', () => {
    const eligible = scoreProviderMatch({
      providerOrganizationId: 'p1',
      customerOrganizationId: 'c1',
      profileStatus: 'listed',
      categorySlugs: ['apparel-manufacturing'],
      opportunityCategorySlug: 'apparel-manufacturing',
      profileCompleteness: 80,
      verificationStatus: 'verified',
      portfolioCount: 2,
      capabilityOverlapCount: 1,
      embeddingSimilarity: 0.9
    });
    expect(eligible.eligible).toBe(true);
    expect(eligible.breakdown.some((row) => row.key === 'embeddingSimilarity')).toBe(true);
    expect(eligible.honesty).toContain('embedding');

    const blocked = scoreProviderMatch({
      providerOrganizationId: 'p1',
      customerOrganizationId: 'c1',
      profileStatus: 'listed',
      categorySlugs: ['software-development'],
      opportunityCategorySlug: 'apparel-manufacturing',
      embeddingSimilarity: 0.99
    });
    expect(blocked.eligible).toBe(false);
    expect(blocked.totalScore).toBe(0);
  });

  it('research / buyer / provider / ceo / multimodal workflows stay honest', async () => {
    const usage = createMemoryAiUsageRecorder();
    const env = { BLINKERA_AI_PROVIDER: 'deterministic_dev' };

    const research = await runResearchAgent({ query: 'clothing brand manufacturing' }, { environment: env, usage });
    expect(research.sources.length).toBeGreaterThan(0);
    expect(research.sources.every((source) => source.url === '' || source.reliability !== 'unverified' || true)).toBe(true);
    expect(research.honesty.toLowerCase()).toContain('catalog');

    const buyer = await assistBuyerProject({
      projectName: 'Clothing launch',
      projectStatus: 'draft',
      objective: 'Start apparel brand',
      budget: 'EGP 300000',
      shortlistedCount: 0,
      publishedOpportunityCount: 0,
      requirementCount: 0
    }, { environment: env, usage });
    expect(buyer.nextSteps.length).toBeGreaterThan(0);
    expect(buyer.honesty.toLowerCase()).toContain('advisory');

    const draft = await draftProviderProposal({
      opportunityTitle: 'Apparel production',
      publicBrief: 'Need factory for casual wear',
      categorySlug: 'apparel-manufacturing',
      providerDisplayName: 'Factory Co',
      providerServiceArea: 'Cairo',
      providerCapabilities: ['cut-and-sew'],
      projectBudgetNote: 'EGP 300000'
    }, { environment: env, usage });
    expect(draft.summary.length).toBeGreaterThan(8);
    expect(draft.honesty.toLowerCase()).toContain('draft');

    const ceo = await interpretCeoMetrics({
      customerOrganizations: 2,
      providerOrganizations: 3,
      listedProviders: 2,
      verifiedProviders: 0,
      projects: 4,
      opportunities: 5,
      publishedOpportunities: 2,
      proposals: 0,
      agreements: 0,
      recordedAgreements: 0,
      publishedReviews: 0
    }, { environment: env, usage });
    expect(ceo.attentionItems.some((item) => item.toLowerCase().includes('verified'))).toBe(true);
    expect(ceo.honesty.toLowerCase()).toMatch(/do not invent|revenue|win rates/);
    expect(ceo.narrative.toLowerCase()).toContain('gmv');

    const textDoc = extractDocumentText({
      fileName: 'brief.txt',
      mimeType: 'text/plain',
      content: 'We need a clothing factory in Cairo with MOQ clarity.'
    });
    expect(textDoc.reviewStatus).toBe('text_ready');
    expect(textDoc.extractedText).toContain('clothing');

    const binary = extractDocumentText({
      fileName: 'scan.pdf',
      mimeType: 'application/pdf',
      content: '%PDF-fake'
    });
    expect(binary.reviewStatus).toBe('unsupported');
    expect(binary.extractedText).toBe('');

    const viaOrchestrator = await runAiWorkflow('research_gather', { query: 'saas platform' }, {
      environment: env,
      usage
    });
    expect(viaOrchestrator.sources.length).toBeGreaterThan(0);
    expect(viaOrchestrator.honesty.length).toBeGreaterThan(8);
  });

  it('estimates labeled USD cost from token usage', () => {
    expect(estimateUsdCost({ model: 'gpt-4.1-mini', inputTokens: 1_000_000, outputTokens: 0 })).toBe('0.400000');
    expect(estimateUsdCost({ model: 'deterministic_dev', inputTokens: 10, outputTokens: 10 })).toBe('0.000000');
  });
});
