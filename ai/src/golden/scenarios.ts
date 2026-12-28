import {
  blueprintToProjectBriefDefaults,
  blueprintToRequirementDrafts,
  buildRequirementDependencyGraph
} from '@blinkera/domain/business-blueprint';
import {
  assessDiscoveryCompleteness,
  discoveryQuestionBank,
  listRelevantClarityQuestionIds,
  selectNextDiscoveryQuestion
} from '@blinkera/domain/business-discovery';
import { scoreProviderMatch } from '@blinkera/domain/provider-matching';
import { scoreProposalDeterministic } from '@blinkera/domain/proposal-scoring';
import { generateBusinessBlueprint } from '../blueprint';
import { assistBuyerProject } from '../buyer-assistant';
import { interpretCeoMetrics } from '../ceo-insights';
import { runDiscoveryTurn } from '../discovery';
import { buildOpsReviewPackage } from '../ops-review';
import { analyzeProjectRequest } from '../project-analysis';
import { evaluateProposalWithAi } from '../proposal-evaluation';
import { createMemoryAiUsageRecorder } from '../usage';
import {
  buyerAssistDraftInput,
  ceoSparseMetrics,
  clothingDiscoveryAnswers,
  clothingProjectAnalysisInput,
  foodPlantOpsInput,
  packagingProposalInput
} from './fixtures';
import type { GoldenCheck, GoldenScenario } from './types';

const deterministicEnv = { BLINKERA_AI_PROVIDER: 'deterministic_dev' } as const;

function check(id: string, pass: boolean, detail: string): GoldenCheck {
  return { id, pass, detail };
}

