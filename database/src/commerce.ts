import { and, asc, desc, eq, gte, isNull, lte, or } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  calculateCustomerServiceFee,
  calculateProviderCommission,
  DEMO_PROGRESSIVE_EGP_TIERS,
  normalizeMoneyAmount,
  previewPlatformTake,
  validateProgressiveTierSchedule,
  type CommissionPolicyKind,
  type CommissionPolicyParty,
  type CommissionTier,
  type LedgerEntryKind
} from '@blinkera/domain/commerce';
import { authorizePlatformAction } from './access';
import {
  agreements,
  commissionCalculations,
  commissionOverrides,
  commissionPolicies,
  commissionPolicyVersions,
  financialLedgerEntries,
  opportunities,
  proposals,
  proposalVersions
} from './schema';

const DEFAULT_PROVIDER_POLICY_NAME = 'Default provider commission 5%';
const DEFAULT_CUSTOMER_POLICY_NAME = 'Default buyer managed-service 1.5%';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

async function resolveEffectivePolicy<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    party: CommissionPolicyParty;
    categorySlug: string | null;
    policyId?: string;
  }
) {
  if (input.policyId) {
    const [selected] = await db
      .select()
      .from(commissionPolicies)
      .where(and(
        eq(commissionPolicies.id, input.policyId),
        eq(commissionPolicies.party, input.party)
      ))
      .limit(1);
    return selected ?? null;
  }

  const now = new Date();
  const effective = and(
    eq(commissionPolicies.party, input.party),
    lte(commissionPolicies.effectiveFrom, now),
    or(isNull(commissionPolicies.effectiveTo), gte(commissionPolicies.effectiveTo, now))
  );

  if (input.categorySlug) {
    const [categoryPolicy] = await db
      .select()
      .from(commissionPolicies)
      .where(and(eq(commissionPolicies.categorySlug, input.categorySlug), effective))
      .orderBy(desc(commissionPolicies.effectiveFrom))
      .limit(1);
    if (categoryPolicy) {
      return categoryPolicy;
    }
  }

  const [defaultPolicy] = await db
    .select()
    .from(commissionPolicies)
    .where(and(isNull(commissionPolicies.categorySlug), effective))
    .orderBy(desc(commissionPolicies.effectiveFrom))
    .limit(1);
  return defaultPolicy ?? null;
}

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
    party?: CommissionPolicyParty;
    percentageRate?: string;
    fixedAmount?: string;
    minimumFee?: string;
    maximumFee?: string;
    currency: string;
    categorySlug?: string | null;
    tiers?: CommissionTier[];
    notes?: string;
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
  const party = input.party === 'customer' ? 'customer' : 'provider';
  if (name.length < 3 || !/^[A-Z]{3}$/.test(input.currency)) {
    return { status: 'invalid' as const };
  }

  const flatKinds = new Set(['percentage', 'FLAT_PERCENTAGE', 'NEGOTIATED_RATE', 'HYBRID']);
  const fixedKinds = new Set(['fixed', 'FIXED_FEE']);
  if (input.kind === 'PROGRESSIVE_TIERS') {
    if (!input.tiers?.length) {
      return { status: 'invalid' as const };
    }
    const tierCheck = validateProgressiveTierSchedule(input.tiers);
    if (tierCheck.status === 'invalid') {
      return { status: 'invalid' as const, reason: tierCheck.reason };
    }
  } else if (flatKinds.has(input.kind)) {
    if (!input.percentageRate || !normalizeMoneyAmount(input.percentageRate)) {
      return { status: 'invalid' as const };
    }
  } else if (fixedKinds.has(input.kind)) {
    if (!input.fixedAmount || !normalizeMoneyAmount(input.fixedAmount)) {
      return { status: 'invalid' as const };
    }
  } else {
    return { status: 'invalid' as const };
  }

  const [created] = await db.insert(commissionPolicies).values({
    name,
    kind: input.kind,
    party,
    percentageRate: flatKinds.has(input.kind) ? normalizeMoneyAmount(input.percentageRate!) : null,
    fixedAmount:
      fixedKinds.has(input.kind) || input.kind === 'HYBRID'
        ? normalizeMoneyAmount(input.fixedAmount ?? '')
        : null,
    minimumFee: input.minimumFee ? normalizeMoneyAmount(input.minimumFee) : null,
    maximumFee: input.maximumFee ? normalizeMoneyAmount(input.maximumFee) : null,
    currency: input.currency,
    categorySlug: input.categorySlug || null,
    createdByUserId: input.userId
  }).returning();

  if (created) {
    await db.insert(commissionPolicyVersions).values({
      policyId: created.id,
      versionNumber: 1,
      kind: input.kind,
      percentageRate: created.percentageRate,
      fixedAmount: created.fixedAmount,
      minimumFee: created.minimumFee,
      maximumFee: created.maximumFee,
      currency: created.currency,
      tiersJson: JSON.stringify(input.tiers ?? []),
      notes: input.notes ?? '',
      createdByUserId: input.userId
    });
  }

  return { status: 'created' as const, policy: created };
}

