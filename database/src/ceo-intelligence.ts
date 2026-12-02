import { count, eq, sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { interpretCeoMetrics } from '@blinkera/ai/ceo-insights';
import { authorizePlatformAction } from './access';
import {
  agreements,
  financialLedgerEntries,
  opportunities,
  organization,
  projects,
  proposals,
  providerProfiles,
  providerReviews
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

function ratio(numerator: number, denominator: number): number | null {
  if (denominator <= 0) {
    return null;
  }
  return Number((numerator / denominator).toFixed(4));
}

function sumDecimalStrings(values: string[]): string {
  let totalCents = 0;
  for (const value of values) {
    const match = value.trim().match(/^([0-9]+)(?:\.([0-9]{1,2}))?$/);
    if (!match) {
      continue;
    }
    const whole = Number(match[1]);
    const fraction = (match[2] ?? '00').padEnd(2, '0').slice(0, 2);
    totalCents += whole * 100 + Number(fraction);
  }
  const sign = totalCents < 0 ? '-' : '';
  const abs = Math.abs(totalCents);
  const whole = Math.floor(abs / 100);
  const cents = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${cents}`;
}

/**
 * CEO Intelligence Center snapshot — real counts / recorded ledger only.
 * No fabricated GMV, conversion fantasy, or predicted revenue.
 */
export async function getCeoIntelligenceSnapshot<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [orgCounts] = await db
    .select({
      customers: sql<number>`count(*) filter (where ${organization.kind} = 'customer')`,
      providers: sql<number>`count(*) filter (where ${organization.kind} = 'provider')`,
      platform: sql<number>`count(*) filter (where ${organization.kind} = 'platform')`
    })
    .from(organization);

  const [projectCount] = await db.select({ value: count() }).from(projects);
  const [opportunityCount] = await db.select({ value: count() }).from(opportunities);
  const [publishedCount] = await db
    .select({ value: count() })
    .from(opportunities)
    .where(eq(opportunities.status, 'published'));
  const [draftOpportunityCount] = await db
    .select({ value: count() })
    .from(opportunities)
    .where(eq(opportunities.status, 'draft'));
  const [closedOpportunityCount] = await db
    .select({ value: count() })
    .from(opportunities)
    .where(eq(opportunities.status, 'closed'));
  const [cancelledOpportunityCount] = await db
    .select({ value: count() })
    .from(opportunities)
    .where(eq(opportunities.status, 'cancelled'));

  const [proposalCount] = await db.select({ value: count() }).from(proposals);
  const [submittedProposalCount] = await db
    .select({ value: count() })
    .from(proposals)
    .where(eq(proposals.status, 'submitted'));
  const [underReviewProposalCount] = await db
    .select({ value: count() })
    .from(proposals)
    .where(eq(proposals.status, 'under_review'));
  const [shortlistedProposalCount] = await db
    .select({ value: count() })
    .from(proposals)
    .where(eq(proposals.status, 'shortlisted'));
  const [draftProposalCount] = await db
    .select({ value: count() })
    .from(proposals)
    .where(eq(proposals.status, 'draft'));

  const [agreementCount] = await db.select({ value: count() }).from(agreements);
  const [recordedAgreements] = await db
    .select({ value: count() })
    .from(agreements)
    .where(eq(agreements.status, 'recorded'));
  const [listedProviders] = await db
    .select({ value: count() })
    .from(providerProfiles)
    .where(eq(providerProfiles.status, 'listed'));
  const [verifiedProviders] = await db
    .select({ value: count() })
    .from(providerProfiles)
    .where(eq(providerProfiles.verificationStatus, 'verified'));
  const [reviewCount] = await db
    .select({ value: count() })
    .from(providerReviews)
    .where(eq(providerReviews.published, true));

  const ledgerRows = await db
    .select({
      amount: financialLedgerEntries.amount,
      currency: financialLedgerEntries.currency,
      entryKind: financialLedgerEntries.entryKind
    })
    .from(financialLedgerEntries);

  const commissionRows = ledgerRows.filter((row) =>
    row.entryKind === 'provider_commission' || row.entryKind === 'customer_service_fee'
  );
  const gmvRows = ledgerRows.filter((row) => row.entryKind === 'project_value');
  const collectedRows = ledgerRows.filter((row) => row.entryKind === 'payment_receipt');
  const currencies = [...new Set(commissionRows.map((row) => row.currency))];
  const recordedCommissionByCurrency = currencies.map((currency) => ({
    currency,
    entryCount: commissionRows.filter((row) => row.currency === currency).length,
    totalAmount: sumDecimalStrings(
      commissionRows.filter((row) => row.currency === currency).map((row) => row.amount)
    )
  }));
  const gmvCurrencies = [...new Set(gmvRows.map((row) => row.currency))];
  const recordedGmvByCurrency = gmvCurrencies.map((currency) => ({
    currency,
    entryCount: gmvRows.filter((row) => row.currency === currency).length,
    totalAmount: sumDecimalStrings(
      gmvRows.filter((row) => row.currency === currency).map((row) => row.amount)
    )
  }));
  const collectedCurrencies = [...new Set(collectedRows.map((row) => row.currency))];
  const collectedByCurrency = collectedCurrencies.map((currency) => ({
    currency,
    entryCount: collectedRows.filter((row) => row.currency === currency).length,
    totalAmount: sumDecimalStrings(
      collectedRows.filter((row) => row.currency === currency).map((row) => row.amount)
    )
  }));

  const metrics = {
    customerOrganizations: Number(orgCounts?.customers ?? 0),
    providerOrganizations: Number(orgCounts?.providers ?? 0),
    platformOrganizations: Number(orgCounts?.platform ?? 0),
    projects: Number(projectCount?.value ?? 0),
    opportunities: Number(opportunityCount?.value ?? 0),
    publishedOpportunities: Number(publishedCount?.value ?? 0),
    proposals: Number(proposalCount?.value ?? 0),
    agreements: Number(agreementCount?.value ?? 0),
    recordedAgreements: Number(recordedAgreements?.value ?? 0),
    listedProviders: Number(listedProviders?.value ?? 0),
    verifiedProviders: Number(verifiedProviders?.value ?? 0),
    publishedReviews: Number(reviewCount?.value ?? 0)
  };

  const funnel = {
    publishRate: ratio(metrics.publishedOpportunities, metrics.opportunities),
    proposalCoverage: ratio(metrics.proposals, metrics.publishedOpportunities),
    shortlistRate: ratio(Number(shortlistedProposalCount?.value ?? 0), metrics.proposals),
    agreementRecordRate: ratio(metrics.recordedAgreements, metrics.agreements),
    honesty:
      'Funnel ratios are live count divisions only — not forecasts, win rates, or revenue predictions.'
  };

  const breakdowns = {
    opportunitiesByStatus: {
      draft: Number(draftOpportunityCount?.value ?? 0),
      published: metrics.publishedOpportunities,
      closed: Number(closedOpportunityCount?.value ?? 0),
      cancelled: Number(cancelledOpportunityCount?.value ?? 0)
    },
    proposalsByStatus: {
      draft: Number(draftProposalCount?.value ?? 0),
      submitted: Number(submittedProposalCount?.value ?? 0),
      underReview: Number(underReviewProposalCount?.value ?? 0),
      shortlisted: Number(shortlistedProposalCount?.value ?? 0)
    },
    providers: {
      listed: metrics.listedProviders,
      verified: metrics.verifiedProviders
    }
  };

  const ledger = {
    honesty:
      'Earned commission = provider_commission + customer_service_fee ledger rows. GMV = project_value rows only. Collected = payment_receipt rows (sandbox/provider confirmed). GMV is not platform revenue. Collected is not claimed bank settlement.',
    entryCount: commissionRows.length,
    byCurrency: recordedCommissionByCurrency,
    gmvByCurrency: recordedGmvByCurrency,
    collectedByCurrency,
    earnedVsCollectedNote:
      collectedRows.length === 0
        ? 'No payment_receipt rows yet — collected cash remains zero until verified payment events exist.'
        : 'Collected amounts come only from verified payment_receipt ledger entries.'
  };

  const insights = await interpretCeoMetrics({
    customerOrganizations: metrics.customerOrganizations,
    providerOrganizations: metrics.providerOrganizations,
    listedProviders: metrics.listedProviders,
    verifiedProviders: metrics.verifiedProviders,
    projects: metrics.projects,
    opportunities: metrics.opportunities,
    publishedOpportunities: metrics.publishedOpportunities,
    proposals: metrics.proposals,
    agreements: metrics.agreements,
    recordedAgreements: metrics.recordedAgreements,
    publishedReviews: metrics.publishedReviews
  });

  return {
    status: 'ok' as const,
    honesty:
      'These are live operational counts and recorded ledger commissions from the connected database. No GMV, win-rate, or forecast figures are invented here.',
    generatedAt: new Date().toISOString(),
    staffRole: staff.role,
    metrics,
    funnel,
    breakdowns,
    ledger,
    insights: {
      adapter: insights.adapter,
      narrative: insights.narrative,
      observations: insights.observations,
      attentionItems: insights.attentionItems,
      honesty: insights.honesty,
      fallbackReason: insights.fallbackReason,
      estimatedCostUsd: insights.estimatedCostUsd
    }
  };
}
