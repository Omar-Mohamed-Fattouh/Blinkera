import { and, asc, desc, eq, gte, isNull, lte, or } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  calculateProviderCommission,
  normalizeMoneyAmount,
  type CommissionPolicyKind
} from '@blinkera/domain/commerce';
import { authorizePlatformAction } from './access';
import {
  agreements,
  commissionPolicies,
  financialLedgerEntries,
  opportunities,
  proposals,
  proposalVersions
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function createCommissionPolicyForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    name: string;
    kind: CommissionPolicyKind;
    percentageRate?: string;
    fixedAmount?: string;
    minimumFee?: string;
    maximumFee?: string;
    currency: string;
    categorySlug?: string | null;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const name = input.name.trim();
  if (name.length < 3 || !/^[A-Z]{3}$/.test(input.currency)) {
    return { status: 'invalid' as const };
  }

  if (input.kind === 'percentage') {
    if (!input.percentageRate || !normalizeMoneyAmount(input.percentageRate)) {
      return { status: 'invalid' as const };
    }
  } else if (!input.fixedAmount || !normalizeMoneyAmount(input.fixedAmount)) {
    return { status: 'invalid' as const };
  }

  const [created] = await db.insert(commissionPolicies).values({
    name,
    kind: input.kind,
    percentageRate: input.kind === 'percentage' ? normalizeMoneyAmount(input.percentageRate!) : null,
    fixedAmount: input.kind === 'fixed' ? normalizeMoneyAmount(input.fixedAmount!) : null,
    minimumFee: input.minimumFee ? normalizeMoneyAmount(input.minimumFee) : null,
    maximumFee: input.maximumFee ? normalizeMoneyAmount(input.maximumFee) : null,
    currency: input.currency,
    categorySlug: input.categorySlug || null,
    createdByUserId: input.userId
  }).returning();

  return { status: 'created' as const, policy: created };
}

export async function listCommissionPoliciesForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit: number }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select()
    .from(commissionPolicies)
    .orderBy(desc(commissionPolicies.effectiveFrom))
    .limit(input.limit);

  return { status: 'ok' as const, rows };
}

export async function postCommissionLedgerForAgreement<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; agreementId: string; policyId?: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  return db.transaction(async (transaction) => {
    const [agreement] = await transaction
      .select({
        id: agreements.id,
        status: agreements.status,
        proposalId: agreements.proposalId,
        categorySlug: opportunities.categorySlug
      })
      .from(agreements)
      .innerJoin(proposals, eq(proposals.id, agreements.proposalId))
      .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
      .where(eq(agreements.id, input.agreementId))
      .limit(1);

    if (!agreement) {
      return { status: 'not_found' as const };
    }
    if (agreement.status !== 'recorded') {
      return { status: 'invalid_transition' as const };
    }

    const [existing] = await transaction
      .select({ id: financialLedgerEntries.id })
      .from(financialLedgerEntries)
      .where(and(
        eq(financialLedgerEntries.agreementId, agreement.id),
        eq(financialLedgerEntries.entryKind, 'provider_commission')
      ))
      .limit(1);
    if (existing) {
      return { status: 'conflict' as const };
    }

    const [version] = await transaction
      .select({
        priceAmount: proposalVersions.priceAmount,
        currency: proposalVersions.currency,
        currentVersion: proposals.currentVersion,
        versionNumber: proposalVersions.versionNumber
      })
      .from(proposals)
      .innerJoin(proposalVersions, and(
        eq(proposalVersions.proposalId, proposals.id),
        eq(proposalVersions.versionNumber, proposals.currentVersion)
      ))
      .where(eq(proposals.id, agreement.proposalId))
      .limit(1);
    if (!version) {
      return { status: 'not_found' as const };
    }

    let policy = null as typeof commissionPolicies.$inferSelect | null;
    if (input.policyId) {
      const [selected] = await transaction
        .select()
        .from(commissionPolicies)
        .where(eq(commissionPolicies.id, input.policyId))
        .limit(1);
      policy = selected ?? null;
    } else {
      const now = new Date();
      const effective = and(
        lte(commissionPolicies.effectiveFrom, now),
        or(isNull(commissionPolicies.effectiveTo), gte(commissionPolicies.effectiveTo, now))
      );
      if (agreement.categorySlug) {
        const [categoryPolicy] = await transaction
          .select()
          .from(commissionPolicies)
          .where(and(eq(commissionPolicies.categorySlug, agreement.categorySlug), effective))
          .orderBy(desc(commissionPolicies.effectiveFrom))
          .limit(1);
        policy = categoryPolicy ?? null;
      }
      if (!policy) {
        const [defaultPolicy] = await transaction
          .select()
          .from(commissionPolicies)
          .where(and(isNull(commissionPolicies.categorySlug), effective))
          .orderBy(desc(commissionPolicies.effectiveFrom))
          .limit(1);
        policy = defaultPolicy ?? null;
      }
    }

    if (!policy) {
      return { status: 'missing_policy' as const };
    }
    if (policy.currency !== version.currency) {
      return { status: 'currency_mismatch' as const };
    }

    const calculation = calculateProviderCommission(version.priceAmount, {
      kind: policy.kind as CommissionPolicyKind,
      percentageRate: policy.percentageRate ?? undefined,
      fixedAmount: policy.fixedAmount ?? undefined,
      minimumFee: policy.minimumFee,
      maximumFee: policy.maximumFee,
      currency: policy.currency
    });
    if ('status' in calculation) {
      return { status: 'invalid' as const, reason: calculation.reason };
    }

    await transaction.insert(financialLedgerEntries).values([
      {
        agreementId: agreement.id,
        policyId: policy.id,
        entryKind: 'project_value',
        amount: calculation.projectValue,
        currency: calculation.currency,
        memo: 'Recorded project commercial value. Not a payment confirmation.',
        createdByUserId: input.userId
      },
      {
        agreementId: agreement.id,
        policyId: policy.id,
        entryKind: 'provider_commission',
        amount: calculation.commissionAmount,
        currency: calculation.currency,
        memo: `Blinkera commission (${calculation.appliedRateOrFixed}). Not collected via payment adapter.`,
        createdByUserId: input.userId
      },
      {
        agreementId: agreement.id,
        policyId: policy.id,
        entryKind: 'provider_net',
        amount: calculation.providerNetAmount,
        currency: calculation.currency,
        memo: 'Provider net before other costs. Not a settlement or payout.',
        createdByUserId: input.userId
      }
    ]);

    return {
      status: 'posted' as const,
      commissionAmount: calculation.commissionAmount,
      providerNetAmount: calculation.providerNetAmount,
      currency: calculation.currency
    };
  });
}

export async function listLedgerForAgreementOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; agreementId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select()
    .from(financialLedgerEntries)
    .where(eq(financialLedgerEntries.agreementId, input.agreementId))
    .orderBy(asc(financialLedgerEntries.createdAt));

  return { status: 'ok' as const, rows };
}
