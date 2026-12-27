import { and, asc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  canTransitionProviderProfile,
  isProviderDelisting,
  isProviderProfileStatus,
  shouldWithdrawProposalOnProviderDelist
} from '@blinkera/domain/providers';
import {
  computeProviderProfileCompleteness,
  isEmployeeBand,
  isKnownProviderTypeSlug,
  isProviderOnboardingStep,
  isProviderVerificationStatus
} from '@blinkera/domain/provider-types';
import { authorizeOrganizationAction } from './access';
import { syncPublishedMatchesForProvider } from './opportunities';
import { recomputeProviderCompleteness } from './provider-completeness';
import { createOrganizationNotifications } from './notifications';
import {
  categories,
  opportunities,
  opportunityMatches,
  organization,
  projects,
  proposalEvents,
  proposals,
  providerProfileCapabilities,
  providerProfileCategories,
  providerProfiles,
  providerTypes,
  providerEcosystemState
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

async function profileDetails<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  organizationIds: string[]
) {
  if (organizationIds.length === 0) {
    return { categoriesByOrganization: new Map<string, string[]>(), capabilitiesByOrganization: new Map<string, string[]>() };
  }

  const categoryRows = await db
    .select({
      organizationId: providerProfileCategories.organizationId,
      slug: providerProfileCategories.categorySlug
    })
    .from(providerProfileCategories)
    .where(inArray(providerProfileCategories.organizationId, organizationIds));
  const capabilityRows = await db
    .select({
      organizationId: providerProfileCapabilities.organizationId,
      capability: providerProfileCapabilities.capability
    })
    .from(providerProfileCapabilities)
    .where(inArray(providerProfileCapabilities.organizationId, organizationIds));
  const categoriesByOrganization = new Map<string, string[]>();
  const capabilitiesByOrganization = new Map<string, string[]>();

  for (const row of categoryRows) {
    const current = categoriesByOrganization.get(row.organizationId) ?? [];
    current.push(row.slug);
    categoriesByOrganization.set(row.organizationId, current);
  }
  for (const row of capabilityRows) {
    const current = capabilitiesByOrganization.get(row.organizationId) ?? [];
    current.push(row.capability);
    capabilitiesByOrganization.set(row.organizationId, current);
  }

  return { categoriesByOrganization, capabilitiesByOrganization };
}

export async function listProviderTypes<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>) {
  return db
    .select({
      slug: providerTypes.slug,
      label: providerTypes.label,
      description: providerTypes.description,
      suggestedCategorySlugsJson: providerTypes.suggestedCategorySlugsJson,
      sortOrder: providerTypes.sortOrder
    })
    .from(providerTypes)
    .where(eq(providerTypes.active, true))
    .orderBy(asc(providerTypes.sortOrder), asc(providerTypes.label));
}

export async function getProviderProfile<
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
  if (!profile) {
    return { status: 'missing' as const, role: membership.role };
  }

  const details = await profileDetails(db, [input.organizationId]);
  const categoryRows = await db
    .select({ categorySlug: providerProfileCategories.categorySlug })
    .from(providerProfileCategories)
    .where(eq(providerProfileCategories.organizationId, input.organizationId));

  let providerTypeLabel: string | null = null;
  if (profile.providerTypeSlug) {
    const [typeRow] = await db
      .select({ label: providerTypes.label })
      .from(providerTypes)
      .where(eq(providerTypes.slug, profile.providerTypeSlug))
      .limit(1);
    providerTypeLabel = typeRow?.label ?? null;
  }

  return {
    status: 'ok' as const,
    role: membership.role,
    profile,
    providerTypeLabel,
    categorySlugs: categoryRows.map((row) => row.categorySlug),
    categories: details.categoriesByOrganization.get(input.organizationId) ?? [],
    capabilities: details.capabilitiesByOrganization.get(input.organizationId) ?? []
  };
}

