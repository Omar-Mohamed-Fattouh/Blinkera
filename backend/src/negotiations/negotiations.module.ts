import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { AgreementsController } from './agreements.controller.js';
import { NegotiationsController } from './negotiations.controller.js';
import { NegotiationsService } from './negotiations.service.js';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [NegotiationsController, AgreementsController],
  providers: [NegotiationsService]
})
export class NegotiationsModule {}
