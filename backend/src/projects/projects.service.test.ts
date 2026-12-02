import { ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsService } from './projects.service.js';

const listProjects = vi.hoisted(() => vi.fn());

vi.mock('@blinkera/database/projects', () => ({
  listProjects
}));

describe('ProjectsService', () => {
  const database = {
    getDb: vi.fn(() => ({ mocked: true }))
  };
  let service: ProjectsService;

  beforeEach(() => {
    listProjects.mockReset();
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
});
