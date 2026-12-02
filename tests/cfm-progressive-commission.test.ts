import { describe, expect, it } from 'vitest';
import {
  DEMO_PROGRESSIVE_EGP_TIERS,
  calculateProgressiveCommission,
  calculateProviderCommission
} from '../packages/domain/src/commerce';

describe('progressive commission engine', () => {
  it('calculates EGP 500000 marginal commission as 17450.00', () => {
    const result = calculateProgressiveCommission('500000.00', DEMO_PROGRESSIVE_EGP_TIERS, 'EGP');
    expect('status' in result).toBe(false);
    if ('status' in result) return;
    expect(result.commissionAmount).toBe('17450.00');
    expect(result.providerNetAmount).toBe('482550.00');
    expect(result.tierBreakdown?.length).toBe(4);
  });

  it('handles exact tier boundaries', () => {
    const at10k = calculateProgressiveCommission('10000.00', DEMO_PROGRESSIVE_EGP_TIERS, 'EGP');
    expect('status' in at10k).toBe(false);
    if ('status' in at10k) return;
    expect(at10k.commissionAmount).toBe('800.00');

    const at50k = calculateProgressiveCommission('50000.00', DEMO_PROGRESSIVE_EGP_TIERS, 'EGP');
    expect('status' in at50k).toBe(false);
    if ('status' in at50k) return;
    expect(at50k.commissionAmount).toBe('3200.00');
  });

  it('routes PROGRESSIVE_TIERS through calculateProviderCommission', () => {
    const result = calculateProviderCommission('500000.00', {
      kind: 'PROGRESSIVE_TIERS',
      currency: 'EGP',
      tiers: DEMO_PROGRESSIVE_EGP_TIERS
    });
    expect('status' in result).toBe(false);
    if ('status' in result) return;
    expect(result.commissionAmount).toBe('17450.00');
  });

  it('rejects ascending tier violations', () => {
    const result = calculateProgressiveCommission('1000.00', [
      { upToAmount: '5000.00', ratePercent: '8.00' },
      { upToAmount: '3000.00', ratePercent: '6.00' }
    ], 'EGP');
    expect(result).toMatchObject({ status: 'invalid' });
  });
});
