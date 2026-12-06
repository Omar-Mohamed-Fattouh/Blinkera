import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsService } from './projects.service.js';

const listProjects = vi.hoisted(() => vi.fn());
const createProject = vi.hoisted(() => vi.fn());
const getProject = vi.hoisted(() => vi.fn());

vi.mock('@blinkera/database/projects', () => ({
  listProjects,
  createProject,
  getProject
}));

describe('ProjectsService', () => {
  const database = {
    getDb: vi.fn(() => ({ mocked: true }))
  };
  let service: ProjectsService;

  beforeEach(() => {
    listProjects.mockReset();
    createProject.mockReset();
    getProject.mockReset();
    service = new ProjectsService(database as never);
  });

  it('rejects when no active organization is selected', async () => {
    await expect(service.listForActiveOrganization({
      userId: 'user-1',
      organizationId: null
    })).rejects.toBeInstanceOf(ForbiddenException);
    expect(listProjects).not.toHaveBeenCalled();
  });

  it('maps listProjects rows for the active organization', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const updatedAt = new Date('2026-01-02T00:00:00.000Z');
    listProjects.mockResolvedValue({
      status: 'ok',
      rows: [{
        id: 'proj-1',
        name: 'Packaging line',
        objective: 'Need machines',
        budget: 'EGP 100000',
        deadline: 'Q2',
        status: 'draft',
        createdAt,
        updatedAt
      }]
    });

    await expect(service.listForActiveOrganization({
      userId: 'user-1',
      organizationId: 'org-1',
      limit: 20
    })).resolves.toEqual({
      status: 'ok',
      source: 'nest',
      organizationId: 'org-1',
      rows: [{
        id: 'proj-1',
        name: 'Packaging line',
        objective: 'Need machines',
        budget: 'EGP 100000',
        deadline: 'Q2',
        status: 'draft',
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAt.toISOString()
      }]
    });

    expect(listProjects).toHaveBeenCalledWith(
      { mocked: true },
      { userId: 'user-1', organizationId: 'org-1', limit: 20 }
    );
  });

  it('forwards forbidden membership as ForbiddenException', async () => {
    listProjects.mockResolvedValue({ status: 'forbidden' });
    await expect(service.listForActiveOrganization({
      userId: 'user-1',
      organizationId: 'org-1'
    })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('gets a project detail for the active organization', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const updatedAt = new Date('2026-01-02T00:00:00.000Z');
    getProject.mockResolvedValue({
      status: 'ok',
      project: {
        id: 'proj-1',
        organizationId: 'org-1',
        createdByUserId: 'user-1',
        name: 'Packaging line',
        objective: 'Need machines for Q2.',
        budget: 'EGP 100000',
        deadline: 'Q2',
        status: 'draft',
        buyerServiceFeeStatus: 'required',
        buyerServiceFeePaidAt: null,
        buyerServiceFeeInvoiceId: null,
        createdAt,
        updatedAt
      },
      drafts: [],
      unassignedDrafts: [{ id: 'draft-1', customerObjective: 'Unassigned brief' }],
      latestAnalysis: null,
      requirements: [{
        id: 'req-1',
        title: 'Clothing Design',
        description: 'Design package',
        categorySlug: 'apparel-design',
        priority: 'must',
        origin: 'ai',
        confidence: 80,
        reason: 'Core to brief',
        status: 'suggested',
        requiredness: 'required',
        missingInformation: '',
        buyerDecision: 'confirmed',
        clarificationQuestion: null,
        clarificationAnswer: null,
        opportunityId: null,
        opportunityStatus: null
      }]
    });

    await expect(service.getForActiveOrganization({
      userId: 'user-1',
      organizationId: 'org-1',
      projectId: 'proj-1'
    })).resolves.toEqual({
      status: 'ok',
      source: 'nest',
      organizationId: 'org-1',
      project: {
        id: 'proj-1',
        organizationId: 'org-1',
        createdByUserId: 'user-1',
        name: 'Packaging line',
        objective: 'Need machines for Q2.',
        budget: 'EGP 100000',
        deadline: 'Q2',
        status: 'draft',
        buyerServiceFeeStatus: 'required',
        buyerServiceFeePaidAt: null,
        buyerServiceFeeInvoiceId: null,
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAt.toISOString()
      },
      drafts: [],
      unassignedDrafts: [{ id: 'draft-1', customerObjective: 'Unassigned brief' }],
      latestAnalysis: null,
      requirements: [{
        id: 'req-1',
        title: 'Clothing Design',
        description: 'Design package',
        categorySlug: 'apparel-design',
        priority: 'must',
        origin: 'ai',
        confidence: 80,
        reason: 'Core to brief',
        status: 'suggested',
        requiredness: 'required',
        missingInformation: '',
        buyerDecision: 'confirmed',
        clarificationQuestion: null,
        clarificationAnswer: null,
        opportunityId: null,
        opportunityStatus: null
      }]
    });
  });

  it('maps missing project detail to NotFoundException', async () => {
    getProject.mockResolvedValue({ status: 'not_found' });
    await expect(service.getForActiveOrganization({
      userId: 'user-1',
      organizationId: 'org-1',
      projectId: 'missing'
    })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects create when objective is too short', async () => {
    await expect(service.createForActiveOrganization({
      userId: 'user-1',
      organizationId: 'org-1',
      name: 'Line upgrade',
      objective: 'too short'
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(createProject).not.toHaveBeenCalled();
  });

  it('creates a project draft for the active organization', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const updatedAt = new Date('2026-01-01T00:00:00.000Z');
    createProject.mockResolvedValue({
      status: 'created',
      project: {
        id: 'proj-2',
        name: 'Line upgrade',
        objective: 'Need packaging equipment for Q2 launch.',
        budget: 'EGP 250000',
        deadline: '90 days',
        status: 'draft',
        createdAt,
        updatedAt
      }
    });

    await expect(service.createForActiveOrganization({
      userId: 'user-1',
      organizationId: 'org-1',
      name: 'Line upgrade',
      objective: 'Need packaging equipment for Q2 launch.',
      budget: 'EGP 250000',
      deadline: '90 days'
    })).resolves.toEqual({
      status: 'created',
      source: 'nest',
      organizationId: 'org-1',
      project: {
        id: 'proj-2',
        name: 'Line upgrade',
        objective: 'Need packaging equipment for Q2 launch.',
        budget: 'EGP 250000',
        deadline: '90 days',
        status: 'draft',
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAt.toISOString()
      }
    });
  });
});
