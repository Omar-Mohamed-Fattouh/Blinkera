import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from './schema';

const globalForDatabase = globalThis as typeof globalThis & {
  blinkeraPostgresClient?: ReturnType<typeof postgres>;
  blinkeraPostgresConnectionString?: string;
};

export function getDatabase(connectionString: string) {
  if (
    globalForDatabase.blinkeraPostgresClient &&
    globalForDatabase.blinkeraPostgresConnectionString !== connectionString
  ) {
    void globalForDatabase.blinkeraPostgresClient.end({ timeout: 5 });
    delete globalForDatabase.blinkeraPostgresClient;
    delete globalForDatabase.blinkeraPostgresConnectionString;
  }

  if (!globalForDatabase.blinkeraPostgresClient) {
    globalForDatabase.blinkeraPostgresClient = postgres(connectionString, {
      max: 10,
      prepare: false,
      idle_timeout: 20
    });
    globalForDatabase.blinkeraPostgresConnectionString = connectionString;
  }

  return drizzle(globalForDatabase.blinkeraPostgresClient, { schema });
}

export async function closeDatabase(): Promise<void> {
  const client = globalForDatabase.blinkeraPostgresClient;
  if (client) {
    await client.end({ timeout: 5 });
    delete globalForDatabase.blinkeraPostgresClient;
  }
}
