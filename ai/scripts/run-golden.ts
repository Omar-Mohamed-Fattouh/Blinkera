/**
 * CLI: pnpm --filter @blinkera/ai eval:golden
 * Exits non-zero when any golden scenario fails.
 */
import { formatGoldenSuiteSummary, runGoldenSuite } from '../src/golden/index';

const result = await runGoldenSuite();
console.log(formatGoldenSuiteSummary(result));
console.log(JSON.stringify({
  suiteId: result.suiteId,
  passed: result.passed,
  passedCount: result.passedCount,
  failedCount: result.failedCount,
  scenarioCount: result.scenarioCount,
  ranAt: result.ranAt
}));

if (!result.passed) {
  process.exitCode = 1;
}
