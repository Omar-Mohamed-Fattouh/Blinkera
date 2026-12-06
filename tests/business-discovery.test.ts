import { describe, expect, it } from 'vitest';
import {
  assessDiscoveryCompleteness,
  isVagueDiscoveryAnswer,
  selectNextDiscoveryQuestion,
  type DiscoveryAnswer
} from '../shared/domain/src/business-discovery';
import {
  applyBlueprintOverviewEdits,
  applyBlueprintRequirementDecisions,
  approveBusinessBlueprint,
  buildDeterministicBusinessBlueprint
} from '../shared/domain/src/business-blueprint';
import { assessRequirementPublishReadiness } from '../shared/domain/src/requirements';
import { runAiWorkflow } from '../ai/src/orchestrator';
import { createMemoryAiUsageRecorder } from '../ai/src/usage';
import { promptVersionLabel } from '../ai/src/prompt-registry';
import { runDiscoveryTurn } from '../ai/src/discovery';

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
        answer: 'Hire builders/providers',
        skipped: false,
        source: 'customer_confirmed'
      },
      {
        dimension: 'scope',
        questionId: 'scope_apparel_moq',
        question: 'moq',
        answer: 'Need samples first',
        skipped: false,
        source: 'customer_confirmed'
      },
      {
        dimension: 'risk',
        questionId: 'clarity_unknowns_open',
        question: 'unknowns',
        answer: 'I need help choosing a reliable local factory and understanding licensing.',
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
    expect(blueprint.operationalNeeds[0]?.id).toMatch(/^need-/);
    expect(blueprint.operationalNeeds[0]?.decision).toBe('pending');
    expect(blueprint.overview.targetMarket.source).toMatch(/AI_SUGGESTED|NEEDS_CONFIRMATION|UNKNOWN/);
    expect(blueprint.financialNotes.setupCostEstimate.source).toBe('UNKNOWN');
    expect(blueprint.honesty).toMatch(/not market research|not a supplier quote|not a promise of profit/i);
    expect(JSON.stringify(blueprint)).not.toMatch(/guaranteed profit|will succeed/i);

    const pendingApprove = approveBusinessBlueprint(blueprint);
    expect(pendingApprove.status).toBe('pending_required');

    const decided = applyBlueprintRequirementDecisions(
      blueprint,
      blueprint.operationalNeeds.map((need) => ({
        id: need.id,
        decision: need.requiredness === 'optional' ? 'rejected' : 'accepted'
      }))
    );
    const approved = approveBusinessBlueprint(decided);
    expect(approved.status).toBe('ok');
    expect(approved.blueprint.completeness.stage).toBe('APPROVED_BY_BUYER');
    expect(approved.blueprint.operationalNeeds.every((need) => need.decision === 'accepted')).toBe(true);
  });

  it('keeps asking a confused furniture-factory founder until facility/equipment clarity exists', () => {
    const idea = 'عايز أفتح مصنع أثاث ومعايا 4 مليون ومحتاج مكن وخشب ومكان';
    expect(isVagueDiscoveryAnswer('مش عارف')).toBe(true);
    expect(isVagueDiscoveryAnswer('Need CNC routers and edge banders for cabinets')).toBe(false);

    const first = selectNextDiscoveryQuestion({ idea, answers: [] });
    expect(first).not.toBeNull();

    const essentials: DiscoveryAnswer[] = [
      {
        dimension: 'goal',
        questionId: 'goal_outcome',
        question: 'goal',
        answer: 'Open a furniture factory',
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
        answer: 'EGP 4000000',
        skipped: false,
        source: 'customer_confirmed'
      },
      {
        dimension: 'location',
        questionId: 'location_ops',
        question: 'location',
        answer: 'Cairo',
        skipped: false,
        source: 'customer_confirmed'
      },
      {
        dimension: 'scope',
        questionId: 'scope_offer',
        question: 'offer',
        answer: 'Residential furniture',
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

    const mid = assessDiscoveryCompleteness({ idea, answers: essentials });
    expect(mid.stage).toBe('NEEDS_CLARIFICATION');
    expect(mid.missingClarityQuestionIds.length).toBeGreaterThan(0);

    const next = selectNextDiscoveryQuestion({ idea, answers: essentials });
    expect(next?.id).toMatch(/scope_factory_|financial_budget_split|clarity_unknowns/);

    // Short location answers are treated as vague and must be clarified before moving on.
    const vagueLocation = selectNextDiscoveryQuestion({
      idea,
      answers: essentials.map((row) => (
        row.questionId === 'location_ops'
          ? { ...row, answer: 'مش عارف' }
          : row
      ))
    });
    expect(vagueLocation?.id).toBe('clarify_location_ops');

    const vagueFacility = [
      ...essentials,
      {
        dimension: 'constraints' as const,
        questionId: 'scope_factory_facility',
        question: 'facility',
        answer: 'مش عارف',
        skipped: false,
        source: 'customer_confirmed' as const
      }
    ];
    const followUp = selectNextDiscoveryQuestion({ idea, answers: vagueFacility });
    expect(followUp?.id).toBe('clarify_scope_factory_facility');
  });

  it('surfaces topic-tagged discovery questions only when relevant', () => {
    const software = selectNextDiscoveryQuestion({
      idea: 'I want to start a software company and build a marketplace app',
      answers: []
    });
    expect(software).not.toBeNull();

    const clothingNext = selectNextDiscoveryQuestion({
      idea: 'I want a clothing brand with local manufacturing',
      answers: [
        {
          dimension: 'goal',
          questionId: 'goal_outcome',
          question: 'goal',
          answer: 'Launch apparel',
          skipped: false,
          source: 'customer_confirmed'
        }
      ]
    });
    // After goal, clothing ideas should prefer make/buy or apparel MOQ over software stack.
    expect(clothingNext?.id).not.toBe('scope_software_stack');
  });

  it('labels “I don’t know” answers as unknown provenance and keeps asking', async () => {
    const turn = await runDiscoveryTurn({
      idea: 'I want to open a clothing brand in Cairo',
      answers: [],
      latestAnswer: {
        questionId: 'goal_outcome',
        question: 'What outcome are you aiming for?',
        dimension: 'goal',
        answer: "I don't know"
      }
    }, {
      environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' }
    });
    expect(turn.adapter).toBe('deterministic_dev');
    expect(turn.answers.some((row) => row.questionId === 'goal_outcome' && row.source === 'unknown')).toBe(true);
    expect(turn.nextQuestion).not.toBeNull();
    expect(turn.missingInfo.length).toBeGreaterThan(0);
  });

  it('falls back honestly when OpenAI is requested without credentials', async () => {
    const usage = createMemoryAiUsageRecorder();
    const turn = await runDiscoveryTurn({
      idea: 'Clothing brand starter',
      answers: []
    }, {
      environment: { BLINKERA_AI_PROVIDER: 'openai' },
      usage
    });
    expect(turn.adapter).toBe('deterministic_dev');
    expect(turn.fallbackReason).toMatch(/OPENAI_API_KEY|deterministic/i);
    expect(usage.entries[0]?.errorCode).toBe('openai_credentials_missing');
  });

  it('promotes edited overview fields to CUSTOMER_CONFIRMED only', () => {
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
        answer: 'Hire builders/providers',
        skipped: false,
        source: 'customer_confirmed'
      }
    ];
    const completeness = assessDiscoveryCompleteness({
      idea: 'Clothing brand',
      answers
    });
    const blueprint = buildDeterministicBusinessBlueprint({
      idea: 'Clothing brand',
      answers,
      completeness
    });
    const edited = applyBlueprintOverviewEdits(blueprint, {
      objective: 'Launch a profitable but honest apparel label in Cairo',
      targetMarket: 'Young adults in Cairo'
    });
    expect(edited.overview.objective.source).toBe('CUSTOMER_CONFIRMED');
    expect(edited.overview.targetMarket.source).toBe('CUSTOMER_CONFIRMED');
    expect(edited.overview.idea.source).toBe(blueprint.overview.idea.source);
  });

  it('surfaces soft readiness warnings for missing category and unmet deps', () => {
    const readiness = assessRequirementPublishReadiness({
      id: 'req-1',
      title: 'Factory sourcing',
      status: 'approved',
      categorySlug: null,
      description: 'Need a reliable apparel factory',
      dependsOn: [{ id: 'req-0', title: 'Brand identity', status: 'suggested' }]
    });
    expect(readiness.ready).toBe(false);
    expect(readiness.reasons.some((row) => /category/i.test(row))).toBe(true);
    expect(readiness.reasons.some((row) => /Brand identity/i.test(row))).toBe(true);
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
