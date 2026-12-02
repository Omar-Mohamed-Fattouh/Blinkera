import { sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { categoryTaxonomyCatalog } from '@blinkera/domain/categories';
import { providerTypeCatalog } from '@blinkera/domain/provider-types';
import { categories, providerTypes } from './schema';

export async function syncCategoryCatalog<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: PgDatabase<TQueryResult, TFullSchema, TSchema>): Promise<number> {
  // Parents first (parent_slug null), then leaves — avoids FK failures on empty DBs.
  const parents = categoryTaxonomyCatalog.filter((row) => row.parentSlug === null);
  const leaves = categoryTaxonomyCatalog.filter((row) => row.parentSlug !== null);

  if (parents.length > 0) {
    await db
      .insert(categories)
      .values(parents.map(({ slug, label }) => ({ slug, label, parentSlug: null })))
      .onConflictDoUpdate({
        target: categories.slug,
        set: { label: sql`excluded.label`, active: true, parentSlug: null }
      });
  }

  if (leaves.length > 0) {
    await db
      .insert(categories)
      .values(leaves.map(({ slug, label, parentSlug }) => ({ slug, label, parentSlug })))
      .onConflictDoUpdate({
        target: categories.slug,
        set: {
          label: sql`excluded.label`,
          active: true,
          parentSlug: sql`excluded.parent_slug`
        }
      });
  }

  return categoryTaxonomyCatalog.length;
}

export async function syncProviderTypeCatalog<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: PgDatabase<TQueryResult, TFullSchema, TSchema>): Promise<number> {
  await db
    .insert(providerTypes)
    .values(providerTypeCatalog.map((entry) => ({
      slug: entry.slug,
      label: entry.label,
      description: entry.description,
      suggestedCategorySlugsJson: JSON.stringify(entry.suggestedCategorySlugs),
      sortOrder: entry.sortOrder,
      active: true
    })))
    .onConflictDoUpdate({
      target: providerTypes.slug,
      set: {
        label: sql`excluded.label`,
        description: sql`excluded.description`,
        suggestedCategorySlugsJson: sql`excluded.suggested_category_slugs_json`,
        sortOrder: sql`excluded.sort_order`,
        active: true
      }
    });

  return providerTypeCatalog.length;
}
