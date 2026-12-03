import { Body, Controller, Get, Inject, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse
} from '@nestjs/swagger';
import { SessionAuthGuard, type AuthenticatedRequest } from '../auth/session-auth.guard.js';
import { ProvidersService } from './providers.service.js';

@ApiTags('providers')
@Controller('v1/provider/profile')
export class ProvidersController {
  constructor(@Inject(ProvidersService) private readonly providers: ProvidersService) {}

  @Get()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Read the active provider organization profile.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active provider org or provider:read denied.' })
  getProfile(@Req() request: AuthenticatedRequest) {
    return this.providers.getProfileForActiveOrganization({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId
    });
  }

  @Post()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Save the active provider organization profile draft.' })
  @ApiOkResponse({ description: 'Profile saved as draft.' })
  @ApiBadRequestResponse({ description: 'Invalid provider profile payload.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active provider org or provider:manage denied.' })
  saveProfile(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown
  ) {
    return this.providers.saveProfileForActiveOrganization({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      body
    });
  }

  @Post('transition')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'List or unlist the active provider profile (MDB-024 side effects on delist).'
  })
  @ApiOkResponse({ description: 'Directory status updated.' })
  @ApiBadRequestResponse({ description: 'Invalid or unavailable transition.' })
  @ApiNotFoundResponse({ description: 'Provider profile missing.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active provider org or provider:manage denied.' })
  transitionProfile(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown
  ) {
    return this.providers.transitionProfileForActiveOrganization({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      body
    });
  }
}
