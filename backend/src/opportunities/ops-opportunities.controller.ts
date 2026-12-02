import { Body, Controller, Get, Inject, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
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

  @Get(':opportunityId')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Get one opportunity for platform ops (Nest read detail).'
  })
  @ApiNotFoundResponse({ description: 'Opportunity not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform opportunity:read denied.' })
  getForOps(
    @Req() request: AuthenticatedRequest,
    @Param('opportunityId') opportunityId: string
  ) {
    return this.opportunities.getForOps({
      userId: request.blinkeraUser!.id,
      opportunityId
    });
  }

  @Post('prepare')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Prepare a draft opportunity from an approved buyer project (Nest write domain).'
  })
  @ApiCreatedResponse({ description: 'Opportunity draft prepared.' })
  @ApiBadRequestResponse({ description: 'Invalid project or payload.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform opportunity:prepare denied.' })
  prepareFromProject(
    @Req() request: AuthenticatedRequest,
    @Body()
    body: {
      projectId?: string;
      requirementId?: string;
      title?: string;
      publicBrief?: string;
      categorySlug?: string | null;
    }
  ) {
    return this.opportunities.prepareFromProject({
      userId: request.blinkeraUser!.id,
      projectId: body?.projectId ?? '',
      requirementId: body?.requirementId,
      title: body?.title,
      publicBrief: body?.publicBrief,
      categorySlug: body?.categorySlug
    });
  }

  @Post(':opportunityId/publish')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Publish a draft opportunity and create provider matches (Nest write domain).'
  })
  @ApiCreatedResponse({ description: 'Opportunity published.' })
  @ApiBadRequestResponse({ description: 'Invalid transition or missing category.' })
  @ApiNotFoundResponse({ description: 'Opportunity not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform opportunity:publish denied.' })
  publish(
    @Req() request: AuthenticatedRequest,
    @Param('opportunityId') opportunityId: string
  ) {
    return this.opportunities.publish({
      userId: request.blinkeraUser!.id,
      opportunityId
    });
  }
}