export async function saveProviderProfile<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    summary: string;
    serviceArea: string;
    categorySlugs: string[];
    capabilities: string[];
    providerTypeSlug?: string | null;
    legalName?: string;
    websiteUrl?: string;
    hqCountry?: string;
    hqCity?: string;
    yearEstablished?: number | null;
    employeeBand?: string;
    onboardingStep?: string;
    attributes?: Record<string, string>;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'provider:manage',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }
  const [legacyState] = await db.select().from(providerEcosystemState)
    .where(eq(providerEcosystemState.organizationId, input.organizationId)).limit(1);
  if (legacyState?.accountStatus === 'suspended') {
    return { status: 'forbidden' as const };
  }

  const providerTypeSlug = input.providerTypeSlug?.trim() || null;
  if (providerTypeSlug) {
    if (!isKnownProviderTypeSlug(providerTypeSlug)) {
      return { status: 'invalid' as const };
    }
    const [typeRow] = await db
      .select({ slug: providerTypes.slug })
      .from(providerTypes)
      .where(and(eq(providerTypes.slug, providerTypeSlug), eq(providerTypes.active, true)))
      .limit(1);
    if (!typeRow) {
      return { status: 'invalid' as const };
    }
  }

  // Only leaf categories (have a parent) are matchable — refuse taxonomy group roots.
  const knownCategories = await db
    .select({ slug: categories.slug })
    .from(categories)
    .where(and(
      eq(categories.active, true),
      isNotNull(categories.parentSlug),
      inArray(categories.slug, input.categorySlugs)
    ));
  if (knownCategories.length !== new Set(input.categorySlugs).size) {
    return { status: 'invalid' as const };
  }

  const employeeBand = input.employeeBand?.trim() || '';
  if (employeeBand && !isEmployeeBand(employeeBand)) {
    return { status: 'invalid' as const };
  }

  const onboardingStep = input.onboardingStep?.trim() || 'services';
  if (!isProviderOnboardingStep(onboardingStep)) {
    return { status: 'invalid' as const };
  }

  const yearEstablished = input.yearEstablished ?? null;
  if (yearEstablished !== null && (yearEstablished < 1800 || yearEstablished > new Date().getFullYear() + 1)) {
    return { status: 'invalid' as const };
  }

  const attributesJson = JSON.stringify(input.attributes ?? {});
  if (attributesJson.length > 8000) {
    return { status: 'invalid' as const };
  }

  // Completeness with portfolio/docs is recomputed after related writes; here use zero extras.
  const completeness = computeProviderProfileCompleteness({
    summary: input.summary,
    serviceArea: input.serviceArea,
    providerTypeSlug,
    categoryCount: input.categorySlugs.length,
    capabilityCount: input.capabilities.length,
    websiteUrl: input.websiteUrl,
    hqCity: input.hqCity,
    yearEstablished,
    portfolioCount: 0,
    documentCount: 0
  });

  const verificationStatus = completeness >= 60 ? 'unverified' : 'profile_incomplete';
  if (!isProviderVerificationStatus(verificationStatus)) {
    return { status: 'invalid' as const };
  }

  await db.transaction(async (transaction) => {
    await transaction.insert(providerProfiles).values({
      organizationId: input.organizationId,
      summary: input.summary,
      serviceArea: input.serviceArea,
      providerTypeSlug,
      legalName: (input.legalName ?? '').trim().slice(0, 160),
      websiteUrl: (input.websiteUrl ?? '').trim().slice(0, 300),
      hqCountry: (input.hqCountry ?? '').trim().slice(0, 80),
      hqCity: (input.hqCity ?? '').trim().slice(0, 120),
      yearEstablished,
      employeeBand,
      verificationStatus,
      onboardingStep,
      profileCompleteness: completeness,
      attributesJson,
      updatedByUserId: input.userId
    }).onConflictDoUpdate({
      target: providerProfiles.organizationId,
      set: {
        summary: input.summary,
        serviceArea: input.serviceArea,
        providerTypeSlug,
        legalName: (input.legalName ?? '').trim().slice(0, 160),
        websiteUrl: (input.websiteUrl ?? '').trim().slice(0, 300),
        hqCountry: (input.hqCountry ?? '').trim().slice(0, 80),
        hqCity: (input.hqCity ?? '').trim().slice(0, 120),
        yearEstablished,
        employeeBand,
        verificationStatus,
        onboardingStep,
        profileCompleteness: completeness,
        attributesJson,
        updatedByUserId: input.userId,
        updatedAt: new Date()
      }
    });
    await transaction
      .delete(providerProfileCategories)
      .where(eq(providerProfileCategories.organizationId, input.organizationId));
    await transaction
      .delete(providerProfileCapabilities)
      .where(eq(providerProfileCapabilities.organizationId, input.organizationId));
    await transaction.insert(providerProfileCategories).values(input.categorySlugs.map((categorySlug) => ({
      organizationId: input.organizationId,
      categorySlug
    })));
    if (input.capabilities.length > 0) {
      await transaction.insert(providerProfileCapabilities).values(input.capabilities.map((capability) => ({
        organizationId: input.organizationId,
        capability
      })));
    }
  });

  const refreshed = await recomputeProviderCompleteness(db, input.organizationId, input.userId);

  return {
    status: 'saved' as const,
    profileCompleteness: refreshed ?? completeness,
    verificationStatus
  };
}

