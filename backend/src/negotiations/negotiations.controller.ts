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
import { NegotiationsService } from './negotiations.service.js';

@ApiTags('negotiations')
@Controller('v1/negotiations')
export class NegotiationsController {
  constructor(@Inject(NegotiationsService) private readonly negotiations: NegotiationsService) {}

  @Get()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'List negotiation threads for the active customer organization.' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or negotiation:read denied.' })
  list(
    @Req() request: AuthenticatedRequest,
    @Query('limit') limitRaw?: string
  ) {
    const parsed = Number.parseInt(limitRaw ?? '50', 10);
    return this.negotiations.listForActiveCustomer({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      limit: Number.isFinite(parsed) ? parsed : 50
    });
  }

  @Get(':threadId')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Get one customer negotiation thread with messages.' })
  @ApiNotFoundResponse({ description: 'Thread not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or negotiation:read denied.' })
  getThread(
    @Req() request: AuthenticatedRequest,
    @Param('threadId') threadId: string
  ) {
    return this.negotiations.getThreadForActiveCustomer({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      threadId
    });
  }

  @Post(':threadId/messages')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Post a customer message on an open negotiation thread.' })
  @ApiCreatedResponse({ description: 'Message posted.' })
  @ApiBadRequestResponse({ description: 'Invalid body or thread status.' })
  @ApiNotFoundResponse({ description: 'Thread not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or negotiation:post denied.' })
  postMessage(
    @Req() request: AuthenticatedRequest,
    @Param('threadId') threadId: string,
    @Body() body: { body?: string }
  ) {
    return this.negotiations.postMessageForActiveCustomer({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      threadId,
      body: body?.body ?? ''
    });
  }
}
