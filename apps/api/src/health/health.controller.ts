import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { organizationRoles } from '@blinkera/domain/authorization';
import { ApiConfigService } from '../config/api-config.service.js';

@ApiTags('health')
@Controller('health')
export class HealthController {
  // Explicit @Inject is required when running via tsx/esbuild (no emitDecoratorMetadata).
  constructor(@Inject(ApiConfigService) private readonly config: ApiConfigService) {}

  @Get()
  @ApiOperation({ summary: 'Liveness probe and configuration readiness flags.' })
  @ApiOkResponse({ description: 'API process is running.' })
  getHealth() {
    return {
      status: 'ok' as const,
      service: 'blinkera-api',
      organizationRoleModel: organizationRoles,
      readiness: {
        database: this.config.databaseStatus,
        auth: this.config.authStatus
      }
    };
  }
}
