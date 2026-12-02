import { Controller, Get, Inject, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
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
}
