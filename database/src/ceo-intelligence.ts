import { and, count, eq, gte, lt, sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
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
import { isSyntheticOrganizationSql } from './synthetic';

/** Insights payload produced by @blinkera/ai before attachment to the CEO snapshot. */
export type CeoInsightsDraft = {
  adapter: 'deterministic_dev' | 'openai' | 'gemini';
  narrative: string;
  observations: string[];
  attentionItems: string[];
  honesty: string;
  fallbackReason?: string | null;
  estimatedCostUsd?: string | null;
};

function countsOnlyInsightsStub(): CeoInsightsDraft {
  return {
    adapter: 'deterministic_dev',
    narrative:
      'Interpretive summary of live operational counts only. No GMV, conversion rates, or forecasts were computed because ledger commerce metrics for those claims are not wired here.',
    observations: [
      'Counts-only snapshot; richer commentary is attached at the web/Nest AI orchestration boundary.'
    ],
    attentionItems: ['No automated attention flags from these counts alone.'],
    honesty:
      'CEO insights restate live counts with operational commentary. They do not invent revenue, win rates, or market share.',
    fallbackReason: null,
    estimatedCostUsd: '0.000000'
  };
}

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
  input: {
    userId: string;
    /** When omitted, attaches a counts-only honesty stub (no @blinkera/ai import). */
    insightsDraft?: CeoInsightsDraft | null;
  }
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
      customers: sql<number>`count(*) filter (where ${organization.kind} = 'customer' and not ${isSyntheticOrganizationSql()})`,
      providers: sql<number>`count(*) filter (where ${organization.kind} = 'provider' and not ${isSyntheticOrganizationSql()})`,
      platform: sql<number>`count(*) filter (where ${organization.kind} = 'platform')`,
      syntheticCustomers: sql<number>`count(*) filter (where ${organization.kind} = 'customer' and ${isSyntheticOrganizationSql()})`,
      syntheticProviders: sql<number>`count(*) filter (where ${organization.kind} = 'provider' and ${isSyntheticOrganizationSql()})`
    })
    .from(organization);

  const genuineProjectSql = sql`${projects.organizationId} in (
    select ${organization.id} from ${organization} where not ${isSyntheticOrganizationSql()}
  )`;
  const genuineOpportunitySql = sql`${opportunities.projectId} in (
    select ${projects.id} from ${projects}
    where ${projects.organizationId} in (
      select ${organization.id} from ${organization} where not ${isSyntheticOrganizationSql()}
    )
  )`;
  const genuineProposalSql = sql`${proposals.opportunityId} in (
    select ${opportunities.id} from ${opportunities}
    where ${opportunities.projectId} in (
      select ${projects.id} from ${projects}
      where ${projects.organizationId} in (
        select ${organization.id} from ${organization} where not ${isSyntheticOrganizationSql()}
      )
    )
  )`;

  const [projectCount] = await db.select({ value: count() }).from(projects).where(genuineProjectSql);
  const [opportunityCount] = await db.select({ value: count() }).from(opportunities).where(genuineOpportunitySql);
  const [publishedCount] = await db
    .select({ value: count() })
    .from(opportunities)
    .where(and(eq(opportunities.status, 'published'), genuineOpportunitySql));
  const [draftOpportunityCount] = await db
    .select({ value: count() })
    .from(opportunities)
    .where(and(eq(opportunities.status, 'draft'), genuineOpportunitySql));
  const [closedOpportunityCount] = await db
    .select({ value: count() })
    .from(opportunities)
    .where(and(eq(opportunities.status, 'closed'), genuineOpportunitySql));
  const [cancelledOpportunityCount] = await db
    .select({ value: count() })
    .from(opportunities)
    .where(and(eq(opportunities.status, 'cancelled'), genuineOpportunitySql));

  const [proposalCount] = await db.select({ value: count() }).from(proposals).where(genuineProposalSql);
  const [submittedProposalCount] = await db
    .select({ value: count() })
    .from(proposals)
    .where(and(eq(proposals.status, 'submitted'), genuineProposalSql));
  const [underReviewProposalCount] = await db
    .select({ value: count() })
    .from(proposals)
    .where(and(eq(proposals.status, 'under_review'), genuineProposalSql));
  const [shortlistedProposalCount] = await db
    .select({ value: count() })
    .from(proposals)
    .where(and(eq(proposals.status, 'shortlisted'), genuineProposalSql));
  const [draftProposalCount] = await db
    .select({ value: count() })
    .from(proposals)
    .where(and(eq(proposals.status, 'draft'), genuineProposalSql));

  const [agreementCount] = await db.select({ value: count() }).from(agreements);
  const [recordedAgreements] = await db
    .select({ value: count() })
    .from(agreements)
    .where(eq(agreements.status, 'recorded'));
  const [listedProviders] = await db
    .select({ value: count() })
    .from(providerProfiles)
    .innerJoin(organization, eq(organization.id, providerProfiles.organizationId))
    .where(and(eq(providerProfiles.status, 'listed'), sql`not ${isSyntheticOrganizationSql()}`));
  const [verifiedProviders] = await db
    .select({ value: count() })
    .from(providerProfiles)
    .innerJoin(organization, eq(organization.id, providerProfiles.organizationId))
    .where(and(eq(providerProfiles.verificationStatus, 'verified'), sql`not ${isSyntheticOrganizationSql()}`));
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
    publishedReviews: Number(reviewCount?.value ?? 0),
    syntheticCustomerOrganizations: Number(orgCounts?.syntheticCustomers ?? 0),
    syntheticProviderOrganizations: Number(orgCounts?.syntheticProviders ?? 0)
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

  const utcWeekStarts = (() => {
    const now = new Date();
    const current = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const day = current.getUTCDay();
    const mondayOffset = day === 0 ? -6 : 1 - day;
    current.setUTCDate(current.getUTCDate() + mondayOffset);
    current.setUTCHours(0, 0, 0, 0);
    return [3, 2, 1, 0].map((weeksAgo) => {
      const start = new Date(current);
      start.setUTCDate(start.getUTCDate() - weeksAgo * 7);
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 7);
      return { start, end };
    });
  })();

  const recentActivityWeeks = [];
  for (const bucket of utcWeekStarts) {
    const [[projectWeek], [opportunityWeek], [proposalWeek]] = await Promise.all([
      db.select({ value: count() }).from(projects).where(and(
        gte(projects.createdAt, bucket.start),
        lt(projects.createdAt, bucket.end)
      )),
      db.select({ value: count() }).from(opportunities).where(and(
        gte(opportunities.createdAt, bucket.start),
        lt(opportunities.createdAt, bucket.end)
      )),
      db.select({ value: count() }).from(proposals).where(and(
        gte(proposals.createdAt, bucket.start),
        lt(proposals.createdAt, bucket.end)
      ))
    ]);
    recentActivityWeeks.push({
      weekStart: bucket.start.toISOString().slice(0, 10),
      projectsCreated: Number(projectWeek?.value ?? 0),
      opportunitiesCreated: Number(opportunityWeek?.value ?? 0),
      proposalsCreated: Number(proposalWeek?.value ?? 0)
    });
  }

  const recentActivity = {
    honesty:
      'Weekly creation counts from live rows only (UTC week start). Not a forecast, pipeline value, or GMV trend.',
    weeks: recentActivityWeeks
  };

  const insights = input.insightsDraft ?? countsOnlyInsightsStub();

  return {
    status: 'ok' as const,
    honesty:
      'These are live operational counts and recorded ledger commissions from the connected database. Customer/provider/project/opportunity/proposal KPIs exclude labeled synthetic/demo orgs (demo-*, synth-*, ws-*). Synthetic org counts are reported separately. No GMV, win-rate, or forecast figures are invented here.',
    generatedAt: new Date().toISOString(),
    staffRole: staff.role,
    metrics,
    funnel,
    breakdowns,
    ledger,
    recentActivity,
    insights: {
      adapter: insights.adapter,
      narrative: insights.narrative,
      observations: insights.observations,
      attentionItems: insights.attentionItems,
      honesty: insights.honesty,
      fallbackReason: insights.fallbackReason ?? null,
      estimatedCostUsd: insights.estimatedCostUsd ?? null
    }
  };
}
