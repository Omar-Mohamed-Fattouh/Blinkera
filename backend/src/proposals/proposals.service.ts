import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { isProposalStatus, type ProposalStatus } from '@blinkera/domain/proposals';
import {
  evaluateProposalForOps,
  getProposalForOps,
  listCustomerRecommendations,
  listProviderProposals,
  listProposalsForOps,
  shortlistProposalForOps,
  submitProposal,
  upsertProposalDraft,
  withdrawProposal
} from '@blinkera/database/proposals';
import {
  closeNegotiationThreadForOps,
  createAgreementDraftForOps,
  getNegotiationForProposalOps,
  getProviderNegotiationThread,
  openNegotiationThreadForOps,
  postPlatformNegotiationMessage,
  postProviderNegotiationMessage,
  recordAgreementForOps
} from '@blinkera/database/negotiations';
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

  async listRecommendationsForActiveCustomer(input: {
    userId: string;
    organizationId: string | null | undefined;
    projectId?: string;
    limit?: number;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active customer organization first.');
    }

    const projectId = input.projectId?.trim() || undefined;
    const limit = Math.min(Math.max(input.limit ?? 80, 1), 100);
    const result = await listCustomerRecommendations(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      projectId,
      limit
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot list recommendations.');
    }

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      rows: result.rows.map((row) => ({
        proposalId: row.proposalId,
        projectId: row.projectId,
        projectName: row.projectName,
        opportunityId: row.opportunityId,
        opportunityTitle: row.opportunityTitle,
        categorySlug: row.categorySlug,
        requirementId: row.requirementId,
        requirementTitle: row.requirementTitle,
        providerName: row.providerName,
        priceAmount: row.priceAmount,
        currency: row.currency,
        deliveryTimeline: row.deliveryTimeline,
        commercialTerms: row.commercialTerms,
        summary: row.summary,
        shortlistReason: row.shortlistReason,
        shortlistedAt: row.shortlistedAt.toISOString(),
        evaluationAdapter: row.evaluationAdapter,
        evaluationScore: row.evaluationScore,
        evaluationSummary: row.evaluationSummary,
        evaluationRisksJson: row.evaluationRisksJson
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

  async getForOps(input: { userId: string; proposalId: string }) {
    const proposalId = input.proposalId.trim();
    if (!proposalId) {
      throw new BadRequestException('proposalId is required.');
    }

    const result = await getProposalForOps(this.database.getDb(), {
      userId: input.userId,
      proposalId
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform opportunity:read is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Proposal not found.');
    }

    const currentVersion = result.versions.find(
      (version) => version.versionNumber === result.proposal.currentVersion
    ) ?? result.versions[result.versions.length - 1] ?? null;

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      proposal: {
        id: result.proposal.id,
        status: result.proposal.status,
        currentVersion: result.proposal.currentVersion,
        opportunityId: result.opportunityId,
        opportunityTitle: result.opportunityTitle,
        opportunityCategorySlug: result.opportunityCategorySlug,
        providerOrganizationId: result.providerOrganizationId,
        providerName: result.providerName,
        createdAt: result.proposal.createdAt.toISOString(),
        updatedAt: result.proposal.updatedAt.toISOString()
      },
      currentVersion: currentVersion
        ? {
            versionNumber: currentVersion.versionNumber,
            title: currentVersion.title,
            summary: currentVersion.summary,
            priceAmount: currentVersion.priceAmount,
            currency: currentVersion.currency,
            deliveryTimeline: currentVersion.deliveryTimeline,
            commercialTerms: currentVersion.commercialTerms
          }
        : null,
      latestEvaluation: result.evaluations[0]
        ? {
            id: result.evaluations[0].id,
            totalScore: result.evaluations[0].totalScore,
            adapter: result.evaluations[0].adapter,
            summary: result.evaluations[0].summary,
            criteriaJson: result.evaluations[0].criteriaJson,
            risksJson: result.evaluations[0].risksJson,
            createdAt: result.evaluations[0].createdAt.toISOString()
          }
        : null,
      shortlist: result.shortlist
        ? {
            reason: result.shortlist.reason,
            decidedAt: result.shortlist.decidedAt.toISOString()
          }
        : null
    };
  }

  async getNegotiationForOps(input: { userId: string; proposalId: string }) {
    const proposalId = input.proposalId.trim();
    if (!proposalId) {
      throw new BadRequestException('proposalId is required.');
    }

    const result = await getNegotiationForProposalOps(this.database.getDb(), {
      userId: input.userId,
      proposalId
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform opportunity:read is required.');
    }

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      proposalId,
      thread: result.thread
        ? {
            id: result.thread.id,
            status: result.thread.status,
            createdAt: result.thread.createdAt.toISOString(),
            updatedAt: result.thread.updatedAt.toISOString()
          }
        : null,
      messages: result.messages.map((message) => ({
        id: message.id,
        authorKind: message.authorKind,
        body: message.body,
        createdAt: message.createdAt.toISOString()
      })),
      agreements: result.agreements.map((agreement) => ({
        id: agreement.id,
        title: agreement.title,
        versionNumber: agreement.versionNumber,
        status: agreement.status,
        customerPartyName: agreement.customerPartyName,
        providerPartyName: agreement.providerPartyName,
        intermediaryDisclosure: agreement.intermediaryDisclosure,
        scopeSummary: agreement.scopeSummary,
        commercialTerms: agreement.commercialTerms,
        createdAt: agreement.createdAt.toISOString()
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

  async withdrawForActiveProvider(input: {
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

    const result = await withdrawProposal(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      proposalId
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot withdraw that proposal.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Proposal not found.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Proposal cannot be withdrawn from its current status.');
    }
    if (result.status !== 'withdrawn') {
      throw new BadRequestException('Proposal could not be withdrawn.');
    }

    return {
      status: 'withdrawn' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      proposalId
    };
  }

  async evaluateForOps(input: { userId: string; proposalId: string }) {
    const proposalId = input.proposalId.trim();
    if (!proposalId) {
      throw new BadRequestException('proposalId is required.');
    }

    const result = await evaluateProposalForOps(this.database.getDb(), {
      userId: input.userId,
      proposalId,
      evaluationDraft: null
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform proposal:evaluate is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Proposal not found.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Proposal cannot be evaluated from its current status.');
    }
    if (result.status !== 'evaluated') {
      throw new BadRequestException('Proposal could not be evaluated.');
    }

    return {
      status: 'evaluated' as const,
      source: 'nest' as const,
      proposalId,
      evaluationId: result.evaluationId,
      totalScore: result.totalScore,
      adapter: result.adapter
    };
  }

  async shortlistForOps(input: { userId: string; proposalId: string; reason: string }) {
    const proposalId = input.proposalId.trim();
    const reason = input.reason.trim();
    if (!proposalId) {
      throw new BadRequestException('proposalId is required.');
    }
    if (reason.length < 8 || reason.length > 500) {
      throw new BadRequestException('Shortlist reason must be between 8 and 500 characters.');
    }

    const result = await shortlistProposalForOps(this.database.getDb(), {
      userId: input.userId,
      proposalId,
      reason
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform proposal:shortlist is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Proposal not found.');
    }
    if (result.status === 'invalid') {
      throw new BadRequestException('Shortlist reason is invalid.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Proposal cannot be shortlisted from its current status.');
    }
    if (result.status !== 'shortlisted') {
      throw new BadRequestException('Proposal could not be shortlisted.');
    }

    return {
      status: 'shortlisted' as const,
      source: 'nest' as const,
      proposalId
    };
  }

  async openNegotiationForOps(input: {
    userId: string;
    proposalId: string;
    openingMessage: string;
  }) {
    const proposalId = input.proposalId.trim();
    const openingMessage = input.openingMessage.trim();
    if (!proposalId) {
      throw new BadRequestException('proposalId is required.');
    }
    if (openingMessage.length < 1 || openingMessage.length > 2000) {
      throw new BadRequestException('Opening message must be between 1 and 2000 characters.');
    }

    const result = await openNegotiationThreadForOps(this.database.getDb(), {
      userId: input.userId,
      proposalId,
      openingMessage
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform negotiation:moderate is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Proposal not found.');
    }
    if (result.status === 'invalid') {
      throw new BadRequestException('Opening message is invalid.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Negotiation cannot be opened from the proposal status.');
    }
    if (result.status === 'conflict') {
      throw new ConflictException('A negotiation thread already exists for this proposal.');
    }
    if (result.status !== 'opened') {
      throw new BadRequestException('Negotiation could not be opened.');
    }

    return {
      status: 'opened' as const,
      source: 'nest' as const,
      proposalId,
      threadId: result.threadId
    };
  }

  async postNegotiationMessageForOps(input: {
    userId: string;
    proposalId: string;
    threadId: string;
    body: string;
  }) {
    const proposalId = input.proposalId.trim();
    const threadId = input.threadId.trim();
    const body = input.body.trim();
    if (!proposalId || !threadId) {
      throw new BadRequestException('proposalId and threadId are required.');
    }
    if (body.length < 1 || body.length > 2000) {
      throw new BadRequestException('Message body must be between 1 and 2000 characters.');
    }

    const negotiation = await getNegotiationForProposalOps(this.database.getDb(), {
      userId: input.userId,
      proposalId
    });
    if (negotiation.status === 'forbidden') {
      throw new ForbiddenException('Platform opportunity:read is required.');
    }
    if (negotiation.status !== 'ok' || !negotiation.thread || negotiation.thread.id !== threadId) {
      throw new NotFoundException('Negotiation thread not found.');
    }

    const result = await postPlatformNegotiationMessage(this.database.getDb(), {
      userId: input.userId,
      threadId,
      body
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform negotiation:moderate is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Negotiation thread not found.');
    }
    if (result.status === 'invalid') {
      throw new BadRequestException('Message body is invalid.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Messages cannot be posted on this thread status.');
    }
    if (result.status !== 'posted') {
      throw new BadRequestException('Negotiation message could not be posted.');
    }

    return {
      status: 'posted' as const,
      source: 'nest' as const,
      proposalId,
      threadId,
      messageId: result.messageId
    };
  }

  async closeNegotiationForOps(input: {
    userId: string;
    proposalId: string;
    threadId: string;
  }) {
    const proposalId = input.proposalId.trim();
    const threadId = input.threadId.trim();
    if (!proposalId || !threadId) {
      throw new BadRequestException('proposalId and threadId are required.');
    }

    const result = await closeNegotiationThreadForOps(this.database.getDb(), {
      userId: input.userId,
      proposalId,
      threadId
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform negotiation:moderate is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Negotiation thread not found.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Negotiation cannot be closed from its current status.');
    }
    if (result.status !== 'closed') {
      throw new BadRequestException('Negotiation could not be closed.');
    }

    return {
      status: 'closed' as const,
      source: 'nest' as const,
      proposalId,
      threadId: result.threadId
    };
  }

  async createAgreementDraftForOps(input: {
    userId: string;
    proposalId: string;
    title: string;
    scopeSummary: string;
    commercialTerms: string;
  }) {
    const proposalId = input.proposalId.trim();
    const title = input.title.trim();
    const scopeSummary = input.scopeSummary.trim();
    const commercialTerms = input.commercialTerms.trim();
    if (!proposalId) {
      throw new BadRequestException('proposalId is required.');
    }
    if (title.length < 3 || scopeSummary.length < 8 || commercialTerms.length < 8) {
      throw new BadRequestException('Agreement draft fields are invalid.');
    }

    const result = await createAgreementDraftForOps(this.database.getDb(), {
      userId: input.userId,
      proposalId,
      title,
      scopeSummary,
      commercialTerms
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform agreement:record is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Proposal not found.');
    }
    if (result.status === 'invalid') {
      throw new BadRequestException('Agreement draft fields are invalid.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Agreement cannot be drafted from the proposal status.');
    }
    if (result.status !== 'created') {
      throw new BadRequestException('Agreement draft could not be created.');
    }

    return {
      status: 'created' as const,
      source: 'nest' as const,
      proposalId,
      agreementId: result.agreementId,
      versionNumber: result.versionNumber
    };
  }

  async postProviderNegotiationMessageForActiveProvider(input: {
    userId: string;
    organizationId: string | null | undefined;
    proposalId: string;
    threadId: string;
    body: string;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active provider organization first.');
    }

    const proposalId = input.proposalId.trim();
    const threadId = input.threadId.trim();
    const body = input.body.trim();
    if (!proposalId || !threadId) {
      throw new BadRequestException('proposalId and threadId are required.');
    }
    if (body.length < 1 || body.length > 2000) {
      throw new BadRequestException('Message body must be between 1 and 2000 characters.');
    }

    const negotiation = await getProviderNegotiationThread(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      proposalId
    });
    if (negotiation.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot post negotiation messages.');
    }
    if (!negotiation.thread || negotiation.thread.id !== threadId) {
      throw new NotFoundException('Negotiation thread not found.');
    }

    const result = await postProviderNegotiationMessage(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      threadId,
      body
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot post negotiation messages.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Negotiation thread not found.');
    }
    if (result.status === 'invalid') {
      throw new BadRequestException('Message body is invalid.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Messages cannot be posted on this thread status.');
    }
    if (result.status !== 'posted') {
      throw new BadRequestException('Negotiation message could not be posted.');
    }

    return {
      status: 'posted' as const,
      source: 'nest' as const,
      proposalId,
      threadId,
      messageId: result.messageId
    };
  }

  async recordAgreementForOps(input: { userId: string; agreementId: string }) {
    const agreementId = input.agreementId.trim();
    if (!agreementId) {
      throw new BadRequestException('agreementId is required.');
    }

    const result = await recordAgreementForOps(this.database.getDb(), {
      userId: input.userId,
      agreementId
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform agreement:record is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Agreement not found.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Agreement cannot be recorded from its current status.');
    }
    if (result.status !== 'pending_review') {
      throw new BadRequestException('Agreement could not be sent for approval.');
    }

    return {
      status: 'pending_review' as const,
      source: 'nest' as const,
      agreementId
    };
  }
}
