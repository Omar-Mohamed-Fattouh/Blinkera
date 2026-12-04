import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgresql://blinkera:blinkera_local_dev@127.0.0.1:5432/blinkera'
  },
  strict: true,
  verbose: true
});