export async function ensureDemoProgressiveCommissionPolicy<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string }
) {
  const name = 'Demo progressive provider commission (EGP experimental)';
  const [existing] = await db
    .select()
    .from(commissionPolicies)
    .where(eq(commissionPolicies.name, name))
    .limit(1);
  if (existing) {
    return { status: 'exists' as const, policy: existing };
  }

  return createCommissionPolicyForOps(db, {
    userId: input.userId,
    name,
    kind: 'PROGRESSIVE_TIERS',
    party: 'provider',
    currency: 'EGP',
    tiers: DEMO_PROGRESSIVE_EGP_TIERS,
    notes: 'Experimental progressive tiers — not legal terms.'
  });
}

export async function createCommissionOverrideForFinance<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    policyId: string;
    agreementId?: string | null;
    kind: CommissionPolicyKind;
    percentageRate?: string;
    fixedAmount?: string;
    reason: string;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }
  if (!input.reason.trim()) {
    return { status: 'invalid' as const };
  }

  const [created] = await db
    .insert(commissionOverrides)
    .values({
      policyId: input.policyId,
      agreementId: input.agreementId ?? null,
      kind: input.kind,
      percentageRate: input.percentageRate ? normalizeMoneyAmount(input.percentageRate) : null,
      fixedAmount: input.fixedAmount ? normalizeMoneyAmount(input.fixedAmount) : null,
      reason: input.reason.trim(),
      status: 'pending',
      requestedByUserId: input.userId,
      approvedByUserId: null
    })
    .returning();

  return { status: 'created' as const, override: created };
}

export async function listCommissionOverridesForFinance<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit?: number }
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
    .from(commissionOverrides)
    .orderBy(desc(commissionOverrides.createdAt))
    .limit(input.limit ?? 50);

  return { status: 'ok' as const, rows };
}

export async function decideCommissionOverrideForFinance<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; overrideId: string; decision: 'approved' | 'rejected' }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [existing] = await db
    .select()
    .from(commissionOverrides)
    .where(eq(commissionOverrides.id, input.overrideId))
    .limit(1);
  if (!existing) {
    return { status: 'not_found' as const };
  }
  if (existing.status !== 'pending') {
    return { status: 'invalid' as const, reason: 'Override is not pending.' };
  }
  if (existing.requestedByUserId === input.userId) {
    return { status: 'invalid' as const, reason: 'Requester cannot approve their own override.' };
  }

  const [updated] = await db
    .update(commissionOverrides)
    .set({
      status: input.decision,
      approvedByUserId: input.decision === 'approved' ? input.userId : null
    })
    .where(eq(commissionOverrides.id, input.overrideId))
    .returning();

  return { status: 'ok' as const, override: updated };
}

