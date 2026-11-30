import { sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { categoryCatalog } from '@blinkera/domain/categories';
import { categories } from './schema';

export async function syncCategoryCatalog<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: PgDatabase<TQueryResult, TFullSchema, TSchema>): Promise<number> {
  await db
    .insert(categories)
    .values(categoryCatalog.map(({ slug, label }) => ({ slug, label })))
    .onConflictDoUpdate({
      target: categories.slug,
      set: { label: sql`excluded.label`, active: true }
    });

  return categoryCatalog.length;
}
