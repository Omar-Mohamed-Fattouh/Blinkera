import { eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { buyerProfiles, commerceTransactions, projects } from './schema';
import { count } from 'drizzle-orm';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function upsertBuyerProfile<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    displayName: string;
    industry?: string;
    location?: string;
    businessDescription?: string;
    imageUrl?: string | null;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'organization:update',
    expectedKind: 'customer'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [existing] = await db
    .select()
    .from(buyerProfiles)
    .where(eq(buyerProfiles.organizationId, input.organizationId))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(buyerProfiles)
      .set({
        displayName: input.displayName.trim().slice(0, 160),
        industry: (input.industry ?? '').slice(0, 120),
        location: (input.location ?? '').slice(0, 160),
        businessDescription: (input.businessDescription ?? '').slice(0, 2000),
        imageUrl: input.imageUrl ?? null,
        updatedAt: new Date()
      })
      .where(eq(buyerProfiles.organizationId, input.organizationId))
      .returning();
    return { status: 'ok' as const, profile: updated };
  }

  const [created] = await db
    .insert(buyerProfiles)
    .values({
      organizationId: input.organizationId,
      displayName: input.displayName.trim().slice(0, 160),
      industry: (input.industry ?? '').slice(0, 120),
      location: (input.location ?? '').slice(0, 160),
      businessDescription: (input.businessDescription ?? '').slice(0, 2000),
      imageUrl: input.imageUrl ?? null
    })
    .returning();

  return { status: 'ok' as const, profile: created };
}

export async function getBuyerProfileSummary<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'organization:read'
  });
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'project:review'
  });
  if (!membership && !staff) {
    return { status: 'forbidden' as const };
  }

  const [profile] = await db
    .select()
    .from(buyerProfiles)
    .where(eq(buyerProfiles.organizationId, input.organizationId))
    .limit(1);

  const [projectCount] = await db
    .select({ value: count() })
    .from(projects)
    .where(eq(projects.organizationId, input.organizationId));

  const [activeTx] = await db
    .select({ value: count() })
    .from(commerceTransactions)
    .where(eq(commerceTransactions.buyerOrganizationId, input.organizationId));

  return {
    status: 'ok' as const,
    profile: profile ?? null,
    projectCount: Number(projectCount?.value ?? 0),
    transactionCount: Number(activeTx?.value ?? 0)
  };
}
