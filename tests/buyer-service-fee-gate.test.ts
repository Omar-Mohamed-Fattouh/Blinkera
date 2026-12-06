import { describe, expect, it } from 'vitest';
import {
  parseProjectBudgetAmount,
  quotePlatformPrice
} from '../shared/domain/src/platform-pricing';
import {
  buyerServiceFeeAllowsOpsSubmit,
  isBuyerServiceFeeStatus
} from '../shared/domain/src/projects';

describe('buyer service fee gate domain', () => {
  it('quotes EGP 50,000 at 2% as EGP 1,000 fee without charging the budget', () => {
    const quote = quotePlatformPrice({
      purpose: 'BUYER_SERVICE_FEE',
      method: 'PERCENTAGE_OF_REFERENCE',
      currency: 'USD',
      percentageRate: '2.00',
      referenceAmount: '50000.00'
    });
    expect('error' in quote).toBe(false);
    if ('error' in quote) {
      return;
    }
    expect(quote.amount).toBe('1000.00');
    expect(quote.amountMinor).toBe(100_000);
    expect(quote.referenceAmount).toBe('50000.00');
    expect(quote.amount).not.toBe(quote.referenceAmount);
  });

  it('parses free-text budgets and fails closed on empty text', () => {
    expect(parseProjectBudgetAmount('EGP 50,000')).toBe('50000.00');
    expect(parseProjectBudgetAmount('50000')).toBe('50000.00');
    expect(typeof parseProjectBudgetAmount('') !== 'string').toBe(true);
    expect(typeof parseProjectBudgetAmount('TBD later') !== 'string').toBe(true);
  });

  it('only paid or legacy fee statuses unlock ops submit', () => {
    expect(buyerServiceFeeAllowsOpsSubmit('paid')).toBe(true);
    expect(buyerServiceFeeAllowsOpsSubmit('not_required_legacy')).toBe(true);
    expect(buyerServiceFeeAllowsOpsSubmit('required')).toBe(false);
    expect(buyerServiceFeeAllowsOpsSubmit('pending')).toBe(false);
    expect(buyerServiceFeeAllowsOpsSubmit('failed')).toBe(false);
    expect(isBuyerServiceFeeStatus('paid')).toBe(true);
    expect(isBuyerServiceFeeStatus('bogus')).toBe(false);
  });
});
