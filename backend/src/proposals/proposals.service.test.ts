import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProposalsService } from './proposals.service.js';

const listProviderProposals = vi.hoisted(() => vi.fn());
const listCustomerRecommendations = vi.hoisted(() => vi.fn());
const listProposalsForOps = vi.hoisted(() => vi.fn());
const getProposalForOps = vi.hoisted(() => vi.fn());
const getNegotiationForProposalOps = vi.hoisted(() => vi.fn());
const getProviderNegotiationThread = vi.hoisted(() => vi.fn());
const openNegotiationThreadForOps = vi.hoisted(() => vi.fn());
const postPlatformNegotiationMessage = vi.hoisted(() => vi.fn());
const postProviderNegotiationMessage = vi.hoisted(() => vi.fn());
const closeNegotiationThreadForOps = vi.hoisted(() => vi.fn());
const createAgreementDraftForOps = vi.hoisted(() => vi.fn());
const recordAgreementForOps = vi.hoisted(() => vi.fn());
const submitProposal = vi.hoisted(() => vi.fn());
const upsertProposalDraft = vi.hoisted(() => vi.fn());
const withdrawProposal = vi.hoisted(() => vi.fn());
const evaluateProposalForOps = vi.hoisted(() => vi.fn());
const shortlistProposalForOps = vi.hoisted(() => vi.fn());

vi.mock('@blinkera/database/proposals', () => ({
  listProviderProposals,
  listCustomerRecommendations,
  listProposalsForOps,
  getProposalForOps,
  submitProposal,
  upsertProposalDraft,
  withdrawProposal,
  evaluateProposalForOps,
  shortlistProposalForOps
}));

vi.mock('@blinkera/database/negotiations', () => ({
  getNegotiationForProposalOps,
  getProviderNegotiationThread,
  openNegotiationThreadForOps,
  postPlatformNegotiationMessage,
  postProviderNegotiationMessage,
  closeNegotiationThreadForOps,
  createAgreementDraftForOps,
  recordAgreementForOps
}));

