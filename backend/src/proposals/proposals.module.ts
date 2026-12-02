import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { OpsProposalsController } from './ops-proposals.controller.js';
import { ProposalsController } from './proposals.controller.js';
import { ProposalsService } from './proposals.service.js';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [ProposalsController, OpsProposalsController],
  providers: [ProposalsService]
})
export class ProposalsModule {}
