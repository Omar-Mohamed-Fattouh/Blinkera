import { describe, expect, it } from 'vitest';
import { quotePlatformPrice } from '../shared/domain/src/platform-pricing';
import { safeWorkspacePath } from '../shared/contracts/src/auth';
import {
  resolveStripeOperationalMode,
  stripeLiveChargesAllowed,
  stripeTestModeConfigured
} from '../shared/config/src/env';

describe('platform pricing engine', () => {
  it('quotes fixed platform fees without charging project budgets', () => {
    const quote = quotePlatformPrice({
      purpose: 'BUYER_SERVICE_FEE',
      method: 'FIXED_AMOUNT',
      currency: 'USD',
      fixedAmount: '49.00'
    });
    expect('error' in quote).toBe(false);
    if ('error' in quote) {
      return;
    }
    expect(quote.amount).toBe('49.00');
    expect(quote.amountMinor).toBe(4900);
    expect(quote.breakdown.notes.some((note) => note.includes('not the Buyer↔Provider'))).toBe(true);
  });

  it('uses percentage of reference as fee base only', () => {
    const quote = quotePlatformPrice({
      purpose: 'BUYER_SERVICE_FEE',
      method: 'PERCENTAGE_OF_REFERENCE',
      currency: 'USD',
      percentageRate: '2.50',
      referenceAmount: '10000.00',
      minimumFee: '25.00',
      maximumFee: '500.00'
    });
    expect('error' in quote).toBe(false);
    if ('error' in quote) {
      return;
    }
    expect(quote.amount).toBe('250.00');
    expect(quote.referenceAmount).toBe('10000.00');
    expect(quote.amount).not.toBe(quote.referenceAmount);
  });

  it('applies minimum and maximum fee clamps', () => {
    const low = quotePlatformPrice({
      purpose: 'PROVIDER_OPPORTUNITY_ACCESS',
      method: 'PERCENTAGE_OF_REFERENCE',
      currency: 'USD',
      percentageRate: '1.00',
      referenceAmount: '100.00',
      minimumFee: '29.00'
    });
    expect('error' in low).toBe(false);
    if (!('error' in low)) {
      expect(low.amount).toBe('29.00');
      expect(low.breakdown.minimumApplied).toBe(true);
    }

    const high = quotePlatformPrice({
      purpose: 'PROVIDER_OPPORTUNITY_ACCESS',
      method: 'PERCENTAGE_OF_REFERENCE',
      currency: 'USD',
      percentageRate: '50.00',
      referenceAmount: '1000.00',
      maximumFee: '100.00'
    });
    expect('error' in high).toBe(false);
    if (!('error' in high)) {
      expect(high.amount).toBe('100.00');
      expect(high.breakdown.maximumApplied).toBe(true);
    }
  });

  it('rejects charging zero or invalid currency', () => {
    expect(
      quotePlatformPrice({
        purpose: 'BUYER_SERVICE_FEE',
        method: 'FIXED_AMOUNT',
        currency: 'US',
        fixedAmount: '10.00'
      })
    ).toEqual({ error: 'Currency must be a 3-letter ISO code.' });
  });
});

describe('stripe readiness gates', () => {
  it('enables test mode only for sk_test keys', () => {
    expect(
      stripeTestModeConfigured({
        STRIPE_SECRET_KEY: 'sk_test_example'
      })
    ).toBe(true);
    expect(
      stripeTestModeConfigured({
        STRIPE_SECRET_KEY: 'sk_live_example'
      })
    ).toBe(false);
    expect(
      resolveStripeOperationalMode({
        STRIPE_SECRET_KEY: 'sk_test_example'
      })
    ).toBe('test');
  });

  it('never allows live charges without explicit LIVE_READY + sk_live + webhook secret', () => {
    expect(
      stripeLiveChargesAllowed({
        STRIPE_SECRET_KEY: 'sk_live_example',
        BLINKERA_STRIPE_LIVE_READINESS: 'LIVE_NOT_CONFIGURED',
        STRIPE_WEBHOOK_SECRET: 'whsec_x'
      })
    ).toBe(false);
    expect(
      stripeLiveChargesAllowed({
        STRIPE_SECRET_KEY: 'sk_live_example',
        BLINKERA_STRIPE_LIVE_READINESS: 'LIVE_READY',
        STRIPE_WEBHOOK_SECRET: 'whsec_x'
      })
    ).toBe(true);
  });
});

describe('billing workspace paths', () => {
  it('allows billing routes', () => {
    expect(safeWorkspacePath('/billing')).toBe('/billing');
    expect(safeWorkspacePath('/billing/success')).toBe('/billing/success');
    expect(safeWorkspacePath('/billing/cancel')).toBe('/billing/cancel');
  });

  it('allows project service-fee pay path', () => {
    expect(
      safeWorkspacePath('/projects/34b04b54-d3f1-466b-baa5-c39111eccf1f/pay')
    ).toBe('/projects/34b04b54-d3f1-466b-baa5-c39111eccf1f/pay');
  });
});
