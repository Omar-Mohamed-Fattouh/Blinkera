import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { isProposalStatus, type ProposalStatus } from '@blinkera/domain/proposals';
import {
  listProviderProposals,
  listProposalsForOps,
  submitProposal,
  upsertProposalDraft
} from '@blinkera/database/proposals';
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

  async upsertDraftForActiveProvider(input: {
    userId: string;
    organizationId: string | null | undefined;
    opportunityId: string;
    title: string;
    summary: string;
    priceAmount: string;
    currency: string;
    deliveryTimeline: string;
    commercialTerms: string;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active provider organization first.');
    }

    const opportunityId = input.opportunityId.trim();
    const title = input.title.trim();
    const summary = input.summary.trim();
    const priceAmount = input.priceAmount.trim();
    const currency = input.currency.trim().toUpperCase();
    const deliveryTimeline = input.deliveryTimeline.trim();
    const commercialTerms = input.commercialTerms.trim();

    if (!opportunityId) {
      throw new BadRequestException('opportunityId is required.');
    }
    if (title.length < 2 || title.length > 160) {
      throw new BadRequestException('Title must be between 2 and 160 characters.');
    }
    if (summary.length < 12 || summary.length > 4000) {
      throw new BadRequestException('Summary must be between 12 and 4000 characters.');
    }
    if (!priceAmount || currency.length !== 3) {
      throw new BadRequestException('A valid price amount and 3-letter currency are required.');
    }
    if (deliveryTimeline.length < 2 || deliveryTimeline.length > 200) {
      throw new BadRequestException('Delivery timeline must be between 2 and 200 characters.');
    }
    if (commercialTerms.length > 4000) {
      throw new BadRequestException('Commercial terms must be at most 4000 characters.');
    }

    const result = await upsertProposalDraft(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      opportunityId,
      title,
      summary,
      priceAmount,
      currency,
      deliveryTimeline,
      commercialTerms
    });

    if (result.status === 'forbidden' || result.status === 'not_authorized') {
      throw new ForbiddenException('This organization cannot draft a proposal for that opportunity.');
    }
    if (result.status === 'invalid') {
      throw new BadRequestException('Price amount is invalid.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Proposal cannot be edited in its current status.');
    }
    if (result.status !== 'saved') {
      throw new BadRequestException('Proposal draft could not be saved.');
    }

    return {
      status: 'saved' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      proposalId: result.proposalId,
      versionNumber: result.versionNumber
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
