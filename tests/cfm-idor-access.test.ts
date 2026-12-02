import { describe, expect, it } from 'vitest';
import {
  buildChatUnlockChecklist,
  canDownloadMessageAttachment,
  canExternalParticipantSeeMessage,
  evaluateChatUnlock
} from '../packages/domain/src/conversations';
import { platformRoleAllows, roleAllows } from '../packages/domain/src/authorization';

describe('CFM access boundaries', () => {
  it('hides internal notes from external participants', () => {
    expect(canExternalParticipantSeeMessage('internal', true)).toBe(false);
    expect(canExternalParticipantSeeMessage('customer_visible', true)).toBe(true);
    expect(canExternalParticipantSeeMessage('internal', false)).toBe(true);
  });

  it('denies attachment download without conversation access or for internal visibility to externals', () => {
    expect(
      canDownloadMessageAttachment({
        conversationAccessOk: false,
        messageVisibility: 'customer_visible',
        viewerIsExternal: true
      })
    ).toBe(false);
    expect(
      canDownloadMessageAttachment({
        conversationAccessOk: true,
        messageVisibility: 'internal',
        viewerIsExternal: true
      })
    ).toBe(false);
    expect(
      canDownloadMessageAttachment({
        conversationAccessOk: true,
        messageVisibility: 'internal',
        viewerIsExternal: false
      })
    ).toBe(true);
    expect(
      canDownloadMessageAttachment({
        conversationAccessOk: true,
        messageVisibility: 'customer_visible',
        viewerIsExternal: true
      })
    ).toBe(true);
  });

  it('denies locked chat posting before selection even with ops-looking client flags', () => {
    const decision = evaluateChatUnlock({
      providerSelected: false,
      proposalAccepted: false,
      agreementRecorded: false,
      initialPaymentConfirmed: false,
      opsApprovedUnlock: false,
      transactionActive: false,
      transactionTerminal: false,
      shortlistClarificationEnabled: true
    });
    expect(decision.canPost).toBe(false);
    expect(decision.stage).toBe('before_selection');
  });

  it('requires policy conditions for full unlock', () => {
    const blocked = evaluateChatUnlock({
      providerSelected: true,
      proposalAccepted: true,
      agreementRecorded: false,
      initialPaymentConfirmed: false,
      opsApprovedUnlock: true,
      transactionActive: false,
      transactionTerminal: false,
      shortlistClarificationEnabled: false,
      policy: {
        requireAgreementRecorded: true,
        requireOpsApproval: true,
        requireInitialPayment: false
      }
    });
    expect(blocked.canPost).toBe(false);

    const allowed = evaluateChatUnlock({
      providerSelected: true,
      proposalAccepted: true,
      agreementRecorded: true,
      initialPaymentConfirmed: false,
      opsApprovedUnlock: true,
      transactionActive: false,
      transactionTerminal: false,
      shortlistClarificationEnabled: false,
      policy: {
        requireAgreementRecorded: true,
        requireOpsApproval: true
      }
    });
    expect(allowed.canPost).toBe(true);
  });

  it('exposes unlock checklist requirements for operators', () => {
    const checklist = buildChatUnlockChecklist({
      providerSelected: true,
      proposalAccepted: false,
      agreementRecorded: false,
      initialPaymentConfirmed: false,
      opsApprovedUnlock: false,
      transactionActive: false,
      transactionTerminal: false,
      shortlistClarificationEnabled: true,
      policy: {
        requireAgreementRecorded: true,
        requireOpsApproval: true,
        requireInitialPayment: false
      }
    });
    expect(checklist.find((item) => item.key === 'providerSelected')?.met).toBe(true);
    expect(checklist.find((item) => item.key === 'agreementRecorded')?.required).toBe(true);
    expect(checklist.find((item) => item.key === 'agreementRecorded')?.met).toBe(false);
    expect(checklist.find((item) => item.key === 'opsApproval')?.met).toBe(false);
  });

  it('keeps finance and support from marketplace write grants', () => {
    expect(platformRoleAllows('support', 'proposal:shortlist')).toBe(false);
    expect(platformRoleAllows('finance', 'provider:verify')).toBe(false);
    expect(platformRoleAllows('support', 'support:ticket:act')).toBe(true);
    expect(platformRoleAllows('finance', 'payout:approve')).toBe(true);
    expect(roleAllows('member', 'support:ticket:create')).toBe(true);
    expect(roleAllows('member', 'finance:self:read')).toBe(true);
  });
});
