import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProposalsService } from './proposals.service.js';

const listProviderProposals = vi.hoisted(() => vi.fn());
const listProposalsForOps = vi.hoisted(() => vi.fn());
const submitProposal = vi.hoisted(() => vi.fn());
const upsertProposalDraft = vi.hoisted(() => vi.fn());

vi.mock('@blinkera/database/proposals', () => ({
  listProviderProposals,
  listProposalsForOps,
  submitProposal,
  upsertProposalDraft
}));

describe('ProposalsService', () => {
  const database = {
    getDb: vi.fn(() => ({ mocked: true }))
  };
  let service: ProposalsService;

  beforeEach(() => {
    listProviderProposals.mockReset();
    listProposalsForOps.mockReset();
    submitProposal.mockReset();
    upsertProposalDraft.mockReset();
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
});