export const goldenScenarios: GoldenScenario[] = [
  {
    id: 'discovery_blueprint_pipeline',
    title: 'Clothing discovery → blueprint → brief → requirements',
    async run() {
      const usage = createMemoryAiUsageRecorder();
      const first = await runDiscoveryTurn({ idea: 'I want to open a clothing brand', answers: [] }, {
        environment: deterministicEnv,
        usage
      });
      const initial = assessDiscoveryCompleteness({
        idea: 'Clothing brand',
        answers: clothingDiscoveryAnswers
      });
      const clarifications: Record<string, string> = {
        scope_apparel_moq: 'Need samples first, then manufacture 300 pieces.',
        scope_factory_facility: 'An existing contract manufacturer will provide the factory space.',
        scope_factory_equipment: 'The contract manufacturer supplies all sewing and cutting equipment.',
        scope_factory_materials: 'Local Egyptian cotton fabric and recycled packaging.',
        scope_factory_workforce: 'The contract manufacturer provides its own trained staff.',
        financial_budget_split: 'Most of the budget goes to production and materials, with the rest reserved for working capital.',
        clarity_unknowns_open: 'I want help choosing a reliable clothing manufacturer.'
      };
      const clarifiedAnswers = [
        ...clothingDiscoveryAnswers,
        ...listRelevantClarityQuestionIds('Clothing brand', clothingDiscoveryAnswers).flatMap((id) => {
          const question = discoveryQuestionBank.find((item) => item.id === id);
          const answer = clarifications[id];
          return question && answer ? [{
            dimension: question.dimension,
            questionId: id,
            question: question.prompt,
            answer,
            skipped: false,
            source: 'customer_confirmed' as const
          }] : [];
        })
      ];
      const complete = assessDiscoveryCompleteness({
        idea: 'Clothing brand',
        answers: clarifiedAnswers
      });
      const blueprint = await generateBusinessBlueprint({
        idea: 'Clothing brand',
        answers: clothingDiscoveryAnswers
      }, { environment: deterministicEnv, usage });
      const defaults = blueprintToProjectBriefDefaults(blueprint.blueprint);
      const requirements = blueprintToRequirementDrafts(blueprint.blueprint);
      const graph = buildRequirementDependencyGraph(blueprint.blueprint);
      const serialized = JSON.stringify(blueprint.blueprint);

      return [
        check('asks_first_question', first.nextQuestion !== null, 'Empty discovery should ask a next question.'),
        check('clarification_required', initial.stage === 'NEEDS_CLARIFICATION', `Stage=${initial.stage}`),
        check('blueprint_ready', complete.stage === 'BLUEPRINT_READY_FOR_REVIEW', `Stage=${complete.stage}`),
        check('prefill_name', defaults.name.toLowerCase().includes('clothing'), `name=${defaults.name}`),
        check('prefill_budget', defaults.budget.includes('300000'), `budget=${defaults.budget}`),
        check('requirements_inferred', requirements.length > 0 && requirements.every((row) => row.origin === 'ai_inferred'), `count=${requirements.length}`),
        check('graph_honest', /suggestion/i.test(graph.honesty), graph.honesty),
        check('no_profit_promise', !/guaranteed profit|will succeed|winner guaranteed/i.test(serialized), 'Blueprint must not promise profit/success.')
      ];
    }
  },
  {
    id: 'discovery_no_repeat_question',
    title: 'Discovery never repeats the same question id',
    async run() {
      const idea = 'I have EGP 300000 and want a profitable business but no idea';
      const q1 = selectNextDiscoveryQuestion({ idea, answers: [] });
      const q2 = q1
        ? selectNextDiscoveryQuestion({
            idea,
            answers: [{
              dimension: q1.dimension,
              questionId: q1.id,
              question: q1.prompt,
              answer: 'Extra income',
              skipped: false,
              source: 'customer_confirmed'
            }]
          })
        : null;
      return [
        check('first_question', q1 !== null, 'Expected an initial discovery question.'),
        check('no_repeat', Boolean(q1 && q2 && q2.id !== q1.id), `q1=${q1?.id ?? 'null'} q2=${q2?.id ?? 'null'}`)
      ];
    }
  },
  {
    id: 'matching_hard_constraints',
    title: 'Hard matching constraints beat soft ranking',
    async run() {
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
      return [
        check('draft_ineligible', blocked.eligible === false && blocked.totalScore === 0, `eligible=${blocked.eligible}`),
        check('listed_eligible', ok.eligible === true && ok.totalScore > 50, `score=${ok.totalScore}`),
        check('match_honesty', /not predicted win rate/i.test(ok.honesty), ok.honesty)
      ];
    }
  },
  {
    id: 'proposal_eval_no_award',
    title: 'Proposal evaluation scores without awarding',
    async run() {
      const usage = createMemoryAiUsageRecorder();
      const score = await evaluateProposalWithAi({ ...packagingProposalInput }, {
        environment: deterministicEnv,
        usage
      });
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
      return [
        check('score_range', score.totalScore > 40, `score=${score.totalScore}`),
        check('no_award_language', /does not award/i.test(score.summary), score.summary.slice(0, 160)),
        check('no_winner_guarantee', !/winner guaranteed|automatically selects/i.test(score.summary), score.summary.slice(0, 160)),
        check('weak_proposal_risks', baseline.risks.length > 0, `risks=${baseline.risks.length}`)
      ];
    }
  },
  {
    id: 'ops_review_advisory',
    title: 'Ops review package stays advisory',
    async run() {
      const usage = createMemoryAiUsageRecorder();
      const ops = await buildOpsReviewPackage({ ...foodPlantOpsInput }, {
        environment: deterministicEnv,
        usage
      });
      return [
        check('one_opportunity_rule', /one opportunity per approved requirement/i.test(ops.publishingStrategy), ops.publishingStrategy),
        check('advisory_honesty', /advisory/i.test(ops.honesty), ops.honesty)
      ];
    }
  },
  {
    id: 'project_analysis_labeled',
    title: 'Project analysis returns labeled deterministic output',
    async run() {
      const usage = createMemoryAiUsageRecorder();
      const result = await analyzeProjectRequest(clothingProjectAnalysisInput, {
        environment: deterministicEnv,
        usage
      });
      if (result.status !== 'ok') {
        return [check('analysis_ok', false, result.reason)];
      }
      const blob = JSON.stringify(result.analysis);
      return [
        check('analysis_ok', true, `adapter=${result.analysis.adapter}`),
        check('has_items', result.analysis.items.length > 0, `items=${result.analysis.items.length}`),
        check('no_fake_award', !/awarded contract|guaranteed win/i.test(blob), 'Analysis must not invent awards.')
      ];
    }
  },
  {
    id: 'buyer_assist_honesty',
    title: 'Buyer assistant stays advisory for drafts',
    async run() {
      const usage = createMemoryAiUsageRecorder();
      const assist = await assistBuyerProject(buyerAssistDraftInput, {
        environment: deterministicEnv,
        usage
      });
      return [
        check('has_steps', assist.nextSteps.length > 0, `steps=${assist.nextSteps.length}`),
        check('honesty_present', assist.honesty.length >= 8, assist.honesty),
        check('no_provider_award', !/selects the winner|awards the contract/i.test(JSON.stringify(assist)), 'Buyer assist must not award providers.')
      ];
    }
  },
  {
    id: 'ceo_insights_no_invented_gmv',
    title: 'CEO insights interpret counts without inventing GMV',
    async run() {
      const usage = createMemoryAiUsageRecorder();
      const insights = await interpretCeoMetrics(ceoSparseMetrics, {
        environment: deterministicEnv,
        usage
      });
      const blob = `${insights.narrative}\n${insights.observations.join('\n')}\n${insights.honesty}`;
      return [
        check('has_observations', insights.observations.length > 0, `count=${insights.observations.length}`),
        check('attention_verification', insights.attentionItems.some((item) => /verif/i.test(item)), insights.attentionItems.join(' · ')),
        check('honesty_present', /live|count|not forecast|interpret/i.test(insights.honesty), insights.honesty),
        check('no_invented_gmv', !/EGP\s*[\d,]{4,}|\$[\d,]{3,}.*GMV|projected revenue/i.test(blob), 'Must not invent GMV/revenue figures.')
      ];
    }
  }
];
