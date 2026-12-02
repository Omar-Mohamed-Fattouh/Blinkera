import { describe, expect, it } from 'vitest';
import {
  canTransitionSupportTicket,
  measureSupportSla
} from '../packages/domain/src/support-tickets';
import { canTransitionPayment, isPaymentSettled } from '../packages/domain/src/payments';
import { canMarkPayoutPaid, canTransitionPayout } from '../packages/domain/src/payouts';
import {
  canTransitionCommerceTransaction,
  canTransitionMilestone
} from '../packages/domain/src/commerce-transactions';
import { canTransitionDispute } from '../packages/domain/src/disputes';
import {
  isPlatformFinanceRole,
  isPlatformSupportRole,
  platformRoleAllows
} from '../packages/domain/src/authorization';

describe('CFM lifecycle machines', () => {
  it('enforces support ticket transitions', () => {
    expect(canTransitionSupportTicket('NEW', 'ASSIGNED')).toBe(true);
    expect(canTransitionSupportTicket('CLOSED', 'IN_PROGRESS')).toBe(false);
    expect(canTransitionSupportTicket('RESOLVED', 'REOPENED')).toBe(true);
  });

  it('measures SLA only when timestamps exist', () => {
    const createdAt = new Date('2026-01-01T00:00:00Z');
    const open = measureSupportSla({
      priority: 'NORMAL',
      createdAt,
      firstResponseAt: null,
      resolvedAt: null
    });
    expect(open.firstResponseBreached).toBeNull();
    expect(open.resolutionBreached).toBeNull();

    const late = measureSupportSla({
      priority: 'NORMAL',
      createdAt,
      firstResponseAt: new Date('2026-01-03T00:00:00Z'),
      resolvedAt: new Date('2026-01-10T00:00:00Z')
    });
    expect(late.firstResponseBreached).toBe(true);
    expect(late.resolutionBreached).toBe(true);
  });

  it('keeps payment and payout honesty rules', () => {
    expect(canTransitionPayment('PENDING', 'SUCCEEDED')).toBe(true);
    expect(canTransitionPayment('CREATED', 'SUCCEEDED')).toBe(false);
    expect(isPaymentSettled('SUCCEEDED')).toBe(true);
    expect(canTransitionPayout('PENDING', 'APPROVED')).toBe(true);
    expect(canMarkPayoutPaid({ from: 'PROCESSING', evidenceReference: '' })).toBe(false);
    expect(canMarkPayoutPaid({ from: 'PROCESSING', evidenceReference: 'bank-ref-1' })).toBe(true);
  });

  it('enforces transaction and dispute transitions', () => {
    expect(canTransitionCommerceTransaction('DRAFT', 'PENDING_AGREEMENT')).toBe(true);
    expect(canTransitionCommerceTransaction('COMPLETED', 'ACTIVE')).toBe(false);
    expect(canTransitionMilestone('pending', 'submitted')).toBe(true);
    expect(canTransitionDispute('OPEN', 'UNDER_REVIEW')).toBe(true);
  });

  it('separates support and finance platform grants from CEO', () => {
    expect(isPlatformSupportRole('support')).toBe(true);
    expect(isPlatformFinanceRole('finance')).toBe(true);
    expect(platformRoleAllows('support', 'support:ticket:act')).toBe(true);
    expect(platformRoleAllows('support', 'commerce:manage')).toBe(false);
    expect(platformRoleAllows('finance', 'payout:approve')).toBe(true);
    expect(platformRoleAllows('finance', 'opportunity:publish')).toBe(false);
    expect(platformRoleAllows('member', 'payout:approve')).toBe(false);
  });
});
