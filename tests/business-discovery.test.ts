import { describe, expect, it } from 'vitest';
import {
  assessDiscoveryCompleteness,
  selectNextDiscoveryQuestion,
  type DiscoveryAnswer
} from '../packages/domain/src/business-discovery';
import { buildDeterministicBusinessBlueprint } from '../packages/domain/src/business-blueprint';
import { runAiWorkflow } from '../ai/src/orchestrator';
import { createMemoryAiUsageRecorder } from '../ai/src/usage';
import { promptVersionLabel } from '../ai/src/prompt-registry';

describe('AI business discovery foundation', () => {
  it('asks progressive essential questions without repeating answers', () => {
    const idea = 'I want to open a clothing brand in Cairo';
    const first = selectNextDiscoveryQuestion({ idea, answers: [] });
    expect(first).not.toBeNull();

    const answers: DiscoveryAnswer[] = [{
      dimension: first!.dimension,
      questionId: first!.id,
      question: first!.prompt,
      answer: 'Build a profitable apparel brand',
      skipped: false,
      source: 'customer_confirmed'
    }];
    const second = selectNextDiscoveryQuestion({ idea, answers });
    expect(second?.id).not.toBe(first!.id);

    const early = assessDiscoveryCompleteness({ idea, answers });
    expect(early.stage).toBe('DISCOVERY_IN_PROGRESS');
    expect(early.score).toBeGreaterThan(0);
    expect(early.score).toBeLessThan(100);
  });

  it('builds a blueprint that labels assumptions and never claims profit', () => {
    const answers: DiscoveryAnswer[] = [
      {
        dimension: 'goal',
        questionId: 'goal_outcome',
        question: 'goal',
        answer: 'Launch a small clothing brand',
        skipped: false,
        source: 'customer_confirmed'
      },
      {
        dimension: 'situation',
        questionId: 'situation_new_or_existing',
        question: 'situation',
        answer: 'Brand new',
        skipped: false,
        source: 'customer_confirmed'
      },
      {
        dimension: 'financial',
        questionId: 'financial_budget',
        question: 'budget',
        answer: 'EGP 300000',
        skipped: false,
        source: 'customer_confirmed'
      },
      {
        dimension: 'location',
        questionId: 'location_ops',
        question: 'location',
        answer: 'Cairo, prefer local',
        skipped: false,
        source: 'customer_confirmed'
      },
      {
        dimension: 'scope',
        questionId: 'scope_offer',
        question: 'offer',
        answer: 'Casual wear for young adults',
        skipped: false,
        source: 'customer_confirmed'
      },
      {
        dimension: 'scope',
        questionId: 'scope_make_or_buy',
        question: 'make',
        answer: 'Manufacture',
        skipped: false,
        source: 'customer_confirmed'
      }
    ];
    const completeness = assessDiscoveryCompleteness({
      idea: 'Clothing brand',
      answers
    });
    expect(completeness.stage).toBe('BLUEPRINT_READY_FOR_REVIEW');

    const blueprint = buildDeterministicBusinessBlueprint({
      idea: 'Clothing brand',
      answers,
      completeness
    });
    expect(blueprint.operationalNeeds.length).toBeGreaterThan(0);
    expect(blueprint.financialNotes.setupCostEstimate.source).toBe('UNKNOWN');
    expect(blueprint.honesty).toMatch(/not market research|not a supplier quote|not a promise of profit/i);
    expect(JSON.stringify(blueprint)).not.toMatch(/guaranteed profit|will succeed/i);
  });

  it('routes discovery through the orchestrator with usage recording', async () => {
    const usage = createMemoryAiUsageRecorder();
    const turn = await runAiWorkflow('business_discovery_turn', {
      idea: 'I need a software company to build my marketplace app',
      answers: []
    }, {
      environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' },
      usage
    });
    expect(turn.status).toBe('ok');
    expect(turn.adapter).toBe('deterministic_dev');
    expect(turn.nextQuestion).not.toBeNull();
    expect(usage.entries[0]?.requestType).toBe('business_discovery_turn');
    expect(promptVersionLabel('business-discovery.turn.v1')).toContain('business-discovery.turn');

    const blueprint = await runAiWorkflow('business_blueprint_generate', {
      idea: 'Marketplace app',
      answers: turn.answers
    }, {
      environment: { BLINKERA_AI_PROVIDER: 'openai', OPENAI_API_KEY: 'sk-test' },
      usage
    });
    expect(blueprint.adapter).toBe('deterministic_dev');
    expect(blueprint.fallbackReason).toMatch(/OPENAI_API_KEY missing|deterministic/i);
  });
});
