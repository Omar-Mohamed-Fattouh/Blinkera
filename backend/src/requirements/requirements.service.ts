import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import {
  cancelRequirementForOps,
  createRequirementForOps,
  rejectRequirementForOps,
  requestRequirementClarificationForOps,
  updateRequirementForOps
} from '@blinkera/database/requirements';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class RequirementsService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async createForOps(input: {
    userId: string;
    projectId: string;
    title: string;
    description?: string;
    categorySlug?: string | null;
    priority?: string;
    reason: string;
  }) {
    const projectId = input.projectId.trim();
    if (!projectId) {
      throw new BadRequestException('projectId is required.');
    }

    const result = await createRequirementForOps(this.database.getDb(), {
      userId: input.userId,
      projectId,
      title: input.title,
      description: input.description,
      categorySlug: input.categorySlug,
      priority: input.priority,
      reason: input.reason
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform opportunity:prepare is required.');
    }
    if (result.status === 'invalid' || result.status === 'invalid_project') {
      throw new BadRequestException('Requirement payload or project is invalid.');
    }
    if (result.status !== 'created') {
      throw new BadRequestException('Requirement could not be created.');
    }

    return {
      status: 'created' as const,
      source: 'nest' as const,
      requirementId: result.requirementId
    };
  }

  async updateForOps(input: {
    userId: string;
    requirementId: string;
    title: string;
    description?: string;
    categorySlug?: string | null;
    priority?: string;
    reason: string;
  }) {
    const requirementId = input.requirementId.trim();
    if (!requirementId) {
      throw new BadRequestException('requirementId is required.');
    }

    const result = await updateRequirementForOps(this.database.getDb(), {
      userId: input.userId,
      requirementId,
      title: input.title,
      description: input.description,
      categorySlug: input.categorySlug,
      priority: input.priority,
      reason: input.reason
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform opportunity:prepare is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Requirement not found.');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition') {
      throw new BadRequestException('Requirement cannot be updated in its current state.');
    }
    if (result.status !== 'updated') {
      throw new BadRequestException('Requirement could not be updated.');
    }

    return {
      status: 'updated' as const,
      source: 'nest' as const,
      requirementId
    };
  }

  async rejectForOps(input: { userId: string; requirementId: string }) {
    const requirementId = input.requirementId.trim();
    if (!requirementId) {
      throw new BadRequestException('requirementId is required.');
    }

    const result = await rejectRequirementForOps(this.database.getDb(), {
      userId: input.userId,
      requirementId
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform opportunity:prepare is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Requirement not found.');
    }
    if (result.status === 'conflict') {
      throw new ConflictException('Requirement already has an opportunity.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Requirement cannot be rejected in its current state.');
    }
    if (result.status !== 'rejected') {
      throw new BadRequestException('Requirement could not be rejected.');
    }

    return {
      status: 'rejected' as const,
      source: 'nest' as const,
      requirementId
    };
  }

  async cancelForOps(input: { userId: string; requirementId: string }) {
    const requirementId = input.requirementId.trim();
    if (!requirementId) {
      throw new BadRequestException('requirementId is required.');
    }

    const result = await cancelRequirementForOps(this.database.getDb(), {
      userId: input.userId,
      requirementId
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform opportunity:prepare is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Requirement not found.');
    }
    if (result.status === 'conflict') {
      throw new ConflictException('Requirement already has an opportunity.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('Requirement cannot be cancelled in its current state.');
    }
    if (result.status !== 'cancelled') {
      throw new BadRequestException('Requirement could not be cancelled.');
    }

    return {
      status: 'cancelled' as const,
      source: 'nest' as const,
      requirementId
    };
  }

  async requestClarificationForOps(input: {
    userId: string;
    requirementId: string;
    question: string;
  }) {
    const requirementId = input.requirementId.trim();
    if (!requirementId) {
      throw new BadRequestException('requirementId is required.');
    }

    const result = await requestRequirementClarificationForOps(this.database.getDb(), {
      userId: input.userId,
      requirementId,
      question: input.question
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('Platform project:review is required.');
    }
    if (result.status === 'not_found') {
      throw new NotFoundException('Requirement not found.');
    }
    if (result.status === 'conflict') {
      throw new ConflictException('Requirement already has an opportunity.');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition') {
      throw new BadRequestException('Clarification cannot be requested in the current state.');
    }
    if (result.status !== 'requested') {
      throw new BadRequestException('Clarification could not be requested.');
    }

    return {
      status: 'requested' as const,
      source: 'nest' as const,
      requirementId
    };
  }
}
