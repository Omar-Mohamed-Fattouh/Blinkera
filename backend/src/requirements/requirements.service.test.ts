import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequirementsService } from './requirements.service.js';

const createRequirementForOps = vi.hoisted(() => vi.fn());
const updateRequirementForOps = vi.hoisted(() => vi.fn());
const rejectRequirementForOps = vi.hoisted(() => vi.fn());
const cancelRequirementForOps = vi.hoisted(() => vi.fn());
const requestRequirementClarificationForOps = vi.hoisted(() => vi.fn());

vi.mock('@blinkera/database/requirements', () => ({
  createRequirementForOps,
  updateRequirementForOps,
  rejectRequirementForOps,
  cancelRequirementForOps,
  requestRequirementClarificationForOps
}));

describe('RequirementsService', () => {
  const database = {
    getDb: vi.fn(() => ({ mocked: true }))
  };
  let service: RequirementsService;

  beforeEach(() => {
    createRequirementForOps.mockReset();
    updateRequirementForOps.mockReset();
    rejectRequirementForOps.mockReset();
    cancelRequirementForOps.mockReset();
    requestRequirementClarificationForOps.mockReset();
    service = new RequirementsService(database as never);
  });

  it('creates a requirement for ops', async () => {
    createRequirementForOps.mockResolvedValue({
      status: 'created',
      requirementId: 'req-1'
    });

    await expect(service.createForOps({
      userId: 'ops-1',
      projectId: 'proj-1',
      title: 'Need CNC',
      description: 'Two cells',
      categorySlug: 'manufacturing',
      priority: 'high',
      reason: 'Core need'
    })).resolves.toEqual({
      status: 'created',
      source: 'nest',
      requirementId: 'req-1'
    });
  });

  it('rejects create without projectId', async () => {
    await expect(service.createForOps({
      userId: 'ops-1',
      projectId: '  ',
      title: 'Need CNC',
      reason: 'Core need'
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(createRequirementForOps).not.toHaveBeenCalled();
  });

  it('updates a requirement for ops', async () => {
    updateRequirementForOps.mockResolvedValue({ status: 'updated' });

    await expect(service.updateForOps({
      userId: 'ops-1',
      requirementId: 'req-1',
      title: 'Need CNC v2',
      reason: 'Refined'
    })).resolves.toEqual({
      status: 'updated',
      source: 'nest',
      requirementId: 'req-1'
    });
  });

  it('maps not_found on update', async () => {
    updateRequirementForOps.mockResolvedValue({ status: 'not_found' });

    await expect(service.updateForOps({
      userId: 'ops-1',
      requirementId: 'missing',
      title: 'X',
      reason: 'Y'
    })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects a requirement for ops', async () => {
    rejectRequirementForOps.mockResolvedValue({ status: 'rejected' });

    await expect(service.rejectForOps({
      userId: 'ops-1',
      requirementId: 'req-1'
    })).resolves.toEqual({
      status: 'rejected',
      source: 'nest',
      requirementId: 'req-1'
    });
  });

  it('maps conflict on reject', async () => {
    rejectRequirementForOps.mockResolvedValue({ status: 'conflict' });

    await expect(service.rejectForOps({
      userId: 'ops-1',
      requirementId: 'req-1'
    })).rejects.toBeInstanceOf(ConflictException);
  });

  it('cancels a requirement for ops', async () => {
    cancelRequirementForOps.mockResolvedValue({ status: 'cancelled' });

    await expect(service.cancelForOps({
      userId: 'ops-1',
      requirementId: 'req-1'
    })).resolves.toEqual({
      status: 'cancelled',
      source: 'nest',
      requirementId: 'req-1'
    });
  });

  it('requests clarification for ops', async () => {
    requestRequirementClarificationForOps.mockResolvedValue({ status: 'requested' });

    await expect(service.requestClarificationForOps({
      userId: 'ops-1',
      requirementId: 'req-1',
      question: 'What volume do you need?'
    })).resolves.toEqual({
      status: 'requested',
      source: 'nest',
      requirementId: 'req-1'
    });
  });

  it('maps forbidden on clarification', async () => {
    requestRequirementClarificationForOps.mockResolvedValue({ status: 'forbidden' });

    await expect(service.requestClarificationForOps({
      userId: 'ops-1',
      requirementId: 'req-1',
      question: 'What volume do you need?'
    })).rejects.toBeInstanceOf(ForbiddenException);
  });
});
