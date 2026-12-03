import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { OpsRequirementsController } from './ops-requirements.controller.js';
import { RequirementsService } from './requirements.service.js';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [OpsRequirementsController],
  providers: [RequirementsService]
})
export class RequirementsModule {}