export async function transitionProviderProfile<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; nextStatus: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'provider:manage',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }
  const nextStatus = input.nextStatus;
  if (nextStatus === 'listed') {
    const [state] = await db.select().from(providerEcosystemState)
      .where(eq(providerEcosystemState.organizationId, input.organizationId)).limit(1);
    if (state && state.accountStatus !== 'active') return { status: 'forbidden' as const };
  }
  if (!isProviderProfileStatus(nextStatus)) {
    return { status: 'invalid_transition' as const };
  }

  return db.transaction(async (transaction) => {
    const [profile] = await transaction
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.organizationId, input.organizationId))
      .limit(1);
    const currentStatus = profile?.status;
    if (!profile || !currentStatus || !isProviderProfileStatus(currentStatus)) {
      return { status: 'missing' as const };
    }
    if (!canTransitionProviderProfile(currentStatus, nextStatus)) {
      return { status: 'invalid_transition' as const };
    }
    if (nextStatus === 'listed' && (!profile.summary || !profile.serviceArea)) {
      return { status: 'incomplete' as const };
    }
    // providerTypeSlug is encouraged for Ecosystem 2.0 but not yet required to list —
    // preserves existing listed providers and Softa late-list matching.

    const [updated] = await transaction
      .update(providerProfiles)
      .set({
        status: nextStatus,
        updatedByUserId: input.userId,
        updatedAt: new Date()
      })
      .where(and(
        eq(providerProfiles.organizationId, input.organizationId),
        eq(providerProfiles.status, currentStatus)
      ))
      .returning({ organizationId: providerProfiles.organizationId });
    if (!updated) {
      return { status: 'invalid_transition' as const };
    }

    let matchCount = 0;
    let withdrawnProposalCount = 0;
    let withdrawnMatchCount = 0;

    if (nextStatus === 'listed') {
      const sync = await syncPublishedMatchesForProvider(transaction, {
        providerOrganizationId: input.organizationId,
        actorUserId: input.userId
      });
      matchCount = sync.matchCount;
    }

    // MDB-024: leaving the directory withdraws open proposals and marks matches withdrawn.
    // Accepted awards and commerce records are preserved.
    if (isProviderDelisting(currentStatus, nextStatus)) {
      const openRows = await transaction
        .select({ id: proposals.id, status: proposals.status })
        .from(proposals)
        .where(eq(proposals.providerOrganizationId, input.organizationId));

      const toWithdraw = openRows.filter((row) => shouldWithdrawProposalOnProviderDelist(row.status));
      const withdrawnIds: string[] = [];
      for (const row of toWithdraw) {
        const [changed] = await transaction
          .update(proposals)
          .set({ status: 'withdrawn', updatedAt: new Date() })
          .where(and(
            eq(proposals.id, row.id),
            eq(proposals.status, row.status)
          ))
          .returning({ id: proposals.id });
        if (changed) {
          withdrawnProposalCount += 1;
          withdrawnIds.push(row.id);
          await transaction.insert(proposalEvents).values({
            proposalId: row.id,
            actorUserId: input.userId,
            eventType: 'withdrawn'
          });
        }
      }

      if (withdrawnIds.length > 0) {
        const notifyRows = await transaction
          .select({
            opportunityId: opportunities.id,
            opportunityTitle: opportunities.title,
            buyerOrganizationId: projects.organizationId
          })
          .from(proposals)
          .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
          .innerJoin(projects, eq(projects.id, opportunities.projectId))
          .where(inArray(proposals.id, withdrawnIds));

        for (const row of notifyRows) {
          await createOrganizationNotifications(transaction, {
            organizationId: row.buyerOrganizationId,
            kind: 'proposal_withdrawn',
            title: 'Proposal withdrawn',
            body: row.opportunityTitle,
            href: `/recommendations`
          });
        }
      }

      const matchUpdates = await transaction
        .update(opportunityMatches)
        .set({ status: 'withdrawn' })
        .where(and(
          eq(opportunityMatches.providerOrganizationId, input.organizationId),
          ne(opportunityMatches.status, 'withdrawn')
        ))
        .returning({ id: opportunityMatches.id });
      withdrawnMatchCount = matchUpdates.length;
    }

    return {
      status: 'updated' as const,
      matchCount,
      withdrawnProposalCount,
      withdrawnMatchCount
    };
  });
}

