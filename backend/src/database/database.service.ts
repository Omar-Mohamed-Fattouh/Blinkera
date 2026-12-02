import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { getDatabase } from '@blinkera/database';
import { ApiConfigService } from '../config/api-config.service.js';

@Injectable()
export class DatabaseService {
  constructor(@Inject(ApiConfigService) private readonly config: ApiConfigService) {}

  getDb() {
    const databaseUrl = this.config.databaseUrl;
    if (!databaseUrl) {
      throw new ServiceUnavailableException('Database is not configured in this environment.');
    }
    return getDatabase(databaseUrl);
  }
}
