import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { getDatabase } from '@blinkera/database';
import { organizationRoles } from '@blinkera/domain/authorization';
import { sql } from 'drizzle-orm';
import { ApiConfigService } from '../config/api-config.service.js';

@ApiTags('health')
@Controller('health')
export class HealthController {
  // Explicit @Inject is required when running via tsx/esbuild (no emitDecoratorMetadata).
  constructor(@Inject(ApiConfigService) private readonly config: ApiConfigService) {}

  @Get()
  @ApiOperation({ summary: 'Liveness probe and configuration readiness flags.' })
  @ApiOkResponse({ description: 'API process is running.' })
  async getHealth() {
    const databaseUrl = this.config.databaseUrl;
    let database: 'missing' | 'configured' | 'ok' | 'unreachable' =
      databaseUrl ? 'configured' : 'missing';

    if (databaseUrl) {
      try {
        const db = getDatabase(databaseUrl);
        await db.execute(sql`select 1`);
        database = 'ok';
      } catch {
        database = 'unreachable';
      }
    }

    const authConfigured = this.config.authStatus;
    const auth =
      authConfigured === 'configured'
        ? ('ready' as const)
        : authConfigured;

    return {
      status: 'ok' as const,
      service: 'blinkera-api',
      organizationRoleModel: organizationRoles,
      readiness: {
        database,
        auth,
        // CIP-5 / RT-19: projects + provider opportunities lists are Nest-owned; writes remain on Next BFF.
        marketplaceApi: {
          status: 'partial' as const,
          migrated: [
            'projects',
            'project-detail',
            'opportunities',
            'opportunity-detail',
            'proposals',
            'recommendations',
            'ops-overview',
            'ops-requirements',
            'negotiations',
            'negotiation-detail',
            'agreements',
            'provider-negotiation-post',
            'customer-negotiation-post',
            'ops-opportunities',
            'ops-proposals',
            'ops-proposal-evaluate',
            'ops-proposal-shortlist',
            'ops-proposal-detail',
            'ops-opportunity-detail',
            'ops-proposal-negotiation',
            'ops-negotiation-open',
            'ops-negotiation-post',
            'ops-negotiation-close',
            'ops-agreement-draft',
            'ops-agreement-record',
            'proposal-withdraw',
            'provider-profile',
            'provider-profile-save',
            'provider-profile-transition'
          ] as const,
          remaining: 'next_bff' as const
        }
      }
    };
  }
}
