import { describe, expect, it } from 'vitest';
import {
  formatGoldenSuiteSummary,
  goldenScenarios,
  runGoldenSuite
} from '../ai/src/golden/index';

describe('AI-10 golden evaluation platform', () => {
  it('registers the expected deterministic scenarios', () => {
    expect(goldenScenarios.map((row) => row.id)).toEqual([
      'discovery_blueprint_pipeline',
      'discovery_no_repeat_question',
      'matching_hard_constraints',
      'proposal_eval_no_award',
      'ops_review_advisory',
      'project_analysis_labeled',
      'buyer_assist_honesty',
      'ceo_insights_no_invented_gmv'
    ]);
  });

  it('passes the deterministic golden suite', async () => {
    const result = await runGoldenSuite();
    expect(result.suiteId).toBe('blinkera-ai-golden.v1');
    expect(result.adapter).toBe('deterministic_dev');
    expect(result.honesty).toMatch(/not a live-model quality score/i);
    if (!result.passed) {
      throw new Error(formatGoldenSuiteSummary(result));
    }
    expect(result.passed).toBe(true);
    expect(result.failedCount).toBe(0);
    expect(result.scenarioCount).toBe(goldenScenarios.length);
  });
});
