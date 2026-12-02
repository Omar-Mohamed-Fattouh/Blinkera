import { describe, expect, it } from 'vitest';
import {
  blueprintToProjectBriefDefaults,
  blueprintToRequirementDrafts,
  buildRequirementDependencyGraph
} from '../packages/domain/src/business-blueprint';
import {
  assessDiscoveryCompleteness,
  selectNextDiscoveryQuestion,
  type DiscoveryAnswer
} from '../packages/domain/src/business-discovery';
import { scoreProviderMatch } from '../packages/domain/src/provider-matching';
import { scoreProposalDeterministic } from '../packages/domain/src/proposal-scoring';
import { buildOpsReviewPackage } from '../ai/src/ops-review';
import { evaluateProposalWithAi } from '../ai/src/proposal-evaluation';
import { generateBusinessBlueprint } from '../ai/src/blueprint';
import { runDiscoveryTurn } from '../ai/src/discovery';
import { createMemoryAiUsageRecorder } from '../ai/src/usage';

const clothingAnswers: DiscoveryAnswer[] = [
  { dimension: 'goal', questionId: 'goal_outcome', question: 'goal', answer: 'Launch clothing brand', skipped: false, source: 'customer_confirmed' },
  { dimension: 'situation', questionId: 'situation_new_or_existing', question: 'sit', answer: 'Brand new', skipped: false, source: 'customer_confirmed' },
  { dimension: 'financial', questionId: 'financial_budget', question: 'budget', answer: 'EGP 300000', skipped: false, source: 'customer_confirmed' },
  { dimension: 'location', questionId: 'location_ops', question: 'loc', answer: 'Cairo local', skipped: false, source: 'customer_confirmed' },
  { dimension: 'scope', questionId: 'scope_offer', question: 'offer', answer: 'Casual apparel', skipped: false, source: 'customer_confirmed' },
  { dimension: 'scope', questionId: 'scope_make_or_buy', question: 'make', answer: 'Manufacture', skipped: false, source: 'customer_confirmed' }
];

describe('AI intelligence golden scenarios', () => {
  it('handles clothing brand discovery → blueprint → project brief → requirements', async () => {
    const usage = createMemoryAiUsageRecorder();
    const first = await runDiscoveryTurn({ idea: 'I want to open a clothing brand', answers: [] }, {
      environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' },
      usage
    });
    expect(first.nextQuestion).not.toBeNull();

    const complete = assessDiscoveryCompleteness({ idea: 'Clothing brand', answers: clothingAnswers });
    expect(complete.stage).toBe('BLUEPRINT_READY_FOR_REVIEW');

    const blueprint = await generateBusinessBlueprint({
      idea: 'Clothing brand',
      answers: clothingAnswers
    }, { environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' }, usage });

    const defaults = blueprintToProjectBriefDefaults(blueprint.blueprint);
    expect(defaults.name.toLowerCase()).toContain('clothing');
    expect(defaults.budget).toContain('300000');

    const requirements = blueprintToRequirementDrafts(blueprint.blueprint);
    expect(requirements.length).toBeGreaterThan(0);
    expect(requirements.every((row) => row.origin === 'ai_inferred')).toBe(true);

    const graph = buildRequirementDependencyGraph(blueprint.blueprint);
    expect(graph.honesty).toMatch(/suggestion/i);
    expect(graph.nodes.length).toBe(requirements.length);
  });

  it('does not ask the same discovery question twice', () => {
    const idea = 'I have EGP 300000 and want a profitable business but no idea';
    const q1 = selectNextDiscoveryQuestion({ idea, answers: [] });
    expect(q1).not.toBeNull();
    const q2 = selectNextDiscoveryQuestion({
      idea,
      answers: [{
        dimension: q1!.dimension,
        questionId: q1!.id,
        question: q1!.prompt,
        answer: 'Extra income',
        skipped: false,
        source: 'customer_confirmed'
      }]
    });
    expect(q2?.id).not.toBe(q1!.id);
  });

  it('keeps hard match constraints above soft ranking', () => {
    const blocked = scoreProviderMatch({
      providerOrganizationId: 'p1',
      customerOrganizationId: 'c1',
      profileStatus: 'draft',
      categorySlugs: ['manufacturing'],
      opportunityCategorySlug: 'manufacturing',
      profileCompleteness: 100,
      verificationStatus: 'verified',
      portfolioCount: 10
    });
    expect(blocked.eligible).toBe(false);
    expect(blocked.totalScore).toBe(0);

    const ok = scoreProviderMatch({
      providerOrganizationId: 'p1',
      customerOrganizationId: 'c1',
      profileStatus: 'listed',
      categorySlugs: ['software-development'],
      opportunityCategorySlug: 'software-development',
      profileCompleteness: 80,
      verificationStatus: 'verified',
      portfolioCount: 2,
      capabilityOverlapCount: 2,
      serviceArea: 'Cairo',
      opportunityServiceAreaHint: 'Cairo SaaS'
    });
    expect(ok.eligible).toBe(true);
    expect(ok.totalScore).toBeGreaterThan(50);
    expect(ok.honesty).toMatch(/not predicted win rate/i);
  });

  it('scores proposals without awarding and builds ops review packages', async () => {
    const usage = createMemoryAiUsageRecorder();
    const score = await evaluateProposalWithAi({
      summary: 'We will deliver a complete packaging line with QC samples and staged shipment for food-grade cartons.',
      priceAmount: '45000.00',
      currency: 'EGP',
      deliveryTimeline: '5 weeks after artwork approval',
      commercialTerms: '40% deposit, 60% before shipment, two revision rounds.',
      providerListed: true,
      providerCategoryMatch: true,
      opportunityCategorySlug: 'packaging-and-printing',
      peerPriceAmounts: ['50000.00', '42000.00']
    }, {
      environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' },
      usage
    });
    expect(score.totalScore).toBeGreaterThan(40);
    expect(score.summary).toMatch(/does not award/i);
    expect(score.summary).not.toMatch(/winner guaranteed|automatically selects/i);

    const baseline = scoreProposalDeterministic({
      summary: 'Short',
      priceAmount: 'bad',
      currency: 'EG',
      deliveryTimeline: '',
      commercialTerms: '',
      providerListed: false,
      providerCategoryMatch: false,
      opportunityCategorySlug: null
    });
    expect(baseline.risks.length).toBeGreaterThan(0);

    const ops = await buildOpsReviewPackage({
      name: 'Food plant',
      objective: 'Establish a small food manufacturing line in Giza',
      budget: 'EGP 2,000,000',
      deadline: '9 months',
      requirementTitles: ['Machinery', 'Packaging', 'Licensing']
    }, {
      environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' },
      usage
    });
    expect(ops.publishingStrategy).toMatch(/one opportunity per approved requirement/i);
    expect(ops.honesty).toMatch(/advisory/i);
  });
});