export async function listListedProviderProfiles<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { limit: number }
) {
  const rows = await db
    .select({
      organizationId: providerProfiles.organizationId,
      name: organization.name,
      slug: organization.slug,
      summary: providerProfiles.summary,
      serviceArea: providerProfiles.serviceArea,
      providerTypeSlug: providerProfiles.providerTypeSlug,
      verificationStatus: providerProfiles.verificationStatus,
      profileCompleteness: providerProfiles.profileCompleteness
    })
    .from(providerProfiles)
    .innerJoin(organization, eq(organization.id, providerProfiles.organizationId))
    .where(and(
      eq(providerProfiles.status, 'listed'),
      sql`not exists (select 1 from ${providerEcosystemState} where ${providerEcosystemState.organizationId} = ${providerProfiles.organizationId} and ${providerEcosystemState.accountStatus} <> 'active')`
    ))
    .orderBy(asc(organization.name))
    .limit(input.limit);
  const details = await profileDetails(db, rows.map((row) => row.organizationId));
  const { createProviderBundleLoader, projectPublicProvider, isFieldPublic } = await import('./provider-eco-core');
  const { asList, asText } = await import('@blinkera/domain/provider-ecosystem');
  const result = [];
  const loadBundle = createProviderBundleLoader(db as unknown as import('./provider-eco-core').EcoDb, rows.map((row) => row.organizationId));
  for (const row of rows) {
    const bundle = await loadBundle(row.organizationId);
    const projected = projectPublicProvider(bundle);
    const identity = bundle.records.identity[0]!;
    const publicCapabilities = new Set(projected.records.capabilities.map((c) => asText(c.data.title)));
    result.push({
      ...row,
      name: projected.name,
      summary: asText(projected.records.overview[0]?.data.summary),
      serviceArea: isFieldPublic('identity', identity, 'serviceArea') ? asText(identity.data.serviceArea) : '',
      providerTypeSlug: isFieldPublic('identity', identity, 'providerTypeSlug') ? row.providerTypeSlug : null,
      verificationStatus: projected.verified ? 'verified' : row.verificationStatus === 'verified' ? 'unverified' : row.verificationStatus,
      categories: projected.records.specializations[0]
        ? [...new Set([
            ...asList(projected.records.specializations[0].data.primaryCategories),
            ...asList(projected.records.specializations[0].data.secondaryCategories)
          ])]
        : [],
      capabilities: (details.capabilitiesByOrganization.get(row.organizationId) ?? []).filter((c) => publicCapabilities.has(c))
    });
  }
  return result;
}

/**
 * Progressive onboarding upsert — allows incomplete profiles between steps.
 * Does not list the profile. Matching categories still must be leaf slugs when provided.
 */
