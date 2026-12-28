import { describe, expect, it } from 'vitest';
import {
  MAX_MONEY_MINOR_UNITS,
  minorUnitsToMoney,
  moneyToMinorUnits,
  normalizeMoneyAmount
} from '../shared/domain/src/commerce';
import { quotePlatformPrice } from '../shared/domain/src/platform-pricing';

describe('money conversion bounds', () => {
  it('converts decimal amounts exactly up to the supported maximum', () => {
    expect(moneyToMinorUnits('0')).toBe(0);
    expect(moneyToMinorUnits('1.2')).toBe(120);
    expect(moneyToMinorUnits('1,234.56')).toBe(123456);
    expect(moneyToMinorUnits('999999999999.99')).toBe(MAX_MONEY_MINOR_UNITS);
    expect(minorUnitsToMoney(MAX_MONEY_MINOR_UNITS)).toBe('999999999999.99');
  });

  it('rejects amounts above the supported maximum and unsafe integers', () => {
    for (const value of ['1000000000000', '90071992547409.91', '9'.repeat(400), '-1', '1.001']) {
      expect(moneyToMinorUnits(value)).toBeNull();
      expect(normalizeMoneyAmount(value)).toBeNull();
    }
    for (const value of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, MAX_MONEY_MINOR_UNITS + 1]) {
      expect(() => minorUnitsToMoney(value)).toThrow();
    }
  });

  it('calculates large platform fees exactly and rejects invalid fee limits', () => {
    const quote = quotePlatformPrice({
      purpose: 'BUYER_SERVICE_FEE',
      method: 'PERCENTAGE_OF_REFERENCE',
      currency: 'EGP',
      percentageRate: '2.50',
      referenceAmount: '999999999999.99'
    });
    expect('error' in quote).toBe(false);
    if (!('error' in quote)) expect(quote.amount).toBe('24999999999.99');

    expect(quotePlatformPrice({
      purpose: 'BUYER_SERVICE_FEE',
      method: 'FIXED_AMOUNT',
      currency: 'EGP',
      fixedAmount: '10.00',
      maximumFee: '1000000000000'
    })).toHaveProperty('error');
  });
});