export async function snapshotCommissionCalculation<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    agreementId?: string | null;
    commerceTransactionId?: string | null;
    policyId?: string | null;
    policyVersionId?: string | null;
    overrideId?: string | null;
    party: CommissionPolicyParty;
    projectValue: string;
    currency: string;
    kind: CommissionPolicyKind;
    percentageRate?: string;
    fixedAmount?: string;
    tiers?: CommissionTier[];
    minimumFee?: string | null;
    maximumFee?: string | null;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const calc = calculateProviderCommission(input.projectValue, {
    kind: input.kind,
    percentageRate: input.percentageRate,
    fixedAmount: input.fixedAmount,
    minimumFee: input.minimumFee,
    maximumFee: input.maximumFee,
    currency: input.currency,
    tiers: input.tiers
  });
  if ('status' in calc) {
    return { status: 'invalid' as const, reason: calc.reason };
  }

  const [row] = await db
    .insert(commissionCalculations)
    .values({
      agreementId: input.agreementId ?? null,
      commerceTransactionId: input.commerceTransactionId ?? null,
      policyId: input.policyId ?? null,
      policyVersionId: input.policyVersionId ?? null,
      overrideId: input.overrideId ?? null,
      party: input.party,
      projectValue: calc.projectValue,
      commissionAmount: calc.commissionAmount,
      providerNetAmount: calc.providerNetAmount,
      currency: calc.currency,
      breakdownJson: JSON.stringify(calc),
      createdByUserId: input.userId
    })
    .returning();

  return { status: 'ok' as const, calculation: row, breakdown: calc };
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

export async function getCommissionPolicyDetailForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; policyId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [policy] = await db
    .select()
    .from(commissionPolicies)
    .where(eq(commissionPolicies.id, input.policyId))
    .limit(1);
  if (!policy) {
    return { status: 'not_found' as const };
  }

  const versions = await db
    .select()
    .from(commissionPolicyVersions)
    .where(eq(commissionPolicyVersions.policyId, policy.id))
    .orderBy(desc(commissionPolicyVersions.versionNumber));

  return { status: 'ok' as const, policy, versions };
}

export async function createCommissionPolicyVersionForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    policyId: string;
    kind?: CommissionPolicyKind;
    percentageRate?: string;
    fixedAmount?: string;
    minimumFee?: string | null;
    maximumFee?: string | null;
    currency?: string;
    tiers?: CommissionTier[];
    notes?: string;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [policy] = await db
    .select()
    .from(commissionPolicies)
    .where(eq(commissionPolicies.id, input.policyId))
    .limit(1);
  if (!policy) {
    return { status: 'not_found' as const };
  }

  const kind = input.kind ?? (policy.kind as CommissionPolicyKind);
  const currency = (input.currency ?? policy.currency).toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    return { status: 'invalid' as const, reason: 'Currency must be a 3-letter ISO code.' };
  }

  let tiersJson = '[]';
  let percentageRate: string | null = policy.percentageRate;
  let fixedAmount: string | null = policy.fixedAmount;

  if (kind === 'PROGRESSIVE_TIERS') {
    if (!input.tiers?.length) {
      return { status: 'invalid' as const, reason: 'Progressive versions require tiers.' };
    }
    const tierCheck = validateProgressiveTierSchedule(input.tiers);
    if (tierCheck.status === 'invalid') {
      return { status: 'invalid' as const, reason: tierCheck.reason };
    }
    tiersJson = JSON.stringify(input.tiers);
    percentageRate = null;
    fixedAmount = null;
  } else if (kind === 'fixed' || kind === 'FIXED_FEE') {
    const normalized = input.fixedAmount ? normalizeMoneyAmount(input.fixedAmount) : null;
    if (!normalized) {
      return { status: 'invalid' as const, reason: 'Fixed fee amount is required.' };
    }
    fixedAmount = normalized;
    percentageRate = null;
  } else {
    const normalized = input.percentageRate ? normalizeMoneyAmount(input.percentageRate) : null;
    if (!normalized) {
      return { status: 'invalid' as const, reason: 'Percentage rate is required.' };
    }
    percentageRate = normalized;
    if (kind === 'HYBRID' && input.fixedAmount) {
      fixedAmount = normalizeMoneyAmount(input.fixedAmount);
    }
  }

  const [latest] = await db
    .select({ versionNumber: commissionPolicyVersions.versionNumber })
    .from(commissionPolicyVersions)
    .where(eq(commissionPolicyVersions.policyId, policy.id))
    .orderBy(desc(commissionPolicyVersions.versionNumber))
    .limit(1);
  const nextVersion = (latest?.versionNumber ?? 0) + 1;

  const minimumFee = input.minimumFee
    ? normalizeMoneyAmount(input.minimumFee)
    : policy.minimumFee;
  const maximumFee = input.maximumFee
    ? normalizeMoneyAmount(input.maximumFee)
    : policy.maximumFee;

  const [version] = await db
    .insert(commissionPolicyVersions)
    .values({
      policyId: policy.id,
      versionNumber: nextVersion,
      kind,
      percentageRate,
      fixedAmount,
      minimumFee,
      maximumFee,
      currency,
      tiersJson,
      notes: (input.notes ?? '').trim().slice(0, 1000),
      createdByUserId: input.userId
    })
    .returning();

  // Keep the live policy row aligned with the newest immutable version.
  await db
    .update(commissionPolicies)
    .set({
      kind,
      percentageRate,
      fixedAmount,
      minimumFee,
      maximumFee,
      currency
    })
    .where(eq(commissionPolicies.id, policy.id));

  return { status: 'created' as const, version, policyId: policy.id };
}

