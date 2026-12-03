import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { OpportunitiesController } from './opportunities.controller.js';
import { OpsOpportunitiesController } from './ops-opportunities.controller.js';
import { OpsOverviewController } from './ops-overview.controller.js';
import { OpportunitiesService } from './opportunities.service.js';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [OpportunitiesController, OpsOpportunitiesController, OpsOverviewController],
  providers: [OpportunitiesService]
})
export class OpportunitiesModule {}
