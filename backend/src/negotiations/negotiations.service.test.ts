import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NegotiationsService } from './negotiations.service.js';

const listCustomerNegotiations = vi.hoisted(() => vi.fn());
const getCustomerNegotiationThread = vi.hoisted(() => vi.fn());
const listCustomerAgreements = vi.hoisted(() => vi.fn());
const postCustomerNegotiationMessage = vi.hoisted(() => vi.fn());

vi.mock('@blinkera/database/negotiations', () => ({
  listCustomerNegotiations,
  getCustomerNegotiationThread,
  listCustomerAgreements,
  postCustomerNegotiationMessage
}));

describe('NegotiationsService', () => {
  const database = {
    getDb: vi.fn(() => ({ mocked: true }))
  };
  let service: NegotiationsService;

  beforeEach(() => {
    listCustomerNegotiations.mockReset();
    getCustomerNegotiationThread.mockReset();
    listCustomerAgreements.mockReset();
    postCustomerNegotiationMessage.mockReset();
    service = new NegotiationsService(database as never);
  });

  it('lists customer negotiations with ISO timestamps', async () => {
    const updatedAt = new Date('2026-03-01T00:00:00.000Z');
    listCustomerNegotiations.mockResolvedValue({
      status: 'ok',
      rows: [{
        threadId: 'thread-1',
        status: 'open',
        proposalId: 'prop-1',
        projectName: 'Line upgrade',
        providerName: 'Softa',
        updatedAt
      }]
    });

    await expect(service.listForActiveCustomer({
      userId: 'buyer-1',
      organizationId: 'org-customer'
    })).resolves.toEqual({
      status: 'ok',
      source: 'nest',
      organizationId: 'org-customer',
      rows: [{
        threadId: 'thread-1',
        status: 'open',
        proposalId: 'prop-1',
        projectName: 'Line upgrade',
        providerName: 'Softa',
        updatedAt: updatedAt.toISOString()
      }]
    });
  });

  it('rejects negotiation list without active org', async () => {
    await expect(service.listForActiveCustomer({
      userId: 'buyer-1',
      organizationId: null
    })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('gets one customer negotiation thread', async () => {
    const createdAt = new Date('2026-03-01T01:00:00.000Z');
    getCustomerNegotiationThread.mockResolvedValue({
      status: 'ok',
      thread: {
        id: 'thread-1',
        status: 'open',
        updatedAt: createdAt
      },
      proposalId: 'prop-1',
      projectName: 'Line upgrade',
      providerName: 'Softa',
      messages: [{
        id: 'msg-1',
        authorKind: 'platform',
        body: 'Hello',
        createdAt
      }]
    });

    await expect(service.getThreadForActiveCustomer({
      userId: 'buyer-1',
      organizationId: 'org-customer',
      threadId: 'thread-1'
    })).resolves.toMatchObject({
      status: 'ok',
      source: 'nest',
      thread: { id: 'thread-1', proposalId: 'prop-1' },
      messages: [{ id: 'msg-1', body: 'Hello', createdAt: createdAt.toISOString() }]
    });
  });

  it('maps not_found on negotiation thread', async () => {
    getCustomerNegotiationThread.mockResolvedValue({ status: 'not_found' });

    await expect(service.getThreadForActiveCustomer({
      userId: 'buyer-1',
      organizationId: 'org-customer',
      threadId: 'missing'
    })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('posts a customer negotiation message', async () => {
    postCustomerNegotiationMessage.mockResolvedValue({
      status: 'posted',
      messageId: 'msg-c1'
    });

    await expect(service.postMessageForActiveCustomer({
      userId: 'buyer-1',
      organizationId: 'org-customer',
      threadId: 'thread-1',
      body: 'Please clarify timeline.'
    })).resolves.toEqual({
      status: 'posted',
      source: 'nest',
      threadId: 'thread-1',
      messageId: 'msg-c1'
    });
  });

  it('rejects empty customer negotiation bodies', async () => {
    await expect(service.postMessageForActiveCustomer({
      userId: 'buyer-1',
      organizationId: 'org-customer',
      threadId: 'thread-1',
      body: '   '
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(postCustomerNegotiationMessage).not.toHaveBeenCalled();
  });

  it('lists customer agreements', async () => {
    const recordedAt = new Date('2026-03-02T00:00:00.000Z');
    listCustomerAgreements.mockResolvedValue({
      status: 'ok',
      rows: [{
        id: 'agr-1',
        title: 'MSA',
        status: 'recorded',
        versionNumber: 1,
        providerPartyName: 'Softa',
        customerPartyName: 'Buyer Co',
        intermediaryDisclosure: 'Blinkera intermediary',
        commercialTerms: 'Net 30',
        scopeSummary: 'MVP',
        recordedAt,
        projectName: 'Line upgrade',
        proposalId: 'prop-1'
      }]
    });

    await expect(service.listAgreementsForActiveCustomer({
      userId: 'buyer-1',
      organizationId: 'org-customer'
    })).resolves.toEqual({
      status: 'ok',
      source: 'nest',
      organizationId: 'org-customer',
      rows: [{
        id: 'agr-1',
        title: 'MSA',
        status: 'recorded',
        versionNumber: 1,
        providerPartyName: 'Softa',
        customerPartyName: 'Buyer Co',
        intermediaryDisclosure: 'Blinkera intermediary',
        commercialTerms: 'Net 30',
        scopeSummary: 'MVP',
        recordedAt: recordedAt.toISOString(),
        projectName: 'Line upgrade',
        proposalId: 'prop-1'
      }]
    });
  });
});
