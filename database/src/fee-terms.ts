import { desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { authorizeOrganizationAction } from './access';
import { agreements, feeTermAcceptances } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function acceptFeeTermsForAgreement<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    agreementId: string;
    feeSummary: string;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'finance:self:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const summary = input.feeSummary.trim();
  if (!summary || summary.length > 2000) {
    return { status: 'invalid' as const };
  }

  const [agreement] = await db
    .select()
    .from(agreements)
    .where(eq(agreements.id, input.agreementId))
    .limit(1);
  if (!agreement) {
    return { status: 'not_found' as const };
  }

  const [row] = await db
    .insert(feeTermAcceptances)
    .values({
      agreementId: input.agreementId,
      organizationId: input.organizationId,
      userId: input.userId,
      feeSummary: summary
    })
    .returning();

  return { status: 'ok' as const, acceptance: row };
}

export async function listFeeTermAcceptancesForAgreement<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; agreementId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'finance:self:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select()
    .from(feeTermAcceptances)
    .where(eq(feeTermAcceptances.agreementId, input.agreementId))
    .orderBy(desc(feeTermAcceptances.acceptedAt));

  return { status: 'ok' as const, rows };
}
