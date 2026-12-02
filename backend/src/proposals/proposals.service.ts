import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { isProposalStatus, type ProposalStatus } from '@blinkera/domain/proposals';
import { listProviderProposals, listProposalsForOps, submitProposal } from '@blinkera/database/proposals';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class ProposalsService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async listForActiveProvider(input: {
    userId: string;
    organizationId: string | null | undefined;
    limit?: number;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active provider organization first.');
    }

    const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
    const result = await listProviderProposals(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      limit
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot list proposals.');
    }

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      rows: result.rows.map((row) => ({
        id: row.id,
        status: row.status,
        currentVersion: row.currentVersion,
        opportunityId: row.opportunityId,
        opportunityTitle: row.opportunityTitle,
        updatedAt: row.updatedAt.toISOString()
      }))
    };
  }

  async listForOps(input: {
    userId: string;
    limit?: number;
    offset?: number;
    status?: string;
  }) {
    const status = input.status && isProposalStatus(input.status)
      ? (input.status as ProposalStatus)
      : undefined;
    const result = await listProposalsForOps(this.database.getDb(), {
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
      offset: result.offset,
      rows: result.rows.map((row) => ({
        id: row.id,
        status: row.status,
        currentVersion: row.currentVersion,
        opportunityId: row.opportunityId,
        opportunityTitle: row.opportunityTitle,
        categorySlug: row.categorySlug,
        projectId: row.projectId,
        projectName: row.projectName,
        providerName: row.providerName
      }))
    };
  }

  async submitForActiveProvider(input: {
    userId: string;
    organizationId: string | null | undefined;
    proposalId: string;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active provider organization first.');
    }
    const proposalId = input.proposalId.trim();
    if (!proposalId) {
      throw new BadRequestException('proposalId is required.');
    }

    const result = await submitProposal(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      proposalId
    });

    if (result.status === 'forbidden' || result.status === 'not_authorized') {
      throw new ForbiddenException('This organization cannot submit that proposal.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Proposal not found.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Proposal cannot be submitted from its current status.');
    }
    if (result.status !== 'submitted') {
      throw new BadRequestException('Proposal could not be submitted.');
    }

    return {
      status: 'submitted' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      proposalId
    };
  }
}
