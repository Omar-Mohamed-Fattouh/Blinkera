import { describe, expect, it } from 'vitest';
import {
  DEMO_PROGRESSIVE_EGP_TIERS,
  calculateProgressiveCommission,
  parseCommissionTiersInput
} from '../packages/domain/src/commerce';

describe('progressive tier authoring', () => {
  it('parses JSON schedules and keeps demo math', () => {
    const parsed = parseCommissionTiersInput(JSON.stringify(DEMO_PROGRESSIVE_EGP_TIERS));
    expect(parsed.status).toBe('ok');
    if (parsed.status !== 'ok') {
      return;
    }
    const calc = calculateProgressiveCommission('500000.00', parsed.tiers, 'EGP');
    expect('status' in calc).toBe(false);
    if ('status' in calc) {
      return;
    }
    expect(calc.commissionAmount).toBe('17450.00');
  });

  it('parses line schedules with an open-ended final band', () => {
    const parsed = parseCommissionTiersInput(
      ['10000.00|8.00', '50000.00|6.00', '*|4.00'].join('\n')
    );
    expect(parsed.status).toBe('ok');
    if (parsed.status !== 'ok') {
      return;
    }
    expect(parsed.tiers.at(-1)?.upToAmount).toBeNull();
    expect(parsed.tiers).toHaveLength(3);
  });

  it('rejects descending caps', () => {
    const parsed = parseCommissionTiersInput(
      JSON.stringify([
        { upToAmount: '50000.00', ratePercent: '6.00' },
        { upToAmount: '10000.00', ratePercent: '8.00' },
        { upToAmount: null, ratePercent: '1.00' }
      ])
    );
    expect(parsed.status).toBe('invalid');
  });
});
