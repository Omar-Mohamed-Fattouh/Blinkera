import { Controller, Get, Inject, Param, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse
} from '@nestjs/swagger';
import { SessionAuthGuard, type AuthenticatedRequest } from '../auth/session-auth.guard.js';
import { OpportunitiesService } from './opportunities.service.js';

@ApiTags('opportunities')
@Controller('v1/opportunities')
export class OpportunitiesController {
  constructor(@Inject(OpportunitiesService) private readonly opportunities: OpportunitiesService) {}

  @Get()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'List published opportunities matched to the active provider organization.'
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or opportunity:respond denied.' })
  listMatched(
    @Req() request: AuthenticatedRequest,
    @Query('limit') limitRaw?: string
  ) {
    const parsed = Number.parseInt(limitRaw ?? '50', 10);
    const limit = Number.isFinite(parsed) ? parsed : 50;
    return this.opportunities.listMatchedForActiveProvider({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      limit
    });
  }

  @Get(':opportunityId')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Get one published opportunity matched to the active provider organization.'
  })
  @ApiNotFoundResponse({ description: 'Matched opportunity not found for this provider.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or opportunity:respond denied.' })
  getMatched(
    @Req() request: AuthenticatedRequest,
    @Param('opportunityId') opportunityId: string
  ) {
    return this.opportunities.getMatchedForActiveProvider({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      opportunityId
    });
  }
}
