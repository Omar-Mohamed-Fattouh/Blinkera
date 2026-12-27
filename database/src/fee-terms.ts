import { and, desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { authorizeOrganizationAction } from './access';
import { agreements, feeTermAcceptances, opportunities, projects, proposals } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

async function findPartyAgreement<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  agreementId: string,
  organizationId: string
) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(agreementId)) {
    return null;
  }
  const [agreement] = await db
    .select({
      id: agreements.id,
      status: agreements.status,
      buyerOrganizationId: projects.organizationId,
      providerOrganizationId: proposals.providerOrganizationId
    })
    .from(agreements)
    .innerJoin(proposals, eq(proposals.id, agreements.proposalId))
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(eq(agreements.id, agreementId))
    .limit(1);
  if (
    !agreement ||
    (agreement.buyerOrganizationId !== organizationId &&
      agreement.providerOrganizationId !== organizationId)
  ) {
    return null;
  }
  return agreement;
}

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
    permission: 'agreement:manage',
    expectedKind: ['customer', 'provider']
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const summary = input.feeSummary.trim();
  if (!summary || summary.length > 2000) {
    return { status: 'invalid' as const };
  }

  const agreement = await findPartyAgreement(db, input.agreementId, input.organizationId);
  if (!agreement) {
    return { status: 'not_found' as const };
  }
  if (agreement.status === 'cancelled') {
    return { status: 'invalid' as const };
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

  const agreement = await findPartyAgreement(db, input.agreementId, input.organizationId);
  if (!agreement) {
    return { status: 'not_found' as const };
  }

  // Buyer and provider fees are separate; each party sees only its own fee terms.
  const rows = await db
    .select()
    .from(feeTermAcceptances)
    .where(and(
      eq(feeTermAcceptances.agreementId, input.agreementId),
      eq(feeTermAcceptances.organizationId, input.organizationId)
    ))
    .orderBy(desc(feeTermAcceptances.acceptedAt));

  return { status: 'ok' as const, rows };
}
