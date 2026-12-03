import { Injectable } from '@nestjs/common';
import { readApiRuntimeEnvironment, type ApiEnvironment } from '@blinkera/config/env';

@Injectable()
export class ApiConfigService {
  private readonly runtime = readApiRuntimeEnvironment(process.env);

  get api(): ApiEnvironment {
    return this.runtime.api;
  }

  get databaseStatus() {
    return this.runtime.database.status;
  }

  get authStatus() {
    return this.runtime.auth.status;
  }

  get databaseUrl() {
    if (this.runtime.database.status !== 'configured') {
      return null;
    }
    return this.runtime.database.values.DATABASE_URL;
  }

  get authValues() {
    if (this.runtime.auth.status !== 'configured') {
      return null;
    }
    return this.runtime.auth.values;
  }
}
