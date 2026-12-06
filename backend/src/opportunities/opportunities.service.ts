import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  isOpportunityStatus,
  type OpportunityStatus
} from '@blinkera/domain/opportunities';
import {
  getMatchedOpportunityForProvider,
  getOpportunityForOps,
  listMatchedOpportunitiesForProvider,
  listOpportunitiesForOps,
  listProjectsWithoutOpportunity,
  prepareOpportunityFromProject,
  publishOpportunity
} from '@blinkera/database/opportunities';
import { listProposalsForOps } from '@blinkera/database/proposals';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class OpportunitiesService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async listMatchedForActiveProvider(input: {
    userId: string;
    organizationId: string | null | undefined;
    limit?: number;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active provider organization first.');
    }

    const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
    const result = await listMatchedOpportunitiesForProvider(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      limit
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot list matched opportunities.');
    }

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      rows: result.rows.map((row) => ({
        id: row.id,
        title: row.title,
        publicBrief: row.publicBrief,
        categorySlug: row.categorySlug,
        status: row.status,
        publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
        matchStatus: row.matchStatus,
        eligibilityReason: row.eligibilityReason
      }))
    };
  }

  async getMatchedForActiveProvider(input: {
    userId: string;
    organizationId: string | null | undefined;
    opportunityId: string;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active provider organization first.');
    }

    const opportunityId = input.opportunityId.trim();
    if (!opportunityId) {
      throw new BadRequestException('opportunityId is required.');
    }

    const result = await getMatchedOpportunityForProvider(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      opportunityId
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot read that opportunity.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Matched opportunity not found.');
    }

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      opportunity: {
        id: result.opportunity.id,
        title: result.opportunity.title,
        publicBrief: result.opportunity.publicBrief,
        categorySlug: result.opportunity.categorySlug,
        status: result.opportunity.status,
        publishedAt: result.opportunity.publishedAt
          ? result.opportunity.publishedAt.toISOString()
          : null,
        matchStatus: result.opportunity.matchStatus,
        eligibilityReason: result.opportunity.eligibilityReason,
        customerOrganizationId: result.opportunity.customerOrganizationId
      }
    };
  }

  async getOverviewForOps(input: {
    userId: string;
    readyLimit?: number;
    opportunityLimit?: number;
  }) {
    const readyLimit = Math.min(Math.max(input.readyLimit ?? 50, 1), 100);
    const opportunityLimit = Math.min(Math.max(input.opportunityLimit ?? 20, 1), 100);
    const db = this.database.getDb();

    const [readyResult, opportunitiesResult, proposalsResult] = await Promise.all([
      listProjectsWithoutOpportunity(db, { userId: input.userId, limit: readyLimit }),
      listOpportunitiesForOps(db, {
        userId: input.userId,
        limit: opportunityLimit,
        offset: 0
      }),
      listProposalsForOps(db, {
        userId: input.userId,
        limit: 1,
        offset: 0
      })
    ]);

    if (
      readyResult.status === 'forbidden'
      || opportunitiesResult.status === 'forbidden'
      || proposalsResult.status === 'forbidden'
    ) {
      throw new ForbiddenException('Platform ops overview permissions are required.');
    }

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      proposalInboxCount: proposalsResult.total,
      readyProjects: readyResult.rows.map((row) => ({
        id: row.id,
        name: row.name,
        organizationName: row.organizationName,
        objective: row.objective,
        budget: row.budget,
        deadline: row.deadline,
        discoverySessionId: row.discoverySessionId ?? null,
        analysisSummary: row.analysisSummary,
        completenessScore: row.completenessScore,
        suggestedCategorySlug: row.suggestedCategorySlug,
        analysisAdapter: row.analysisAdapter,
        requirements: row.requirements.map((requirement) => ({
          id: requirement.id,
          title: requirement.title,
          description: requirement.description,
          categorySlug: requirement.categorySlug,
          priority: requirement.priority,
          origin: requirement.origin,
          confidence: requirement.confidence,
          reason: requirement.reason,
          status: requirement.status,
          clarificationQuestion: requirement.clarificationQuestion,
          clarificationAnswer: requirement.clarificationAnswer,
          clarificationAskedAt: requirement.clarificationAskedAt
            ? requirement.clarificationAskedAt.toISOString()
            : null,
          clarificationAnsweredAt: requirement.clarificationAnsweredAt
            ? requirement.clarificationAnsweredAt.toISOString()
            : null,
          opportunityId: requirement.opportunityId,
          dependsOn: (requirement.dependsOn ?? []).map((dep) => ({
            id: dep.id,
            title: dep.title,
            status: dep.status
          })),
          clarificationMessages: (requirement.clarificationMessages ?? []).map((message) => ({
            id: message.id,
            authorKind: message.authorKind,
            body: message.body,
            createdAt: message.createdAt.toISOString()
          }))
        }))
      })),
      recentOpportunities: opportunitiesResult.rows.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        categorySlug: row.categorySlug,
        customerOrganizationName: row.customerOrganizationName,
        projectName: row.projectName
      }))
    };
  }

  async listForOps(input: {
    userId: string;
    limit?: number;
    offset?: number;
    status?: string;
  }) {
    const status = input.status && isOpportunityStatus(input.status)
      ? (input.status as OpportunityStatus)
      : undefined;
    const result = await listOpportunitiesForOps(this.database.getDb(), {
      userId: input.userId,
      limit: input.limit ?? 25,
      offset: input.offset ?? 0,
      status
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform opportunity:read is required.');
    }

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      total: result.total,
      limit: result.limit,
      offset: result.offset ?? input.offset ?? 0,
      rows: result.rows.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        categorySlug: row.categorySlug,
        projectId: row.projectId,
        projectName: row.projectName,
        customerOrganizationName: row.customerOrganizationName,
        publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
        createdAt: row.createdAt.toISOString()
      }))
    };
  }

  async getForOps(input: { userId: string; opportunityId: string }) {
    const opportunityId = input.opportunityId.trim();
    if (!opportunityId) {
      throw new BadRequestException('opportunityId is required.');
    }

    const result = await getOpportunityForOps(this.database.getDb(), {
      userId: input.userId,
      opportunityId
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform opportunity:read is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Opportunity not found.');
    }

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      opportunity: {
        id: result.opportunity.id,
        title: result.opportunity.title,
        publicBrief: result.opportunity.publicBrief,
        status: result.opportunity.status,
        categorySlug: result.opportunity.categorySlug,
        projectId: result.opportunity.projectId,
        publishedAt: result.opportunity.publishedAt
          ? result.opportunity.publishedAt.toISOString()
          : null,
        createdAt: result.opportunity.createdAt.toISOString(),
        updatedAt: result.opportunity.updatedAt.toISOString()
      },
      projectName: result.projectName,
      projectStatus: result.projectStatus,
      customerOrganizationId: result.customerOrganizationId,
      customerOrganizationName: result.customerOrganizationName,
      matches: result.matches.map((match) => ({
        id: match.id,
        providerOrganizationId: match.providerOrganizationId,
        providerName: match.providerName,
        eligibilityReason: match.eligibilityReason,
        status: match.status,
        createdAt: match.createdAt.toISOString()
      })),
      analysis: result.analysis
        ? {
            summary: result.analysis.summary,
            adapter: result.analysis.adapter,
            completenessScore: result.analysis.completenessScore,
            suggestedCategorySlug: result.analysis.suggestedCategorySlug,
            items: result.analysis.items
          }
        : null
    };
  }

  async prepareFromProject(input: {
    userId: string;
    projectId: string;
    requirementId?: string;
    title?: string;
    publicBrief?: string;
    categorySlug?: string | null;
  }) {
    const projectId = input.projectId.trim();
    if (!projectId) {
      throw new BadRequestException('projectId is required.');
    }

    const result = await prepareOpportunityFromProject(this.database.getDb(), {
      userId: input.userId,
      projectId,
      requirementId: input.requirementId?.trim() || undefined,
      title: input.title?.trim() || undefined,
      publicBrief: input.publicBrief?.trim() || undefined,
      categorySlug: input.categorySlug ?? undefined
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform opportunity:prepare is required.');
    }
    if (result.status === 'invalid_project') {
      throw new BadRequestException('Project is missing, not approved, or cannot be prepared.');
    }
    if (result.status === 'conflict') {
      throw new BadRequestException('An opportunity already exists for this project or requirement.');
    }
    if (result.status !== 'created') {
      throw new BadRequestException('Opportunity could not be prepared.');
    }

    return {
      status: 'created' as const,
      source: 'nest' as const,
      opportunity: {
        id: result.opportunity.id,
        title: result.opportunity.title,
        status: result.opportunity.status,
        projectId: result.opportunity.projectId,
        categorySlug: result.opportunity.categorySlug
      }
    };
  }

  async publish(input: { userId: string; opportunityId: string }) {
    const opportunityId = input.opportunityId.trim();
    if (!opportunityId) {
      throw new BadRequestException('opportunityId is required.');
    }

    const result = await publishOpportunity(this.database.getDb(), {
      userId: input.userId,
      opportunityId
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform opportunity:publish is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Opportunity not found.');
    }
    if (result.status === 'missing_category') {
      throw new BadRequestException('Opportunity needs a category before publish.');
    }
    if (result.status === 'invalid_project' || result.status === 'invalid_transition') {
      throw new BadRequestException('Opportunity cannot be published from its current state.');
    }
    if (result.status !== 'published') {
      throw new BadRequestException('Opportunity could not be published.');
    }

    return {
      status: 'published' as const,
      source: 'nest' as const,
      matchCount: result.matchCount,
      opportunity: {
        id: result.opportunity.id,
        title: result.opportunity.title,
        status: result.opportunity.status,
        publishedAt: result.opportunity.publishedAt
          ? result.opportunity.publishedAt.toISOString()
          : null
      }
    };
  }
}
