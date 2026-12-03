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

@ApiTags('ops-overview')
@Controller('v1/ops/overview')
export class OpsOverviewController {
  constructor(@Inject(OpportunitiesService) private readonly opportunities: OpportunitiesService) {}

  @Get()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Aggregate ops desk queues: ready projects, recent opportunities, proposal inbox count.'
  })
  @ApiQuery({ name: 'readyLimit', required: false, type: Number })
  @ApiQuery({ name: 'opportunityLimit', required: false, type: Number })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform ops overview permissions denied.' })
  getOverview(
    @Req() request: AuthenticatedRequest,
    @Query('readyLimit') readyLimitRaw?: string,
    @Query('opportunityLimit') opportunityLimitRaw?: string
  ) {
    const readyParsed = Number.parseInt(readyLimitRaw ?? '50', 10);
    const opportunityParsed = Number.parseInt(opportunityLimitRaw ?? '20', 10);
    return this.opportunities.getOverviewForOps({
      userId: request.blinkeraUser!.id,
      readyLimit: Number.isFinite(readyParsed) ? readyParsed : 50,
      opportunityLimit: Number.isFinite(opportunityParsed) ? opportunityParsed : 20
    });
  }
}
