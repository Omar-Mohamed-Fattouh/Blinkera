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

@ApiTags('ops-proposals')
@Controller('v1/ops/proposals')
export class OpsProposalsController {
  constructor(@Inject(ProposalsService) private readonly proposals: ProposalsService) {}

  @Get()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'List proposals for platform ops (filterable, paginated).'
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
    return this.proposals.listForOps({
      userId: request.blinkeraUser!.id,
      limit: Number.isFinite(limitParsed) ? limitParsed : 25,
      offset: Number.isFinite(offsetParsed) ? offsetParsed : 0,
      status
    });
  }

  @Get(':proposalId/negotiation')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Get negotiation thread, messages, and agreements for an ops proposal.'
  })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform opportunity:read denied.' })
  getNegotiationForOps(
    @Req() request: AuthenticatedRequest,
    @Param('proposalId') proposalId: string
  ) {
    return this.proposals.getNegotiationForOps({
      userId: request.blinkeraUser!.id,
      proposalId
    });
  }

  @Get(':proposalId')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Get one proposal for platform ops (Nest read detail).'
  })
  @ApiNotFoundResponse({ description: 'Proposal not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform opportunity:read denied.' })
  getForOps(
    @Req() request: AuthenticatedRequest,
    @Param('proposalId') proposalId: string
  ) {
    return this.proposals.getForOps({
      userId: request.blinkeraUser!.id,
      proposalId
    });
  }

  @Post(':proposalId/evaluate')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Score a submitted proposal with the labeled deterministic adapter (Nest write domain).'
  })
  @ApiCreatedResponse({ description: 'Proposal evaluated.' })
  @ApiBadRequestResponse({ description: 'Invalid transition or payload.' })
  @ApiNotFoundResponse({ description: 'Proposal not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform proposal:evaluate denied.' })
  evaluate(
    @Req() request: AuthenticatedRequest,
    @Param('proposalId') proposalId: string
  ) {
    return this.proposals.evaluateForOps({
      userId: request.blinkeraUser!.id,
      proposalId
    });
  }

  @Post(':proposalId/shortlist')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Shortlist an under-review proposal with an explicit reason (Nest write domain).'
  })
  @ApiCreatedResponse({ description: 'Proposal shortlisted.' })
  @ApiBadRequestResponse({ description: 'Invalid transition or reason.' })
  @ApiNotFoundResponse({ description: 'Proposal not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform proposal:shortlist denied.' })
  shortlist(
    @Req() request: AuthenticatedRequest,
    @Param('proposalId') proposalId: string,
    @Body() body: { reason?: string }
  ) {
    return this.proposals.shortlistForOps({
      userId: request.blinkeraUser!.id,
      proposalId,
      reason: body?.reason ?? ''
    });
  }

  @Post(':proposalId/negotiation/open')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Open a platform-moderated negotiation thread for a shortlisted proposal.'
  })
  @ApiCreatedResponse({ description: 'Negotiation opened.' })
  @ApiBadRequestResponse({ description: 'Invalid transition or opening message.' })
  @ApiNotFoundResponse({ description: 'Proposal not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform negotiation:moderate denied.' })
  openNegotiation(
    @Req() request: AuthenticatedRequest,
    @Param('proposalId') proposalId: string,
    @Body() body: { openingMessage?: string }
  ) {
    return this.proposals.openNegotiationForOps({
      userId: request.blinkeraUser!.id,
      proposalId,
      openingMessage: body?.openingMessage ?? ''
    });
  }

  @Post(':proposalId/negotiation/messages')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Post a platform-moderated message on an open negotiation thread.'
  })
  @ApiCreatedResponse({ description: 'Message posted.' })
  @ApiBadRequestResponse({ description: 'Invalid body or thread status.' })
  @ApiNotFoundResponse({ description: 'Thread not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform negotiation:moderate denied.' })
  postNegotiationMessage(
    @Req() request: AuthenticatedRequest,
    @Param('proposalId') proposalId: string,
    @Body() body: { threadId?: string; body?: string }
  ) {
    return this.proposals.postNegotiationMessageForOps({
      userId: request.blinkeraUser!.id,
      proposalId,
      threadId: body?.threadId ?? '',
      body: body?.body ?? ''
    });
  }

  @Post(':proposalId/negotiation/close')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Close a platform-moderated negotiation thread for a proposal.'
  })
  @ApiCreatedResponse({ description: 'Negotiation closed.' })
  @ApiBadRequestResponse({ description: 'Invalid thread status transition.' })
  @ApiNotFoundResponse({ description: 'Thread not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform negotiation:moderate denied.' })
  closeNegotiation(
    @Req() request: AuthenticatedRequest,
    @Param('proposalId') proposalId: string,
    @Body() body: { threadId?: string }
  ) {
    return this.proposals.closeNegotiationForOps({
      userId: request.blinkeraUser!.id,
      proposalId,
      threadId: body?.threadId ?? ''
    });
  }

  @Post(':proposalId/agreements')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Create an intermediary agreement draft for a shortlisted proposal.'
  })
  @ApiCreatedResponse({ description: 'Agreement draft created.' })
  @ApiBadRequestResponse({ description: 'Invalid transition or draft fields.' })
  @ApiNotFoundResponse({ description: 'Proposal not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform agreement:record denied.' })
  createAgreementDraft(
    @Req() request: AuthenticatedRequest,
    @Param('proposalId') proposalId: string,
    @Body() body: { title?: string; scopeSummary?: string; commercialTerms?: string }
  ) {
    return this.proposals.createAgreementDraftForOps({
      userId: request.blinkeraUser!.id,
      proposalId,
      title: body?.title ?? '',
      scopeSummary: body?.scopeSummary ?? '',
      commercialTerms: body?.commercialTerms ?? ''
    });
  }

  @Post(':proposalId/agreements/:agreementId/record')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Record an intermediary agreement draft (not an electronic signature).'
  })
  @ApiCreatedResponse({ description: 'Agreement recorded.' })
  @ApiBadRequestResponse({ description: 'Invalid agreement status transition.' })
  @ApiNotFoundResponse({ description: 'Agreement not found.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Platform agreement:record denied.' })
  recordAgreement(
    @Req() request: AuthenticatedRequest,
    @Param('agreementId') agreementId: string
  ) {
    return this.proposals.recordAgreementForOps({
      userId: request.blinkeraUser!.id,
      agreementId
    });
  }
}
