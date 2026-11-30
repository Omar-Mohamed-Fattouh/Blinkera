import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { SessionAuthGuard, type AuthenticatedRequest } from '../auth/session-auth.guard.js';

@ApiTags('identity')
@Controller('v1/me')
export class MeController {
  @Get()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Return the Better Auth session user resolved on the server.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  getMe(@Req() request: AuthenticatedRequest) {
    return {
      user: request.blinkeraUser,
      session: {
        id: request.blinkeraSession?.id,
        activeOrganizationId: request.blinkeraSession?.activeOrganizationId ?? null
      }
    };
  }
}
