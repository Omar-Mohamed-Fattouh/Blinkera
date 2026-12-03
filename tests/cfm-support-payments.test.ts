import { describe, expect, it } from 'vitest';
import {
  canTransitionSupportTicket,
  measureSupportSla
} from '../packages/domain/src/support-tickets';
import { canTransitionPayment, isPaymentSettled } from '../packages/domain/src/payments';
import { canMarkPayoutPaid, canTransitionPayout } from '../packages/domain/src/payouts';
import {
  canRequestCommerceCancellation,
  canTransitionCommerceTransaction,
  canTransitionMilestone,
  cancelTargetsForTransactionStatus,
  shouldCancelMilestoneOnTransactionCancel
} from '../packages/domain/src/commerce-transactions';
import { canTransitionDispute } from '../packages/domain/src/disputes';
import {
  isPlatformFinanceRole,
  isPlatformSupportRole,
  platformRoleAllows,
  resolvePlatformStaffNavMode
} from '../packages/domain/src/authorization';
import { processSandboxWebhook } from '../database/src/payments';
import { platformStaffNavByMode } from '../frontend/src/components/workspace';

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

  it('rejects sandbox webhook confirmation when auto-confirm flag is off', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousFlag = process.env.BLINKERA_SANDBOX_AUTO_CONFIRM;
    process.env.NODE_ENV = 'development';
    process.env.BLINKERA_SANDBOX_AUTO_CONFIRM = 'false';
    try {
      const result = await processSandboxWebhook({} as never, {
        idempotencyKey: 'test-key',
        paymentIntentId: 'pi_test',
        eventType: 'payment.succeeded',
        signature: 'sandbox-dev-signature'
      });
      expect(result.status).toBe('invalid');
      if (result.status === 'invalid') {
        expect(result.reason).toMatch(/BLINKERA_SANDBOX_AUTO_CONFIRM/);
      }
    } finally {
      if (previousNodeEnv === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousNodeEnv;
      }
      if (previousFlag === undefined) {
        delete process.env.BLINKERA_SANDBOX_AUTO_CONFIRM;
      } else {
        process.env.BLINKERA_SANDBOX_AUTO_CONFIRM = previousFlag;
      }
    }
  });

  it('enforces transaction and dispute transitions', () => {
    expect(canTransitionCommerceTransaction('DRAFT', 'PENDING_AGREEMENT')).toBe(true);
    expect(canTransitionCommerceTransaction('COMPLETED', 'ACTIVE')).toBe(false);
    expect(canTransitionMilestone('pending', 'submitted')).toBe(true);
    expect(canTransitionDispute('OPEN', 'UNDER_REVIEW')).toBe(true);
  });

  it('cancels open milestones on mid-flight transaction cancel but not paid ones', () => {
    expect(shouldCancelMilestoneOnTransactionCancel('pending')).toBe(true);
    expect(shouldCancelMilestoneOnTransactionCancel('approved')).toBe(true);
    expect(shouldCancelMilestoneOnTransactionCancel('paid')).toBe(false);
    expect(shouldCancelMilestoneOnTransactionCancel('cancelled')).toBe(false);
    expect(canRequestCommerceCancellation('IN_PROGRESS')).toBe(true);
    expect(canRequestCommerceCancellation('COMPLETED')).toBe(false);
    expect(cancelTargetsForTransactionStatus('ACTIVE')).toBe('CANCEL_REQUESTED');
    expect(cancelTargetsForTransactionStatus('CANCEL_REQUESTED')).toBe('CANCELLED');
    expect(cancelTargetsForTransactionStatus('COMPLETED')).toBe(null);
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

  it('keeps finance staff navigation free of ops-only destinations', () => {
    expect(resolvePlatformStaffNavMode('finance')).toBe('finance');
    expect(resolvePlatformStaffNavMode('support')).toBe('support');
    expect(resolvePlatformStaffNavMode('owner')).toBe('ops');
    expect(resolvePlatformStaffNavMode('member')).toBe('ceo');
    const financeHrefs = platformStaffNavByMode.finance.map((item) => item.href);
    expect(financeHrefs).not.toContain('/admin');
    expect(financeHrefs).not.toContain('/admin/opportunities');
    expect(financeHrefs).not.toContain('/admin/commerce');
    expect(financeHrefs).toContain('/finance');
  });
});
