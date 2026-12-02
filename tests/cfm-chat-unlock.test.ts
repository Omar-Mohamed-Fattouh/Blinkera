import { describe, expect, it } from 'vitest';
import { evaluateChatUnlock } from '../packages/domain/src/conversations';

describe('buyer–provider chat unlock policy', () => {
  it('locks before selection', () => {
    const decision = evaluateChatUnlock({
      providerSelected: false,
      proposalAccepted: false,
      agreementRecorded: false,
      initialPaymentConfirmed: false,
      opsApprovedUnlock: false,
      transactionActive: false,
      transactionTerminal: false,
      shortlistClarificationEnabled: false
    });
    expect(decision.allowed).toBe(false);
    expect(decision.canPost).toBe(false);
    expect(decision.stage).toBe('before_selection');
  });

  it('allows limited shortlist clarification when enabled', () => {
    const decision = evaluateChatUnlock({
      providerSelected: true,
      proposalAccepted: true,
      agreementRecorded: false,
      initialPaymentConfirmed: false,
      opsApprovedUnlock: false,
      transactionActive: false,
      transactionTerminal: false,
      shortlistClarificationEnabled: true
    });
    expect(decision.stage).toBe('shortlisted');
    expect(decision.canPost).toBe(true);
  });

  it('opens after ops approval with agreement', () => {
    const decision = evaluateChatUnlock({
      providerSelected: true,
      proposalAccepted: true,
      agreementRecorded: true,
      initialPaymentConfirmed: false,
      opsApprovedUnlock: true,
      transactionActive: false,
      transactionTerminal: false,
      shortlistClarificationEnabled: false
    });
    expect(decision.canPost).toBe(true);
    expect(decision.stage).toBe('commercial_agreement');
  });

  it('becomes read-only when terminal', () => {
    const decision = evaluateChatUnlock({
      providerSelected: true,
      proposalAccepted: true,
      agreementRecorded: true,
      initialPaymentConfirmed: true,
      opsApprovedUnlock: true,
      transactionActive: false,
      transactionTerminal: true,
      shortlistClarificationEnabled: false
    });
    expect(decision.allowed).toBe(true);
    expect(decision.canPost).toBe(false);
    expect(decision.stage).toBe('completed_or_cancelled');
  });
});