describe('ProposalsService', () => {
  const database = {
    getDb: vi.fn(() => ({ mocked: true }))
  };
  let service: ProposalsService;

  beforeEach(() => {
    listProviderProposals.mockReset();
    listCustomerRecommendations.mockReset();
    listProposalsForOps.mockReset();
    getProposalForOps.mockReset();
    getNegotiationForProposalOps.mockReset();
    getProviderNegotiationThread.mockReset();
    openNegotiationThreadForOps.mockReset();
    postPlatformNegotiationMessage.mockReset();
    postProviderNegotiationMessage.mockReset();
    closeNegotiationThreadForOps.mockReset();
    createAgreementDraftForOps.mockReset();
    recordAgreementForOps.mockReset();
    submitProposal.mockReset();
    upsertProposalDraft.mockReset();
    withdrawProposal.mockReset();
    evaluateProposalForOps.mockReset();
    shortlistProposalForOps.mockReset();
    service = new ProposalsService(database as never);
  });

  it('rejects when no active organization is selected', async () => {
    await expect(service.listForActiveProvider({
      userId: 'user-1',
      organizationId: null
    })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('maps provider proposal rows', async () => {
    const updatedAt = new Date('2026-03-01T00:00:00.000Z');
    listProviderProposals.mockResolvedValue({
      status: 'ok',
      rows: [{
        id: 'prop-1',
        status: 'draft',
        currentVersion: 1,
        opportunityId: 'opp-1',
        opportunityTitle: 'Software build',
        updatedAt
      }]
    });

    await expect(service.listForActiveProvider({
      userId: 'user-1',
      organizationId: 'org-provider',
      limit: 10
    })).resolves.toEqual({
      status: 'ok',
      source: 'nest',
      organizationId: 'org-provider',
      rows: [{
        id: 'prop-1',
        status: 'draft',
        currentVersion: 1,
        opportunityId: 'opp-1',
        opportunityTitle: 'Software build',
        updatedAt: updatedAt.toISOString()
      }]
    });
  });

  it('forwards forbidden membership', async () => {
    listProviderProposals.mockResolvedValue({ status: 'forbidden' });
    await expect(service.listForActiveProvider({
      userId: 'user-1',
      organizationId: 'org-provider'
    })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lists ops proposals with pagination metadata', async () => {
    listProposalsForOps.mockResolvedValue({
      status: 'ok',
      total: 1,
      limit: 25,
      offset: 0,
      rows: [{
        id: 'prop-ops-1',
        status: 'submitted',
        currentVersion: 2,
        opportunityId: 'opp-1',
        opportunityTitle: 'Ops need',
        categorySlug: 'software-development',
        projectId: 'proj-1',
        projectName: 'Buyer project',
        providerName: 'Provider Co'
      }]
    });

    await expect(service.listForOps({
      userId: 'ops-1',
      limit: 25,
      offset: 0,
      status: 'submitted'
    })).resolves.toMatchObject({
      status: 'ok',
      source: 'nest',
      total: 1,
      rows: [{ id: 'prop-ops-1', status: 'submitted', providerName: 'Provider Co' }]
    });
  });

  it('saves a provider proposal draft', async () => {
    upsertProposalDraft.mockResolvedValue({
      status: 'saved',
      proposalId: 'prop-draft-1',
      versionNumber: 1
    });
    await expect(service.upsertDraftForActiveProvider({
      userId: 'user-1',
      organizationId: 'org-provider',
      opportunityId: 'opp-1',
      title: 'Supply quote',
      summary: 'We can deliver packaging equipment within 60 days.',
      priceAmount: '250000.00',
      currency: 'EGP',
      deliveryTimeline: '60 days',
      commercialTerms: 'Net 30'
    })).resolves.toEqual({
      status: 'saved',
      source: 'nest',
      organizationId: 'org-provider',
      proposalId: 'prop-draft-1',
      versionNumber: 1
    });
  });

  it('rejects draft save with a short summary', async () => {
    await expect(service.upsertDraftForActiveProvider({
      userId: 'user-1',
      organizationId: 'org-provider',
      opportunityId: 'opp-1',
      title: 'Supply quote',
      summary: 'too short',
      priceAmount: '250000.00',
      currency: 'EGP',
      deliveryTimeline: '60 days',
      commercialTerms: 'Net 30'
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(upsertProposalDraft).not.toHaveBeenCalled();
  });

  it('rejects submit without active organization', async () => {
    await expect(service.submitForActiveProvider({
      userId: 'user-1',
      organizationId: null,
      proposalId: 'prop-1'
    })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('submits a provider proposal draft', async () => {
    submitProposal.mockResolvedValue({ status: 'submitted' });
    await expect(service.submitForActiveProvider({
      userId: 'user-1',
      organizationId: 'org-provider',
      proposalId: 'prop-1'
    })).resolves.toEqual({
      status: 'submitted',
      source: 'nest',
      organizationId: 'org-provider',
      proposalId: 'prop-1'
    });
  });

  it('maps invalid transition to BadRequestException', async () => {
    submitProposal.mockResolvedValue({ status: 'invalid_transition' });
    await expect(service.submitForActiveProvider({
      userId: 'user-1',
      organizationId: 'org-provider',
      proposalId: 'prop-1'
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('withdraws a provider proposal', async () => {
    withdrawProposal.mockResolvedValue({ status: 'withdrawn' });
    await expect(service.withdrawForActiveProvider({
      userId: 'user-1',
      organizationId: 'org-provider',
      proposalId: 'prop-1'
    })).resolves.toEqual({
      status: 'withdrawn',
      source: 'nest',
      organizationId: 'org-provider',
      proposalId: 'prop-1'
    });
  });

  it('lists customer recommendations for the active organization', async () => {
    const shortlistedAt = new Date('2026-03-01T00:00:00.000Z');
    listCustomerRecommendations.mockResolvedValue({
      status: 'ok',
      rows: [{
        proposalId: 'prop-1',
        projectId: 'proj-1',
        projectName: 'Line upgrade',
        opportunityId: 'opp-1',
        opportunityTitle: 'Software',
        categorySlug: 'software-development',
        requirementId: 'req-1',
        requirementTitle: 'Build MVP',
        providerName: 'Softa',
        priceAmount: '12000.00',
        currency: 'EGP',
        deliveryTimeline: '30 days',
        commercialTerms: 'Net 30',
        summary: 'Scoped build',
        shortlistReason: 'Best fit',
        shortlistedAt,
        evaluationAdapter: 'deterministic_dev',
        evaluationScore: 88,
        evaluationSummary: 'Strong',
        evaluationRisksJson: '[]'
      }]
    });

    await expect(service.listRecommendationsForActiveCustomer({
      userId: 'buyer-1',
      organizationId: 'org-customer',
      limit: 40
    })).resolves.toEqual({
      status: 'ok',
      source: 'nest',
      organizationId: 'org-customer',
      rows: [{
        proposalId: 'prop-1',
        projectId: 'proj-1',
        projectName: 'Line upgrade',
        opportunityId: 'opp-1',
        opportunityTitle: 'Software',
        categorySlug: 'software-development',
        requirementId: 'req-1',
        requirementTitle: 'Build MVP',
        providerName: 'Softa',
        priceAmount: '12000.00',
        currency: 'EGP',
        deliveryTimeline: '30 days',
        commercialTerms: 'Net 30',
        summary: 'Scoped build',
        shortlistReason: 'Best fit',
        shortlistedAt: shortlistedAt.toISOString(),
        evaluationAdapter: 'deterministic_dev',
        evaluationScore: 88,
        evaluationSummary: 'Strong',
        evaluationRisksJson: '[]'
      }]
    });
  });

  it('rejects customer recommendations without an active organization', async () => {
    await expect(service.listRecommendationsForActiveCustomer({
      userId: 'buyer-1',
      organizationId: null
    })).rejects.toBeInstanceOf(ForbiddenException);
    expect(listCustomerRecommendations).not.toHaveBeenCalled();
  });

  it('opens an ops negotiation thread', async () => {
    openNegotiationThreadForOps.mockResolvedValue({
      status: 'opened',
      threadId: 'thread-1'
    });

    await expect(service.openNegotiationForOps({
      userId: 'ops-1',
      proposalId: 'prop-1',
      openingMessage: 'Opening note for commercial discussion.'
    })).resolves.toEqual({
      status: 'opened',
      source: 'nest',
      proposalId: 'prop-1',
      threadId: 'thread-1'
    });
  });

  it('posts an ops negotiation message when thread matches proposal', async () => {
    getNegotiationForProposalOps.mockResolvedValue({
      status: 'ok',
      thread: { id: 'thread-1', status: 'open' },
      messages: [],
      agreements: []
    });
    postPlatformNegotiationMessage.mockResolvedValue({
      status: 'posted',
      messageId: 'msg-1'
    });

    await expect(service.postNegotiationMessageForOps({
      userId: 'ops-1',
      proposalId: 'prop-1',
      threadId: 'thread-1',
      body: 'Platform follow-up on commercial terms.'
    })).resolves.toEqual({
      status: 'posted',
      source: 'nest',
      proposalId: 'prop-1',
      threadId: 'thread-1',
      messageId: 'msg-1'
    });
  });

  it('rejects ops negotiation post when threadId does not belong to proposal', async () => {
    getNegotiationForProposalOps.mockResolvedValue({
      status: 'ok',
      thread: { id: 'thread-other', status: 'open' },
      messages: [],
      agreements: []
    });

    await expect(service.postNegotiationMessageForOps({
      userId: 'ops-1',
      proposalId: 'prop-1',
      threadId: 'thread-1',
      body: 'Should not post.'
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(postPlatformNegotiationMessage).not.toHaveBeenCalled();
  });

  it('closes an ops negotiation thread', async () => {
    closeNegotiationThreadForOps.mockResolvedValue({
      status: 'closed',
      threadId: 'thread-1'
    });

    await expect(service.closeNegotiationForOps({
      userId: 'ops-1',
      proposalId: 'prop-1',
      threadId: 'thread-1'
    })).resolves.toEqual({
      status: 'closed',
      source: 'nest',
      proposalId: 'prop-1',
      threadId: 'thread-1'
    });
  });

  it('creates an ops agreement draft', async () => {
    createAgreementDraftForOps.mockResolvedValue({
      status: 'created',
      agreementId: 'agr-1',
      versionNumber: 1
    });

    await expect(service.createAgreementDraftForOps({
      userId: 'ops-1',
      proposalId: 'prop-1',
      title: 'Draft agreement',
      scopeSummary: 'Scope for local ops review only.',
      commercialTerms: 'Net 30 days for demo purposes.'
    })).resolves.toEqual({
      status: 'created',
      source: 'nest',
      proposalId: 'prop-1',
      agreementId: 'agr-1',
      versionNumber: 1
    });
  });

  it('sends an ops agreement for approval by both parties', async () => {
    recordAgreementForOps.mockResolvedValue({ status: 'pending_review' });

    await expect(service.recordAgreementForOps({
      userId: 'ops-1',
      agreementId: 'agr-1'
    })).resolves.toEqual({
      status: 'pending_review',
      source: 'nest',
      agreementId: 'agr-1'
    });
  });

  it('returns ops negotiation detail for a proposal', async () => {
    const createdAt = new Date('2026-03-01T00:00:00.000Z');
    getNegotiationForProposalOps.mockResolvedValue({
      status: 'ok',
      thread: {
        id: 'thread-1',
        status: 'open',
        createdAt,
        updatedAt: createdAt
      },
      messages: [{
        id: 'msg-1',
        authorKind: 'staff',
        body: 'Opening note',
        createdAt
      }],
      agreements: []
    });

    await expect(service.getNegotiationForOps({
      userId: 'ops-1',
      proposalId: 'prop-1'
    })).resolves.toMatchObject({
      status: 'ok',
      source: 'nest',
      proposalId: 'prop-1',
      thread: { id: 'thread-1', status: 'open' },
      messages: [{ id: 'msg-1', authorKind: 'staff' }],
      agreements: []
    });
  });

  it('returns ops proposal detail', async () => {
    const createdAt = new Date('2026-03-01T00:00:00.000Z');
    getProposalForOps.mockResolvedValue({
      status: 'ok',
      proposal: {
        id: 'prop-1',
        status: 'submitted',
        currentVersion: 1,
        createdAt,
        updatedAt: createdAt
      },
      opportunityId: 'opp-1',
      opportunityTitle: 'Need CNC',
      opportunityCategorySlug: 'manufacturing',
      providerOrganizationId: 'org-provider',
      providerName: 'Factory Co',
      versions: [{
        versionNumber: 1,
        title: 'Offer',
        summary: 'Summary text here.',
        priceAmount: '1000.00',
        currency: 'EGP',
        deliveryTimeline: '30d',
        commercialTerms: 'Net 30'
      }],
      evaluations: [{
        id: 'eval-1',
        totalScore: 80,
        adapter: 'deterministic_dev',
        summary: 'Solid offer',
        criteriaJson: '[]',
        risksJson: '[]',
        createdAt
      }],
      shortlist: null
    });

    await expect(service.getForOps({
      userId: 'ops-1',
      proposalId: 'prop-1'
    })).resolves.toMatchObject({
      status: 'ok',
      source: 'nest',
      proposal: {
        id: 'prop-1',
        status: 'submitted',
        providerName: 'Factory Co'
      },
      currentVersion: {
        title: 'Offer',
        currency: 'EGP'
      },
      latestEvaluation: {
        id: 'eval-1',
        totalScore: 80,
        criteriaJson: '[]',
        risksJson: '[]'
      },
      shortlist: null
    });
  });

  it('evaluates a proposal for ops with deterministic adapter', async () => {
    evaluateProposalForOps.mockResolvedValue({
      status: 'evaluated',
      evaluationId: 'eval-1',
      totalScore: 72,
      adapter: 'deterministic_dev'
    });
    await expect(service.evaluateForOps({
      userId: 'ops-1',
      proposalId: 'prop-1'
    })).resolves.toEqual({
      status: 'evaluated',
      source: 'nest',
      proposalId: 'prop-1',
      evaluationId: 'eval-1',
      totalScore: 72,
      adapter: 'deterministic_dev'
    });
  });

  it('shortlists a proposal for ops with an explicit reason', async () => {
    shortlistProposalForOps.mockResolvedValue({ status: 'shortlisted' });
    await expect(service.shortlistForOps({
      userId: 'ops-1',
      proposalId: 'prop-1',
      reason: 'Strong delivery plan and category fit'
    })).resolves.toEqual({
      status: 'shortlisted',
      source: 'nest',
      proposalId: 'prop-1'
    });
  });

  it('rejects shortlist reasons that are too short', async () => {
    await expect(service.shortlistForOps({
      userId: 'ops-1',
      proposalId: 'prop-1',
      reason: 'short'
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(shortlistProposalForOps).not.toHaveBeenCalled();
  });

  it('posts a provider negotiation message bound to the proposal thread', async () => {
    getProviderNegotiationThread.mockResolvedValue({
      status: 'ok',
      thread: { id: 'thread-1', status: 'open' },
      messages: [],
      opportunityTitle: 'Software'
    });
    postProviderNegotiationMessage.mockResolvedValue({
      status: 'posted',
      messageId: 'msg-9'
    });

    await expect(service.postProviderNegotiationMessageForActiveProvider({
      userId: 'provider-1',
      organizationId: 'org-provider',
      proposalId: 'prop-1',
      threadId: 'thread-1',
      body: 'We can deliver in 30 days.'
    })).resolves.toEqual({
      status: 'posted',
      source: 'nest',
      proposalId: 'prop-1',
      threadId: 'thread-1',
      messageId: 'msg-9'
    });
  });

  it('rejects provider negotiation posts without an active organization', async () => {
    await expect(service.postProviderNegotiationMessageForActiveProvider({
      userId: 'provider-1',
      organizationId: null,
      proposalId: 'prop-1',
      threadId: 'thread-1',
      body: 'Hello'
    })).rejects.toBeInstanceOf(ForbiddenException);
    expect(postProviderNegotiationMessage).not.toHaveBeenCalled();
  });
});
