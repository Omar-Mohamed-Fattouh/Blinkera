import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import {
  isOpportunityStatus,
  type OpportunityStatus
} from '@blinkera/domain/opportunities';
import {
  listMatchedOpportunitiesForProvider,
  listOpportunitiesForOps
} from '@blinkera/database/opportunities';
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
}