export async function postCommissionLedgerForAgreement<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    agreementId: string;
    policyId?: string;
    customerPolicyId?: string;
  }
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
        currency: proposalVersions.currency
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

    const providerPolicy = await resolveEffectivePolicy(transaction, {
      party: 'provider',
      categorySlug: agreement.categorySlug,
      policyId: input.policyId
    });
    if (!providerPolicy) {
      return { status: 'missing_policy' as const };
    }
    if (providerPolicy.currency !== version.currency) {
      return { status: 'currency_mismatch' as const };
    }

    const calculation = calculateProviderCommission(version.priceAmount, {
      kind: providerPolicy.kind as CommissionPolicyKind,
      percentageRate: providerPolicy.percentageRate ?? undefined,
      fixedAmount: providerPolicy.fixedAmount ?? undefined,
      minimumFee: providerPolicy.minimumFee,
      maximumFee: providerPolicy.maximumFee,
      currency: providerPolicy.currency
    });
    if ('status' in calculation) {
      return { status: 'invalid' as const, reason: calculation.reason };
    }

    const customerPolicy = await resolveEffectivePolicy(transaction, {
      party: 'customer',
      categorySlug: agreement.categorySlug,
      policyId: input.customerPolicyId
    });

    let customerFeeAmount: string | null = null;
    if (customerPolicy) {
      if (customerPolicy.currency !== version.currency) {
        return { status: 'currency_mismatch' as const };
      }
      const customerFee = calculateCustomerServiceFee(version.priceAmount, {
        kind: customerPolicy.kind as CommissionPolicyKind,
        percentageRate: customerPolicy.percentageRate ?? undefined,
        fixedAmount: customerPolicy.fixedAmount ?? undefined,
        minimumFee: customerPolicy.minimumFee,
        maximumFee: customerPolicy.maximumFee,
        currency: customerPolicy.currency
      });
      if ('status' in customerFee) {
        return { status: 'invalid' as const, reason: customerFee.reason };
      }
      customerFeeAmount = customerFee.feeAmount;
    }

    const entries: Array<{
      agreementId: string;
      policyId: string;
      entryKind: LedgerEntryKind;
      amount: string;
      currency: string;
      memo: string;
      createdByUserId: string;
    }> = [
      {
        agreementId: agreement.id,
        policyId: providerPolicy.id,
        entryKind: 'project_value',
        amount: calculation.projectValue,
        currency: calculation.currency,
        memo: 'Recorded project commercial value. Not a payment confirmation.',
        createdByUserId: input.userId
      },
      {
        agreementId: agreement.id,
        policyId: providerPolicy.id,
        entryKind: 'provider_commission',
        amount: calculation.commissionAmount,
        currency: calculation.currency,
        memo: `Provider-side Blinkera commission (${calculation.appliedRateOrFixed}). Not collected via payment adapter.`,
        createdByUserId: input.userId
      },
      {
        agreementId: agreement.id,
        policyId: providerPolicy.id,
        entryKind: 'provider_net',
        amount: calculation.providerNetAmount,
        currency: calculation.currency,
        memo: 'Provider net before other costs. Not a settlement or payout.',
        createdByUserId: input.userId
      }
    ];

    if (customerPolicy && customerFeeAmount) {
      entries.push({
        agreementId: agreement.id,
        policyId: customerPolicy.id,
        entryKind: 'customer_service_fee',
        amount: customerFeeAmount,
        currency: calculation.currency,
        memo: 'Buyer managed-service / success fee. Additive platform revenue. Not payment success.',
        createdByUserId: input.userId
      });
    }

    await transaction.insert(financialLedgerEntries).values(entries);

    return {
      status: 'posted' as const,
      commissionAmount: calculation.commissionAmount,
      providerNetAmount: calculation.providerNetAmount,
      customerServiceFee: customerFeeAmount,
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

/**
 * Idempotent seed for baseline party-aware fees.
 * Provider 5% commission + buyer 1.5% managed-service. Not payment capture.
 */
export async function ensureDefaultCommissionPolicies<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { createdByUserId: string; currency?: string }
) {
  const currency = (input.currency ?? 'EGP').toUpperCase();
  const created: string[] = [];

  const [existingProvider] = await db
    .select({ id: commissionPolicies.id })
    .from(commissionPolicies)
    .where(and(
      eq(commissionPolicies.party, 'provider'),
      eq(commissionPolicies.name, DEFAULT_PROVIDER_POLICY_NAME),
      isNull(commissionPolicies.categorySlug)
    ))
    .limit(1);
  if (!existingProvider) {
    await db.insert(commissionPolicies).values({
      name: DEFAULT_PROVIDER_POLICY_NAME,
      kind: 'percentage',
      party: 'provider',
      percentageRate: '5.00',
      currency,
      categorySlug: null,
      createdByUserId: input.createdByUserId
    });
    created.push('provider');
  }

  const [existingCustomer] = await db
    .select({ id: commissionPolicies.id })
    .from(commissionPolicies)
    .where(and(
      eq(commissionPolicies.party, 'customer'),
      eq(commissionPolicies.name, DEFAULT_CUSTOMER_POLICY_NAME),
      isNull(commissionPolicies.categorySlug)
    ))
    .limit(1);
  if (!existingCustomer) {
    await db.insert(commissionPolicies).values({
      name: DEFAULT_CUSTOMER_POLICY_NAME,
      kind: 'percentage',
      party: 'customer',
      percentageRate: '1.50',
      currency,
      categorySlug: null,
      createdByUserId: input.createdByUserId
    });
    created.push('customer');
  }

  return { status: 'ok' as const, created };
}

