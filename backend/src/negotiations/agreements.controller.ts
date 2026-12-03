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
import { NegotiationsService } from './negotiations.service.js';

@ApiTags('agreements')
@Controller('v1/agreements')
export class AgreementsController {
  constructor(@Inject(NegotiationsService) private readonly negotiations: NegotiationsService) {}

  @Get()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'List recorded/draft agreements for the active customer organization.' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or agreement:read denied.' })
  list(
    @Req() request: AuthenticatedRequest,
    @Query('limit') limitRaw?: string
  ) {
    const parsed = Number.parseInt(limitRaw ?? '50', 10);
    return this.negotiations.listAgreementsForActiveCustomer({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      limit: Number.isFinite(parsed) ? parsed : 50
    });
  }
}
