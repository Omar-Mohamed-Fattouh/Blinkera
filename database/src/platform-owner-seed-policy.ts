const LOCAL_OWNER_PASSWORD = 'BlinkeraPlatform1!';

export function assertPlatformOwnerSeedAllowed(input: {
  nodeEnv: string | undefined;
  databaseUrl: string;
  explicitEmail: boolean;
  explicitPassword: boolean;
  password: string;
}): void {
  let localDatabase = false;
  try {
    const host = new URL(input.databaseUrl).hostname.toLowerCase();
    localDatabase = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(host);
  } catch {
    localDatabase = false;
  }
  if (input.nodeEnv === 'production' || !localDatabase) {
    if (!input.explicitEmail || !input.explicitPassword) {
      throw new Error(
        'Seeding a platform owner outside a local development database requires an explicit owner email and PLATFORM_OWNER_PASSWORD.'
      );
    }
    if (input.password === LOCAL_OWNER_PASSWORD) {
      throw new Error('The local development owner password cannot be used for this database.');
    }
  }
  if (input.password.length < 12 || input.password.length > 128) {
    throw new Error('PLATFORM_OWNER_PASSWORD must be between 12 and 128 characters.');
  }
}