/** Honesty preview before posting ledger rows. Does not write money movement. */
export async function previewCommissionForAgreementOps<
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

  const [agreement] = await db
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

  const [version] = await db
    .select({
      priceAmount: proposalVersions.priceAmount,
      currency: proposalVersions.currency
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

  const providerPolicy = await resolveEffectivePolicy(db, {
    party: 'provider',
    categorySlug: agreement.categorySlug
  });
  const customerPolicy = await resolveEffectivePolicy(db, {
    party: 'customer',
    categorySlug: agreement.categorySlug
  });

  if (!providerPolicy) {
    return {
      status: 'missing_policy' as const,
      projectValue: version.priceAmount,
      currency: version.currency
    };
  }

  const preview = previewPlatformTake({
    projectValue: version.priceAmount,
    providerPolicy: {
      kind: providerPolicy.kind as CommissionPolicyKind,
      percentageRate: providerPolicy.percentageRate ?? undefined,
      fixedAmount: providerPolicy.fixedAmount ?? undefined,
      minimumFee: providerPolicy.minimumFee,
      maximumFee: providerPolicy.maximumFee,
      currency: providerPolicy.currency
    },
    customerPolicy: customerPolicy
      ? {
          kind: customerPolicy.kind as CommissionPolicyKind,
          percentageRate: customerPolicy.percentageRate ?? undefined,
          fixedAmount: customerPolicy.fixedAmount ?? undefined,
          minimumFee: customerPolicy.minimumFee,
          maximumFee: customerPolicy.maximumFee,
          currency: customerPolicy.currency
        }
      : null
  });

  if (preview.status !== 'ok') {
    return { status: 'invalid' as const, reason: preview.reason ?? 'Preview failed.' };
  }

  return {
    status: 'ok' as const,
    agreementStatus: agreement.status,
    projectValue: version.priceAmount,
    currency: preview.currency,
    providerCommission: preview.providerCommission,
    providerNet: preview.providerNet,
    customerFee: preview.customerFee,
    platformTotal: preview.platformTotal,
    providerPolicyName: providerPolicy.name,
    customerPolicyName: customerPolicy?.name ?? null,
    notes: preview.notes
  };
}
