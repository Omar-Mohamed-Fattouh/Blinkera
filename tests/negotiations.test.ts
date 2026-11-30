import { describe, expect, it } from 'vitest';
import { platformRoleAllows, roleAllows } from '../packages/domain/src/authorization';
import {
  agreementIntermediaryDisclosure,
  canPostNegotiationMessage,
  canTransitionAgreement,
  canTransitionNegotiationThread
} from '../packages/domain/src/negotiations';

describe('negotiation and agreement rules', () => {
  it('keeps threads open for messaging and closes as a terminal transition', () => {
    expect(canPostNegotiationMessage('open')).toBe(true);
    expect(canPostNegotiationMessage('closed')).toBe(false);
    expect(canTransitionNegotiationThread('open', 'closed')).toBe(true);
    expect(canTransitionNegotiationThread('closed', 'open')).toBe(false);
  });

  it('records agreements without claiming e-sign and limits platform membership rights', () => {
    expect(canTransitionAgreement('draft', 'pending_review')).toBe(true);
    expect(canTransitionAgreement('pending_review', 'recorded')).toBe(true);
    expect(canTransitionAgreement('recorded', 'draft')).toBe(false);
    expect(agreementIntermediaryDisclosure()).toContain('not an electronic signature');
    expect(platformRoleAllows('admin', 'agreement:record')).toBe(true);
    expect(platformRoleAllows('member', 'agreement:record')).toBe(false);
    expect(roleAllows('member', 'negotiation:post')).toBe(true);
    expect(roleAllows('member', 'agreement:manage')).toBe(false);
  });
});
