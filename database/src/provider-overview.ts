import { and, count, desc, eq, ne } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { authorizeOrganizationAction } from './access';
import { countProviderVerificationDocuments } from './provider-documents';
import { countProviderPortfolioItems } from './provider-portfolio';
import {
  opportunityMatches,
  opportunities,
  proposals,
  providerProfiles
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function getProviderWorkspaceOverview<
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
    permission: 'provider:read',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [profile] = await db
    .select()
    .from(providerProfiles)
    .where(eq(providerProfiles.organizationId, input.organizationId))
    .limit(1);

  const [matchCount] = await db
    .select({ value: count() })
    .from(opportunityMatches)
    .innerJoin(opportunities, eq(opportunities.id, opportunityMatches.opportunityId))
    .where(and(
      eq(opportunityMatches.providerOrganizationId, input.organizationId),
      eq(opportunities.status, 'published'),
      ne(opportunityMatches.status, 'withdrawn')
    ));

  const [proposalCount] = await db
    .select({ value: count() })
    .from(proposals)
    .where(eq(proposals.providerOrganizationId, input.organizationId));

  const [pendingProposalCount] = await db
    .select({ value: count() })
    .from(proposals)
    .where(and(
      eq(proposals.providerOrganizationId, input.organizationId),
      eq(proposals.status, 'submitted')
    ));

  const recentProposals = await db
    .select({
      id: proposals.id,
      status: proposals.status,
      currentVersion: proposals.currentVersion,
      updatedAt: proposals.updatedAt
    })
    .from(proposals)
    .where(eq(proposals.providerOrganizationId, input.organizationId))
    .orderBy(desc(proposals.updatedAt))
    .limit(5);

  const portfolioCount = await countProviderPortfolioItems(db, input.organizationId);
  const documentCount = await countProviderVerificationDocuments(db, input.organizationId);

  return {
    status: 'ok' as const,
    role: membership.role,
    profile: profile ?? null,
    metrics: {
      profileCompleteness: profile?.profileCompleteness ?? 0,
      verificationStatus: profile?.verificationStatus ?? 'unverified',
      directoryStatus: profile?.status ?? 'missing',
      matchedOpportunities: Number(matchCount?.value ?? 0),
      proposals: Number(proposalCount?.value ?? 0),
      pendingProposals: Number(pendingProposalCount?.value ?? 0),
      portfolioItems: portfolioCount,
      verificationDocuments: documentCount
    },
    recentProposals
  };
}
