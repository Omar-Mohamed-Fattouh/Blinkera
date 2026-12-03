import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import {
  getCustomerNegotiationThread,
  listCustomerAgreements,
  listCustomerNegotiations,
  postCustomerNegotiationMessage
} from '@blinkera/database/negotiations';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class NegotiationsService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async listForActiveCustomer(input: {
    userId: string;
    organizationId: string | null | undefined;
    limit?: number;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active customer organization first.');
    }

    const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
    const result = await listCustomerNegotiations(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      limit
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot list negotiations.');
    }

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      rows: result.rows.map((row) => ({
        threadId: row.threadId,
        status: row.status,
        proposalId: row.proposalId,
        projectName: row.projectName,
        providerName: row.providerName,
        updatedAt: row.updatedAt.toISOString()
      }))
    };
  }

  async getThreadForActiveCustomer(input: {
    userId: string;
    organizationId: string | null | undefined;
    threadId: string;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active customer organization first.');
    }

    const threadId = input.threadId.trim();
    if (!threadId) {
      throw new NotFoundException('Negotiation thread not found.');
    }

    const result = await getCustomerNegotiationThread(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      threadId
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot read negotiations.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Negotiation thread not found.');
    }

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      thread: {
        id: result.thread.id,
        status: result.thread.status,
        proposalId: result.proposalId,
        projectName: result.projectName,
        providerName: result.providerName,
        updatedAt: result.thread.updatedAt.toISOString()
      },
      messages: result.messages.map((message) => ({
        id: message.id,
        authorKind: message.authorKind,
        body: message.body,
        createdAt: message.createdAt.toISOString()
      }))
    };
  }

  async postMessageForActiveCustomer(input: {
    userId: string;
    organizationId: string | null | undefined;
    threadId: string;
    body: string;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active customer organization first.');
    }

    const threadId = input.threadId.trim();
    const body = input.body.trim();
    if (!threadId) {
      throw new BadRequestException('threadId is required.');
    }
    if (body.length < 1 || body.length > 2000) {
      throw new BadRequestException('Message body must be between 1 and 2000 characters.');
    }

    const result = await postCustomerNegotiationMessage(this.database.getDb(), {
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
      threadId,
      messageId: result.messageId
    };
  }

  async listAgreementsForActiveCustomer(input: {
    userId: string;
    organizationId: string | null | undefined;
    limit?: number;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active customer organization first.');
    }

    const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
    const result = await listCustomerAgreements(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      limit
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot list agreements.');
    }

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      rows: result.rows.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        versionNumber: row.versionNumber,
        providerPartyName: row.providerPartyName,
        customerPartyName: row.customerPartyName,
        intermediaryDisclosure: row.intermediaryDisclosure,
        commercialTerms: row.commercialTerms,
        scopeSummary: row.scopeSummary,
        recordedAt: row.recordedAt ? row.recordedAt.toISOString() : null,
        projectName: row.projectName,
        proposalId: row.proposalId
      }))
    };
  }
}
