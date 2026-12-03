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
import { ProjectsService } from './projects.service.js';

@ApiTags('projects')
@Controller('v1/projects')
export class ProjectsController {
  constructor(@Inject(ProjectsService) private readonly projects: ProjectsService) {}

  @Get()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'List projects for the active customer organization (Nest-owned read domain).'
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or project:read denied.' })
  listProjects(
    @Req() request: AuthenticatedRequest,
    @Query('limit') limitRaw?: string
  ) {
    const parsed = Number.parseInt(limitRaw ?? '50', 10);
    const limit = Number.isFinite(parsed) ? parsed : 50;
    return this.projects.listForActiveOrganization({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      limit
    });
  }

  @Get(':projectId')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Get one project with drafts, analysis, and requirements for the active customer organization.'
  })
  @ApiNotFoundResponse({ description: 'Project not found in the active organization.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or project:read denied.' })
  getProject(
    @Req() request: AuthenticatedRequest,
    @Param('projectId') projectId: string
  ) {
    return this.projects.getForActiveOrganization({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      projectId
    });
  }

  @Post()
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Create a private project draft for the active customer organization (Nest write domain).'
  })
  @ApiCreatedResponse({ description: 'Project draft created.' })
  @ApiBadRequestResponse({ description: 'Invalid project payload.' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was presented.' })
  @ApiForbiddenResponse({ description: 'Missing active org or project:create denied.' })
  createProject(
    @Req() request: AuthenticatedRequest,
    @Body()
    body: {
      name?: string;
      objective?: string;
      budget?: string;
      deadline?: string;
    }
  ) {
    return this.projects.createForActiveOrganization({
      userId: request.blinkeraUser!.id,
      organizationId: request.blinkeraSession?.activeOrganizationId,
      name: body?.name ?? '',
      objective: body?.objective ?? '',
      budget: body?.budget,
      deadline: body?.deadline
    });
  }
}
