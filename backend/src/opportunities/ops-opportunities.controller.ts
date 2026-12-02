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
import { OpportunitiesService } from './opportunities.service.js';

@ApiTags('ops-opportunities')
@Controller('v1/ops/opportunities')
export class OpsOpportunitiesController {
  constructor(@Inject(OpportunitiesService) private readonly opportunities: OpportunitiesService) {}

  @Get()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'List opportunities for platform ops (filterable, paginated).'
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform opportunity:read denied.' })
  listForOps(
    @Req() request: AuthenticatedRequest,
    @Query('limit') limitRaw?: string,
    @Query('offset') offsetRaw?: string,
    @Query('status') status?: string
  ) {
    const limitParsed = Number.parseInt(limitRaw ?? '25', 10);
    const offsetParsed = Number.parseInt(offsetRaw ?? '0', 10);
    return this.opportunities.listForOps({
      userId: request.blinkeraUser!.id,
      limit: Number.isFinite(limitParsed) ? limitParsed : 25,
      offset: Number.isFinite(offsetParsed) ? offsetParsed : 0,
      status
    });
  }
}
