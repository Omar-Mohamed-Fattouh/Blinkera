import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { ConfigModule } from './config/config.module.js';
import { HealthModule } from './health/health.module.js';
import { MeModule } from './me/me.module.js';
import { OpportunitiesModule } from './opportunities/opportunities.module.js';
import { ProjectsModule } from './projects/projects.module.js';
import { ProposalsModule } from './proposals/proposals.module.js';

@Module({
  imports: [
    ConfigModule,
    AuthModule,
    HealthModule,
    MeModule,
    ProjectsModule,
    OpportunitiesModule,
    ProposalsModule
  ]
})
export class AppModule {}


