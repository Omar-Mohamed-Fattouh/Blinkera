import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { isProposalStatus, type ProposalStatus } from '@blinkera/domain/proposals';
import { listProviderProposals, listProposalsForOps } from '@blinkera/database/proposals';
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
}
