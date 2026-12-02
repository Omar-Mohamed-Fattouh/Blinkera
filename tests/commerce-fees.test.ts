import { describe, expect, it } from 'vitest';
import {
  calculateCustomerServiceFee,
  calculateProviderCommission,
  previewPlatformTake
} from '../packages/domain/src/commerce';

describe('platform revenue fees', () => {
  it('calculates provider commission and buyer service fee separately', () => {
    const provider = calculateProviderCommission('100000.00', {
      kind: 'percentage',
      percentageRate: '5.00',
      currency: 'EGP'
    });
    const customer = calculateCustomerServiceFee('100000.00', {
      kind: 'percentage',
      percentageRate: '2.00',
      currency: 'EGP'
    });

    expect('status' in provider).toBe(false);
    expect('status' in customer).toBe(false);
    if ('status' in provider || 'status' in customer) {
      return;
    }
    expect(provider.commissionAmount).toBe('5000.00');
    expect(provider.providerNetAmount).toBe('95000.00');
    expect(customer.feeAmount).toBe('2000.00');
  });

  it('previews combined platform take without claiming payment', () => {
    const preview = previewPlatformTake({
      projectValue: '100000.00',
      providerPolicy: {
        kind: 'percentage',
        percentageRate: '5.00',
        currency: 'EGP'
      },
      customerPolicy: {
        kind: 'percentage',
        percentageRate: '1.50',
        currency: 'EGP'
      }
    });

    expect(preview.status).toBe('ok');
    expect(preview.providerCommission).toBe('5000.00');
    expect(preview.customerFee).toBe('1500.00');
    expect(preview.platformTotal).toBe('6500.00');
    expect(preview.notes.some((note) => /not a payment/i.test(note))).toBe(true);
  });
});
