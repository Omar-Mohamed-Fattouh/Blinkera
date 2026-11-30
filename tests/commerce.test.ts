import { describe, expect, it } from 'vitest';
import {
  calculateProviderCommission,
  moneyToMinorUnits,
  minorUnitsToMoney,
  normalizeMoneyAmount
} from '../packages/domain/src/commerce';

describe('decimal-safe commerce helpers', () => {
  it('normalizes money without floating point', () => {
    expect(normalizeMoneyAmount('100')).toBe('100.00');
    expect(normalizeMoneyAmount('100.5')).toBe('100.50');
    expect(normalizeMoneyAmount('bad')).toBeNull();
    expect(moneyToMinorUnits('100.00')).toBe(10000);
    expect(minorUnitsToMoney(9000)).toBe('90.00');
  });

  it('calculates 10% provider commission on EGP 100000.00', () => {
    const result = calculateProviderCommission('100000.00', {
      kind: 'percentage',
      percentageRate: '10.00',
      currency: 'EGP'
    });
    expect(result).toMatchObject({
      commissionAmount: '10000.00',
      providerNetAmount: '90000.00',
      currency: 'EGP',
      policyKind: 'percentage'
    });
  });

  it('applies minimum and maximum fee bounds', () => {
    const floored = calculateProviderCommission('100.00', {
      kind: 'percentage',
      percentageRate: '1.00',
      minimumFee: '25.00',
      currency: 'EGP'
    });
    expect(floored).toMatchObject({ commissionAmount: '25.00', providerNetAmount: '75.00' });

    const capped = calculateProviderCommission('100000.00', {
      kind: 'percentage',
      percentageRate: '20.00',
      maximumFee: '5000.00',
      currency: 'EGP'
    });
    expect(capped).toMatchObject({ commissionAmount: '5000.00', providerNetAmount: '95000.00' });
  });
});
