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
import { ProposalsService } from './proposals.service.js';

@ApiTags('proposals')
@Controller('v1/proposals')
export class ProposalsController {
  constructor(@Inject(ProposalsService) private readonly proposals: ProposalsService) {}

  @Get()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'List proposals owned by the active provider organization.'
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or opportunity:respond denied.' })
  listProviderProposals(
    @Req() request: AuthenticatedRequest,
    @Query('limit') limitRaw?: string
  ) {
    const parsed = Number.parseInt(limitRaw ?? '50', 10);
    const limit = Number.isFinite(parsed) ? parsed : 50;
    return this.proposals.listForActiveProvider({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      limit
    });
  }

  @Post()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Create or revise a provider proposal draft for a matched published opportunity.'
  })
  @ApiCreatedResponse({ description: 'Proposal draft saved.' })
  @ApiBadRequestResponse({ description: 'Invalid draft payload.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or opportunity:respond denied.' })
  upsertDraft(
    @Req() request: AuthenticatedRequest,
    @Body()
    body: {
      opportunityId?: string;
      title?: string;
      summary?: string;
      priceAmount?: string;
      currency?: string;
      deliveryTimeline?: string;
      commercialTerms?: string;
    }
  ) {
    return this.proposals.upsertDraftForActiveProvider({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      opportunityId: body?.opportunityId ?? '',
      title: body?.title ?? '',
      summary: body?.summary ?? '',
      priceAmount: body?.priceAmount ?? '',
      currency: body?.currency ?? '',
      deliveryTimeline: body?.deliveryTimeline ?? '',
      commercialTerms: body?.commercialTerms ?? ''
    });
  }

  @Post(':proposalId/submit')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Submit a provider proposal draft for a matched published opportunity (Nest write domain).'
  })
  @ApiBadRequestResponse({ description: 'Invalid transition or payload.' })
  @ApiNotFoundResponse({ description: 'Proposal not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or opportunity:respond denied.' })
  submitProposal(
    @Req() request: AuthenticatedRequest,
    @Param('proposalId') proposalId: string
  ) {
    return this.proposals.submitForActiveProvider({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      proposalId
    });
  }

  @Post(':proposalId/withdraw')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Withdraw a provider proposal that is still editable (Nest write domain).'
  })
  @ApiBadRequestResponse({ description: 'Invalid transition or payload.' })
  @ApiNotFoundResponse({ description: 'Proposal not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or opportunity:respond denied.' })
  withdrawProposal(
    @Req() request: AuthenticatedRequest,
    @Param('proposalId') proposalId: string
  ) {
    return this.proposals.withdrawForActiveProvider({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      proposalId
    });
  }

  @Post(':proposalId/negotiation/messages')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Post a provider message on an open negotiation thread for their proposal.'
  })
  @ApiCreatedResponse({ description: 'Message posted.' })
  @ApiBadRequestResponse({ description: 'Invalid body or thread status.' })
  @ApiNotFoundResponse({ description: 'Thread not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or negotiation:post denied.' })
  postProviderNegotiationMessage(
    @Req() request: AuthenticatedRequest,
    @Param('proposalId') proposalId: string,
    @Body() body: { threadId?: string; body?: string }
  ) {
    return this.proposals.postProviderNegotiationMessageForActiveProvider({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      proposalId,
      threadId: body?.threadId ?? '',
      body: body?.body ?? ''
    });
  }
}
