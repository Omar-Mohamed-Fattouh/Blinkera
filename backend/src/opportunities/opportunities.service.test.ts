import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpportunitiesService } from './opportunities.service.js';

const listMatchedOpportunitiesForProvider = vi.hoisted(() => vi.fn());
const getMatchedOpportunityForProvider = vi.hoisted(() => vi.fn());
const listOpportunitiesForOps = vi.hoisted(() => vi.fn());
const listProjectsWithoutOpportunity = vi.hoisted(() => vi.fn());
const getOpportunityForOps = vi.hoisted(() => vi.fn());
const prepareOpportunityFromProject = vi.hoisted(() => vi.fn());
const publishOpportunity = vi.hoisted(() => vi.fn());
const listProposalsForOps = vi.hoisted(() => vi.fn());

vi.mock('@blinkera/database/opportunities', () => ({
  listMatchedOpportunitiesForProvider,
  getMatchedOpportunityForProvider,
  listOpportunitiesForOps,
  listProjectsWithoutOpportunity,
  getOpportunityForOps,
  prepareOpportunityFromProject,
  publishOpportunity
}));

vi.mock('@blinkera/database/proposals', () => ({
  listProposalsForOps
}));

vi.mock('@blinkera/domain/opportunities', async () => {
  const actual = await vi.importActual<typeof import('@blinkera/domain/opportunities')>(
    '@blinkera/domain/opportunities'
  );
  return actual;
});

