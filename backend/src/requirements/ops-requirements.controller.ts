import {
  Body,
  Controller,
  Inject,
  Param,
  Post,
  Req,
  UseGuards
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse
} from '@nestjs/swagger';
import { SessionAuthGuard, type AuthenticatedRequest } from '../auth/session-auth.guard.js';
import { RequirementsService } from './requirements.service.js';

@ApiTags('ops-requirements')
@Controller('v1/ops/requirements')
export class OpsRequirementsController {
  constructor(@Inject(RequirementsService) private readonly requirements: RequirementsService) {}

  @Post()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Create a project requirement from the ops desk.' })
  @ApiCreatedResponse({ description: 'Requirement created.' })
  @ApiBadRequestResponse({ description: 'Invalid project or payload.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform opportunity:prepare denied.' })
  create(
    @Req() request: AuthenticatedRequest,
    @Body()
    body: {
      projectId?: string;
      title?: string;
      description?: string;
      categorySlug?: string | null;
      priority?: string;
      reason?: string;
    }
  ) {
    return this.requirements.createForOps({
      userId: request.blinkeraUser!.id,
      projectId: body?.projectId ?? '',
      title: body?.title ?? '',
      description: body?.description,
      categorySlug: body?.categorySlug,
      priority: body?.priority,
      reason: body?.reason ?? ''
    });
  }

  @Post(':requirementId/update')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Update an editable ops requirement.' })
  @ApiBadRequestResponse({ description: 'Invalid transition or payload.' })
  @ApiNotFoundResponse({ description: 'Requirement not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform opportunity:prepare denied.' })
  update(
    @Req() request: AuthenticatedRequest,
    @Param('requirementId') requirementId: string,
    @Body()
    body: {
      title?: string;
      description?: string;
      categorySlug?: string | null;
      priority?: string;
      reason?: string;
    }
  ) {
    return this.requirements.updateForOps({
      userId: request.blinkeraUser!.id,
      requirementId,
      title: body?.title ?? '',
      description: body?.description,
      categorySlug: body?.categorySlug,
      priority: body?.priority,
      reason: body?.reason ?? ''
    });
  }

  @Post(':requirementId/reject')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Reject an ops requirement.' })
  @ApiConflictResponse({ description: 'Requirement already linked to an opportunity.' })
  @ApiNotFoundResponse({ description: 'Requirement not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform opportunity:prepare denied.' })
  reject(
    @Req() request: AuthenticatedRequest,
    @Param('requirementId') requirementId: string
  ) {
    return this.requirements.rejectForOps({
      userId: request.blinkeraUser!.id,
      requirementId
    });
  }

  @Post(':requirementId/cancel')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Cancel an ops requirement.' })
  @ApiConflictResponse({ description: 'Requirement already linked to an opportunity.' })
  @ApiNotFoundResponse({ description: 'Requirement not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform opportunity:prepare denied.' })
  cancel(
    @Req() request: AuthenticatedRequest,
    @Param('requirementId') requirementId: string
  ) {
    return this.requirements.cancelForOps({
      userId: request.blinkeraUser!.id,
      requirementId
    });
  }

  @Post(':requirementId/clarify')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Ask the buyer a clarification question on a requirement.' })
  @ApiBadRequestResponse({ description: 'Invalid question or transition.' })
  @ApiConflictResponse({ description: 'Requirement already linked to an opportunity.' })
  @ApiNotFoundResponse({ description: 'Requirement not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform project:review denied.' })
  clarify(
    @Req() request: AuthenticatedRequest,
    @Param('requirementId') requirementId: string,
    @Body() body: { question?: string }
  ) {
    return this.requirements.requestClarificationForOps({
      userId: request.blinkeraUser!.id,
      requirementId,
      question: body?.question ?? ''
    });
  }
}