export async function saveProviderOnboardingStep<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    step: string;
    patch: {
      providerTypeSlug?: string | null;
      legalName?: string;
      websiteUrl?: string;
      hqCountry?: string;
      hqCity?: string;
      yearEstablished?: number | null;
      employeeBand?: string;
      summary?: string;
      serviceArea?: string;
      categorySlugs?: string[];
      capabilities?: string[];
      attributes?: Record<string, string>;
    };
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'provider:manage',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }
  if (!isProviderOnboardingStep(input.step)) {
    return { status: 'invalid' as const };
  }

  const providerTypeSlug = input.patch.providerTypeSlug === undefined
    ? undefined
    : (input.patch.providerTypeSlug?.trim() || null);
  if (providerTypeSlug && !isKnownProviderTypeSlug(providerTypeSlug)) {
    return { status: 'invalid' as const };
  }
  if (providerTypeSlug) {
    const [typeRow] = await db
      .select({ slug: providerTypes.slug })
      .from(providerTypes)
      .where(and(eq(providerTypes.slug, providerTypeSlug), eq(providerTypes.active, true)))
      .limit(1);
    if (!typeRow) {
      return { status: 'invalid' as const };
    }
  }

  if (input.patch.categorySlugs && input.patch.categorySlugs.length > 0) {
    const knownCategories = await db
      .select({ slug: categories.slug })
      .from(categories)
      .where(and(
        eq(categories.active, true),
        isNotNull(categories.parentSlug),
        inArray(categories.slug, input.patch.categorySlugs)
      ));
    if (knownCategories.length !== new Set(input.patch.categorySlugs).size) {
      return { status: 'invalid' as const };
    }
  }

  const employeeBand = input.patch.employeeBand?.trim();
  if (employeeBand && !isEmployeeBand(employeeBand)) {
    return { status: 'invalid' as const };
  }

  const [existing] = await db
    .select()
    .from(providerProfiles)
    .where(eq(providerProfiles.organizationId, input.organizationId))
    .limit(1);

  let nextAttributes = existing?.attributesJson ?? '{}';
  if (input.patch.attributes) {
    try {
      const current = existing?.attributesJson
        ? JSON.parse(existing.attributesJson) as Record<string, unknown>
        : {};
      nextAttributes = JSON.stringify({ ...current, ...input.patch.attributes });
    } catch {
      nextAttributes = JSON.stringify(input.patch.attributes);
    }
  }

  const summary = input.patch.summary ?? existing?.summary ?? '';
  const serviceArea = input.patch.serviceArea ?? existing?.serviceArea ?? '';
  const nextType = providerTypeSlug === undefined ? existing?.providerTypeSlug ?? null : providerTypeSlug;

  await db.transaction(async (transaction) => {
    await transaction.insert(providerProfiles).values({
      organizationId: input.organizationId,
      summary,
      serviceArea,
      providerTypeSlug: nextType,
      legalName: input.patch.legalName?.trim().slice(0, 160) ?? existing?.legalName ?? '',
      websiteUrl: input.patch.websiteUrl?.trim().slice(0, 300) ?? existing?.websiteUrl ?? '',
      hqCountry: input.patch.hqCountry?.trim().slice(0, 80) ?? existing?.hqCountry ?? '',
      hqCity: input.patch.hqCity?.trim().slice(0, 120) ?? existing?.hqCity ?? '',
      yearEstablished: input.patch.yearEstablished === undefined
        ? existing?.yearEstablished ?? null
        : input.patch.yearEstablished,
      employeeBand: employeeBand ?? existing?.employeeBand ?? '',
      verificationStatus: existing?.verificationStatus ?? 'profile_incomplete',
      onboardingStep: input.step,
      profileCompleteness: existing?.profileCompleteness ?? 0,
      attributesJson: nextAttributes,
      updatedByUserId: input.userId
    }).onConflictDoUpdate({
      target: providerProfiles.organizationId,
      set: {
        summary,
        serviceArea,
        providerTypeSlug: nextType,
        legalName: input.patch.legalName?.trim().slice(0, 160) ?? existing?.legalName ?? '',
        websiteUrl: input.patch.websiteUrl?.trim().slice(0, 300) ?? existing?.websiteUrl ?? '',
        hqCountry: input.patch.hqCountry?.trim().slice(0, 80) ?? existing?.hqCountry ?? '',
        hqCity: input.patch.hqCity?.trim().slice(0, 120) ?? existing?.hqCity ?? '',
        yearEstablished: input.patch.yearEstablished === undefined
          ? existing?.yearEstablished ?? null
          : input.patch.yearEstablished,
        employeeBand: employeeBand ?? existing?.employeeBand ?? '',
        onboardingStep: input.step,
        attributesJson: nextAttributes,
        updatedByUserId: input.userId,
        updatedAt: new Date()
      }
    });

    if (input.patch.categorySlugs) {
      await transaction
        .delete(providerProfileCategories)
        .where(eq(providerProfileCategories.organizationId, input.organizationId));
      if (input.patch.categorySlugs.length > 0) {
        await transaction.insert(providerProfileCategories).values(
          input.patch.categorySlugs.map((categorySlug) => ({
            organizationId: input.organizationId,
            categorySlug
          }))
        );
      }
    }

    if (input.patch.capabilities) {
      await transaction
        .delete(providerProfileCapabilities)
        .where(eq(providerProfileCapabilities.organizationId, input.organizationId));
      if (input.patch.capabilities.length > 0) {
        await transaction.insert(providerProfileCapabilities).values(
          input.patch.capabilities.map((capability) => ({
            organizationId: input.organizationId,
            capability
          }))
        );
      }
    }
  });

  const completeness = await recomputeProviderCompleteness(db, input.organizationId, input.userId);
  return { status: 'saved' as const, step: input.step, profileCompleteness: completeness ?? 0 };
}