describe('OpportunitiesService', () => {
  const database = {
    getDb: vi.fn(() => ({ mocked: true }))
  };
  let service: OpportunitiesService;

  beforeEach(() => {
    listMatchedOpportunitiesForProvider.mockReset();
    getMatchedOpportunityForProvider.mockReset();
    listOpportunitiesForOps.mockReset();
    listProjectsWithoutOpportunity.mockReset();
    getOpportunityForOps.mockReset();
    prepareOpportunityFromProject.mockReset();
    publishOpportunity.mockReset();
    listProposalsForOps.mockReset();
    service = new OpportunitiesService(database as never);
  });

  it('rejects when no active organization is selected', async () => {
    await expect(service.listMatchedForActiveProvider({
      userId: 'user-1',
      organizationId: null
    })).rejects.toBeInstanceOf(ForbiddenException);
    expect(listMatchedOpportunitiesForProvider).not.toHaveBeenCalled();
  });

  it('gets one matched opportunity for the active provider', async () => {
    const publishedAt = new Date('2026-02-01T00:00:00.000Z');
    getMatchedOpportunityForProvider.mockResolvedValue({
      status: 'ok',
      opportunity: {
        id: 'opp-1',
        title: 'Software build',
        publicBrief: 'Need a marketplace MVP',
        categorySlug: 'software-development',
        status: 'published',
        publishedAt,
        matchStatus: 'eligible',
        eligibilityReason: 'category match',
        customerOrganizationId: 'org-customer'
      }
    });

    await expect(service.getMatchedForActiveProvider({
      userId: 'user-1',
      organizationId: 'org-provider',
      opportunityId: 'opp-1'
    })).resolves.toEqual({
      status: 'ok',
      source: 'nest',
      organizationId: 'org-provider',
      opportunity: {
        id: 'opp-1',
        title: 'Software build',
        publicBrief: 'Need a marketplace MVP',
        categorySlug: 'software-development',
        status: 'published',
        publishedAt: publishedAt.toISOString(),
        matchStatus: 'eligible',
        eligibilityReason: 'category match',
        customerOrganizationId: 'org-customer'
      }
    });
  });

  it('maps missing matched opportunity to NotFoundException', async () => {
    getMatchedOpportunityForProvider.mockResolvedValue({ status: 'not_found' });
    await expect(service.getMatchedForActiveProvider({
      userId: 'user-1',
      organizationId: 'org-provider',
      opportunityId: 'missing'
    })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('maps matched opportunity rows for the active provider organization', async () => {
    const publishedAt = new Date('2026-02-01T00:00:00.000Z');
    listMatchedOpportunitiesForProvider.mockResolvedValue({
      status: 'ok',
      rows: [{
        id: 'opp-1',
        title: 'Software build',
        publicBrief: 'Need a marketplace MVP',
        categorySlug: 'software-development',
        status: 'published',
        publishedAt,
        matchStatus: 'eligible',
        eligibilityReason: 'category match'
      }]
    });

    await expect(service.listMatchedForActiveProvider({
      userId: 'user-1',
      organizationId: 'org-provider',
      limit: 20
    })).resolves.toEqual({
      status: 'ok',
      source: 'nest',
      organizationId: 'org-provider',
      rows: [{
        id: 'opp-1',
        title: 'Software build',
        publicBrief: 'Need a marketplace MVP',
        categorySlug: 'software-development',
        status: 'published',
        publishedAt: publishedAt.toISOString(),
        matchStatus: 'eligible',
        eligibilityReason: 'category match'
      }]
    });

    expect(listMatchedOpportunitiesForProvider).toHaveBeenCalledWith(
      { mocked: true },
      { userId: 'user-1', organizationId: 'org-provider', limit: 20 }
    );
  });

  it('forwards forbidden membership as ForbiddenException', async () => {
    listMatchedOpportunitiesForProvider.mockResolvedValue({ status: 'forbidden' });
    await expect(service.listMatchedForActiveProvider({
      userId: 'user-1',
      organizationId: 'org-provider'
    })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('aggregates ops overview queues', async () => {
    const askedAt = new Date('2026-03-01T12:00:00.000Z');
    listProjectsWithoutOpportunity.mockResolvedValue({
      status: 'ok',
      rows: [{
        id: 'proj-1',
        name: 'Line upgrade',
        organizationName: 'Buyer Co',
        objective: 'Automate packing',
        budget: '100000 EGP',
        deadline: '2026-06-01',
        discoverySessionId: null,
        analysisSummary: 'Ready',
        completenessScore: 80,
        suggestedCategorySlug: 'manufacturing',
        analysisAdapter: 'deterministic_dev',
        requirements: [{
          id: 'req-1',
          title: 'CNC cells',
          description: 'Need two cells',
          categorySlug: 'manufacturing',
          priority: 'high',
          origin: 'ai',
          confidence: 90,
          reason: 'Core need',
          status: 'approved',
          clarificationQuestion: null,
          clarificationAnswer: null,
          clarificationAskedAt: askedAt,
          clarificationAnsweredAt: null,
          opportunityId: null,
          dependsOn: [],
          clarificationMessages: []
        }]
      }]
    });
    listOpportunitiesForOps.mockResolvedValue({
      status: 'ok',
      total: 1,
      limit: 20,
      offset: 0,
      rows: [{
        id: 'opp-1',
        title: 'Draft opp',
        status: 'draft',
        categorySlug: 'manufacturing',
        projectId: 'proj-2',
        projectName: 'Other project',
        customerOrganizationName: 'Buyer Co',
        publishedAt: null,
        createdAt: askedAt
      }]
    });
    listProposalsForOps.mockResolvedValue({
      status: 'ok',
      total: 7,
      limit: 1,
      offset: 0,
      rows: []
    });

    await expect(service.getOverviewForOps({
      userId: 'ops-1',
      readyLimit: 50,
      opportunityLimit: 20
    })).resolves.toEqual({
      status: 'ok',
      source: 'nest',
      proposalInboxCount: 7,
      readyProjects: [{
        id: 'proj-1',
        name: 'Line upgrade',
        organizationName: 'Buyer Co',
        objective: 'Automate packing',
        budget: '100000 EGP',
        deadline: '2026-06-01',
        analysisSummary: 'Ready',
        completenessScore: 80,
        suggestedCategorySlug: 'manufacturing',
        analysisAdapter: 'deterministic_dev',
        discoverySessionId: null,
        requirements: [{
          id: 'req-1',
          dependsOn: [],
          title: 'CNC cells',
          description: 'Need two cells',
          categorySlug: 'manufacturing',
          priority: 'high',
          origin: 'ai',
          confidence: 90,
          reason: 'Core need',
          status: 'approved',
          clarificationQuestion: null,
          clarificationAnswer: null,
          clarificationAskedAt: askedAt.toISOString(),
          clarificationAnsweredAt: null,
          opportunityId: null,
          clarificationMessages: []
        }]
      }],
      recentOpportunities: [{
        id: 'opp-1',
        title: 'Draft opp',
        status: 'draft',
        categorySlug: 'manufacturing',
        customerOrganizationName: 'Buyer Co',
        projectName: 'Other project'
      }]
    });
  });

  it('rejects ops overview when any queue is forbidden', async () => {
    listProjectsWithoutOpportunity.mockResolvedValue({ status: 'forbidden' });
    listOpportunitiesForOps.mockResolvedValue({ status: 'ok', total: 0, limit: 20, offset: 0, rows: [] });
    listProposalsForOps.mockResolvedValue({ status: 'ok', total: 0, limit: 1, offset: 0, rows: [] });

    await expect(service.getOverviewForOps({ userId: 'ops-1' }))
      .rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lists ops opportunities with pagination metadata', async () => {
    const createdAt = new Date('2026-03-01T00:00:00.000Z');
    listOpportunitiesForOps.mockResolvedValue({
      status: 'ok',
      total: 1,
      limit: 25,
      offset: 0,
      rows: [{
        id: 'opp-ops-1',
        title: 'Ops need',
        status: 'draft',
        categorySlug: 'software-development',
        projectId: 'proj-1',
        projectName: 'Buyer project',
        customerOrganizationName: 'Buyer Co',
        publishedAt: null,
        createdAt
      }]
    });

    await expect(service.listForOps({
      userId: 'ops-1',
      limit: 25,
      offset: 0,
      status: 'draft'
    })).resolves.toMatchObject({
      status: 'ok',
      source: 'nest',
      total: 1,
      rows: [{
        id: 'opp-ops-1',
        status: 'draft',
        createdAt: createdAt.toISOString()
      }]
    });
  });

  it('returns ops opportunity detail with matches and analysis', async () => {
    const createdAt = new Date('2026-03-01T00:00:00.000Z');
    getOpportunityForOps.mockResolvedValue({
      status: 'ok',
      opportunity: {
        id: 'opp-1',
        title: 'Need CNC',
        publicBrief: 'Public brief text',
        status: 'published',
        categorySlug: 'manufacturing',
        projectId: 'proj-1',
        publishedAt: createdAt,
        createdAt,
        updatedAt: createdAt
      },
      projectName: 'Buyer project',
      projectStatus: 'approved',
      customerOrganizationId: 'org_buyer',
      customerOrganizationName: 'Buyer Co',
      matches: [{
        id: 'match-1',
        providerOrganizationId: 'org_provider',
        providerName: 'Factory Co',
        eligibilityReason: 'category match',
        status: 'matched',
        createdAt
      }],
      analysis: {
        summary: 'Ready enough',
        adapter: 'deterministic_dev',
        completenessScore: 72,
        suggestedCategorySlug: 'manufacturing',
        items: [{
          id: 'item-1',
          kind: 'gap',
          content: 'Clarify volume',
          decision: 'pending'
        }]
      }
    });

    await expect(service.getForOps({
      userId: 'ops-1',
      opportunityId: 'opp-1'
    })).resolves.toMatchObject({
      status: 'ok',
      source: 'nest',
      opportunity: {
        id: 'opp-1',
        status: 'published',
        publishedAt: createdAt.toISOString()
      },
      customerOrganizationName: 'Buyer Co',
      matches: [{ providerName: 'Factory Co' }],
      analysis: { adapter: 'deterministic_dev', completenessScore: 72 }
    });
  });

  it('rejects prepare when projectId is missing', async () => {
    await expect(service.prepareFromProject({
      userId: 'ops-1',
      projectId: '   '
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(prepareOpportunityFromProject).not.toHaveBeenCalled();
  });

  it('prepares an opportunity draft from an approved project', async () => {
    prepareOpportunityFromProject.mockResolvedValue({
      status: 'created',
      opportunity: {
        id: 'opp-new',
        title: 'Prepared opportunity',
        status: 'draft',
        projectId: 'proj-1',
        categorySlug: 'manufacturing'
      }
    });

    await expect(service.prepareFromProject({
      userId: 'ops-1',
      projectId: 'proj-1',
      title: 'Prepared opportunity'
    })).resolves.toEqual({
      status: 'created',
      source: 'nest',
      opportunity: {
        id: 'opp-new',
        title: 'Prepared opportunity',
        status: 'draft',
        projectId: 'proj-1',
        categorySlug: 'manufacturing'
      }
    });
  });

  it('publishes an opportunity draft and returns match count', async () => {
    const publishedAt = new Date('2026-12-02T12:00:00.000Z');
    publishOpportunity.mockResolvedValue({
      status: 'published',
      matchCount: 12,
      opportunity: {
        id: 'opp-new',
        title: 'Prepared opportunity',
        status: 'published',
        publishedAt
      }
    });

    await expect(service.publish({
      userId: 'ops-1',
      opportunityId: 'opp-new'
    })).resolves.toEqual({
      status: 'published',
      source: 'nest',
      matchCount: 12,
      opportunity: {
        id: 'opp-new',
        title: 'Prepared opportunity',
        status: 'published',
        publishedAt: publishedAt.toISOString()
      }
    });
  });

  it('rejects publish without opportunityId', async () => {
    await expect(service.publish({
      userId: 'ops-1',
      opportunityId: '  '
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(publishOpportunity).not.toHaveBeenCalled();
  });
});
