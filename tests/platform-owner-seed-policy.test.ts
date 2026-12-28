import { describe, expect, it } from 'vitest';
import { assertPlatformOwnerSeedAllowed } from '../database/src/platform-owner-seed-policy';

const local = {
  nodeEnv: 'development',
  databaseUrl: 'postgresql://localhost:5433/blinkera',
  explicitEmail: false,
  explicitPassword: false,
  password: 'BlinkeraPlatform1!'
};

describe('platform owner seed policy', () => {
  it('preserves local development seeding', () => {
    expect(() => assertPlatformOwnerSeedAllowed(local)).not.toThrow();
  });

  it('requires explicit unique credentials outside local development', () => {
    for (const target of [
      { ...local, nodeEnv: 'production' },
      { ...local, databaseUrl: 'postgresql://db.example.com/blinkera' }
    ]) {
      expect(() => assertPlatformOwnerSeedAllowed(target)).toThrow();
      expect(() =>
        assertPlatformOwnerSeedAllowed({ ...target, explicitEmail: true, explicitPassword: true })
      ).toThrow();
      expect(() =>
        assertPlatformOwnerSeedAllowed({
          ...target,
          explicitEmail: true,
          explicitPassword: true,
          password: 'a-unique-test-passphrase'
        })
      ).not.toThrow();
    }
  });
});
