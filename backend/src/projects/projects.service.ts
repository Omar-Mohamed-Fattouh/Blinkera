import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { createProject, listProjects } from '@blinkera/database/projects';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class ProjectsService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async listForActiveOrganization(input: {
    userId: string;
    organizationId: string | null | undefined;
    limit?: number;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active customer organization first.');
    }

    const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
    const result = await listProjects(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      limit
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot list projects.');
    }

    return {
      status: 'ok' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      rows: result.rows.map((row) => ({
        id: row.id,
        name: row.name,
        objective: row.objective,
        budget: row.budget,
        deadline: row.deadline,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString()
      }))
    };
  }

  async createForActiveOrganization(input: {
    userId: string;
    organizationId: string | null | undefined;
    name: string;
    objective: string;
    budget?: string;
    deadline?: string;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active customer organization first.');
    }

    const name = input.name.trim();
    const objective = input.objective.trim();
    const budget = (input.budget ?? '').trim();
    const deadline = (input.deadline ?? '').trim();
    if (name.length < 2 || name.length > 120) {
      throw new BadRequestException('Project name must be between 2 and 120 characters.');
    }
    if (objective.length < 12 || objective.length > 4000) {
      throw new BadRequestException('Project objective must be between 12 and 4000 characters.');
    }
    if (budget.length > 1000 || deadline.length > 1000) {
      throw new BadRequestException('Budget and deadline must be at most 1000 characters.');
    }

    const result = await createProject(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      name,
      objective,
      budget,
      deadline
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot create projects.');
    }

    return {
      status: 'created' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      project: {
        id: result.project.id,
        name: result.project.name,
        objective: result.project.objective,
        budget: result.project.budget,
        deadline: result.project.deadline,
        status: result.project.status,
        createdAt: result.project.createdAt.toISOString(),
        updatedAt: result.project.updatedAt.toISOString()
      }
    };
  }
}
