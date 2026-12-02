import { describe, expect, it } from 'vitest';
import { platformRoleAllows } from '../packages/domain/src/authorization';
import {
  canEvaluateProposal,
  canShortlistProposal,
  canTransitionProposal,
  canWithdrawProposal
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

  it('keeps withdrawal available until shortlist and grants shortlist only to platform owners/admins', () => {
    expect(canWithdrawProposal('under_review')).toBe(true);
    expect(canWithdrawProposal('shortlisted')).toBe(false);
    expect(platformRoleAllows('member', 'proposal:evaluate')).toBe(false);
    expect(platformRoleAllows('member', 'proposal:shortlist')).toBe(false);
    expect(platformRoleAllows('member', 'commerce:read')).toBe(true);
    expect(platformRoleAllows('admin', 'proposal:shortlist')).toBe(true);
    expect(platformRoleAllows('admin', 'proposal:evaluate')).toBe(true);
  });
});
