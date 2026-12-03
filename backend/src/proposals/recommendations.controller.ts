import { Controller, Get, Inject, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse
} from '@nestjs/swagger';
import { SessionAuthGuard, type AuthenticatedRequest } from '../auth/session-auth.guard.js';
import { ProposalsService } from './proposals.service.js';

@ApiTags('recommendations')
@Controller('v1/recommendations')
export class RecommendationsController {
  constructor(@Inject(ProposalsService) private readonly proposals: ProposalsService) {}

  @Get()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'List shortlisted provider recommendations for the active customer organization.'
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'projectId', required: false, type: String })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or project:read denied.' })
  list(
    @Req() request: AuthenticatedRequest,
    @Query('limit') limitRaw?: string,
    @Query('projectId') projectId?: string
  ) {
    const parsed = Number.parseInt(limitRaw ?? '80', 10);
    const limit = Number.isFinite(parsed) ? parsed : 80;
    return this.proposals.listRecommendationsForActiveCustomer({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      projectId,
      limit
    });
  }
}
