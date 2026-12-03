import { describe, expect, it } from 'vitest';
import { platformRoleAllows } from '../packages/domain/src/authorization';
import {
  canEvaluateProposal,
  canExpireProposal,
  canShortlistProposal,
  canTransitionProposal,
  canWithdrawProposal,
  computeProposalExpiresAt,
  needsProposalRecovery
} from '../packages/domain/src/proposals';

describe('proposal lifecycle rules', () => {
  it('allows evaluation before shortlist and blocks auto-award shortcuts', () => {
    expect(canEvaluateProposal('submitted')).toBe(true);
    expect(canEvaluateProposal('under_review')).toBe(true);
    expect(canEvaluateProposal('draft')).toBe(false);
    expect(canEvaluateProposal('shortlisted')).toBe(false);

    expect(canShortlistProposal('under_review')).toBe(true);
    expect(canShortlistProposal('submitted')).toBe(false);
    expect(canTransitionProposal('under_review', 'accepted')).toBe(false);
    expect(canTransitionProposal('shortlisted', 'accepted')).toBe(true);
  });

  it('flags recovery when every proposal is terminal without a shortlist win (MDB-014)', () => {
    expect(needsProposalRecovery([])).toBe(false);
    expect(needsProposalRecovery(['submitted', 'rejected'])).toBe(false);
    expect(needsProposalRecovery(['rejected', 'withdrawn', 'expired'])).toBe(true);
    expect(needsProposalRecovery(['rejected', 'shortlisted'])).toBe(false);
    expect(needsProposalRecovery(['accepted'])).toBe(false);
  });

  it('allows withdrawal through shortlist and expiry for open submitted states', () => {
    expect(canWithdrawProposal('under_review')).toBe(true);
    expect(canWithdrawProposal('shortlisted')).toBe(true);
    expect(canWithdrawProposal('accepted')).toBe(false);
    expect(canTransitionProposal('shortlisted', 'withdrawn')).toBe(true);
    expect(canExpireProposal('submitted')).toBe(true);
    expect(canExpireProposal('under_review')).toBe(true);
    expect(canExpireProposal('shortlisted')).toBe(false);
    expect(canTransitionProposal('submitted', 'expired')).toBe(true);

    const expires = computeProposalExpiresAt(new Date('2026-01-01T00:00:00.000Z'), 30);
    expect(expires.toISOString()).toBe('2026-01-31T00:00:00.000Z');

    expect(platformRoleAllows('member', 'proposal:evaluate')).toBe(false);
    expect(platformRoleAllows('member', 'proposal:shortlist')).toBe(false);
    expect(platformRoleAllows('member', 'commerce:read')).toBe(true);
    expect(platformRoleAllows('admin', 'proposal:shortlist')).toBe(true);
    expect(platformRoleAllows('admin', 'proposal:evaluate')).toBe(true);
  });
});
