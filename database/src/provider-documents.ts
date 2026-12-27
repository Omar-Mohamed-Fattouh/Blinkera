import { and, count, desc, eq, inArray } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { recomputeProviderCompleteness } from './provider-completeness';
import { organization, providerProfiles, providerVerificationDocuments } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

const documentKinds = [
  'business_registration',
  'tax_document',
  'industry_certification',
  'professional_license',
  'quality_certificate',
  'identity',
  'other'
] as const;

export async function listProviderVerificationDocuments<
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

  const rows = await db
    .select()
    .from(providerVerificationDocuments)
    .where(eq(providerVerificationDocuments.organizationId, input.organizationId))
    .orderBy(desc(providerVerificationDocuments.createdAt));

  return { status: 'ok' as const, rows, role: membership.role };
}

export async function submitProviderVerificationDocument<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    documentKind: string;
    title: string;
    storageRef: string;
    notes: string;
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

  if (!documentKinds.includes(input.documentKind as (typeof documentKinds)[number])) {
    return { status: 'invalid' as const };
  }
  const title = input.title.trim();
  if (title.length < 3 || title.length > 160) {
    return { status: 'invalid' as const };
  }

  const [profile] = await db
    .select({
      organizationId: providerProfiles.organizationId,
      verificationStatus: providerProfiles.verificationStatus
    })
    .from(providerProfiles)
    .where(eq(providerProfiles.organizationId, input.organizationId))
    .limit(1);
  if (!profile) {
    return { status: 'missing_profile' as const };
  }

  const [created] = await db.insert(providerVerificationDocuments).values({
    organizationId: input.organizationId,
    documentKind: input.documentKind,
    title,
    storageRef: input.storageRef.trim().slice(0, 500),
    notes: input.notes.trim().slice(0, 500),
    status: 'submitted',
    submittedByUserId: input.userId
  }).returning();

  // Documents submitted ≠ verified. Move status only when still unverified/incomplete.
  if (profile.verificationStatus === 'unverified' || profile.verificationStatus === 'profile_incomplete') {
    await db
      .update(providerProfiles)
      .set({
        verificationStatus: 'documents_submitted',
        updatedByUserId: input.userId,
        updatedAt: new Date()
      })
      .where(eq(providerProfiles.organizationId, input.organizationId));
  }

  await recomputeProviderCompleteness(db, input.organizationId, input.userId);
  return { status: 'submitted' as const, document: created };
}

export async function countProviderVerificationDocuments<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  organizationId: string
) {
  const [row] = await db
    .select({ value: count() })
    .from(providerVerificationDocuments)
    .where(eq(providerVerificationDocuments.organizationId, organizationId));
  return Number(row?.value ?? 0);
}

/** Ops queue of documents awaiting or under review. Listing remains a separate provider action. */
export async function listVerificationDocumentsForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit: number | null }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'provider:verify'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const query = db
    .select({
      id: providerVerificationDocuments.id,
      organizationId: providerVerificationDocuments.organizationId,
      providerName: organization.name,
      providerSlug: organization.slug,
      documentKind: providerVerificationDocuments.documentKind,
      title: providerVerificationDocuments.title,
      storageRef: providerVerificationDocuments.storageRef,
      notes: providerVerificationDocuments.notes,
      status: providerVerificationDocuments.status,
      createdAt: providerVerificationDocuments.createdAt
    })
    .from(providerVerificationDocuments)
    .innerJoin(organization, eq(organization.id, providerVerificationDocuments.organizationId))
    .where(inArray(providerVerificationDocuments.status, ['submitted', 'under_review']))
    .orderBy(desc(providerVerificationDocuments.createdAt));
  const rows = input.limit === null ? await query : await query.limit(input.limit);

  return { status: 'ok' as const, rows };
}

/**
 * Accept or reject a submitted verification document.
 * Accepting one document marks the provider verified only when at least one accepted doc exists —
 * still never auto-lists the provider.
 */
export async function reviewProviderVerificationDocument<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    documentId: string;
    decision: 'accepted' | 'rejected';
    reviewNotes: string;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'provider:verify'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [doc] = await db
    .select()
    .from(providerVerificationDocuments)
    .where(eq(providerVerificationDocuments.id, input.documentId))
    .limit(1);
  if (!doc) {
    return { status: 'not_found' as const };
  }
  if (doc.status !== 'submitted' && doc.status !== 'under_review') {
    return { status: 'invalid' as const };
  }

  const core = await import('./provider-eco-core');
  const ecoDb = db as unknown as import('./provider-eco-core').EcoDb;
  if (await core.membershipOf(ecoDb, input.userId, doc.organizationId)) {
    return { status: 'forbidden' as const };
  }
  const bundle = await core.loadProviderBundle(ecoDb, doc.organizationId);
  const hasFile = bundle.files.some((f) => f.entityType === 'documents' && f.entityId === doc.id);
  if (input.decision === 'accepted' && (!hasFile || (doc.expiresAt && doc.expiresAt.getTime() < Date.now()))) {
    return { status: 'invalid' as const };
  }
  if (input.decision === 'rejected' && input.reviewNotes.trim().length < 3) {
    return { status: 'invalid' as const };
  }

  await db
    .update(providerVerificationDocuments)
    .set({
      status: input.decision,
      reviewNotes: input.reviewNotes.trim().slice(0, 500),
      reviewedByUserId: input.userId,
      reviewedAt: new Date(),
      updatedAt: new Date()
    })
    .where(eq(providerVerificationDocuments.id, input.documentId));

  if (input.decision === 'accepted') {
    await db
      .update(providerProfiles)
      .set({
        verificationStatus: 'verified',
        updatedByUserId: input.userId,
        updatedAt: new Date()
      })
      .where(eq(providerProfiles.organizationId, doc.organizationId));
  } else {
    const accepted = await db
      .select({ id: providerVerificationDocuments.id })
      .from(providerVerificationDocuments)
      .where(and(
        eq(providerVerificationDocuments.organizationId, doc.organizationId),
        eq(providerVerificationDocuments.status, 'accepted')
      ))
      .limit(1);
    if (accepted.length === 0) {
      await db
        .update(providerProfiles)
        .set({
          verificationStatus: 'rejected',
          updatedByUserId: input.userId,
          updatedAt: new Date()
        })
        .where(eq(providerProfiles.organizationId, doc.organizationId));
    }
  }

  await core.ensureProvider(ecoDb, doc.organizationId, input.userId);
  const remaining = await db.select({ id: providerVerificationDocuments.id })
    .from(providerVerificationDocuments)
    .where(and(
      eq(providerVerificationDocuments.organizationId, doc.organizationId),
      eq(providerVerificationDocuments.status, 'accepted')
    ));
  const nextStatus = input.decision === 'accepted' ? 'verified'
    : remaining.length ? bundle.state.verificationStatus : 'rejected';
  const { providerEcosystemState } = await import('./schema');
  await db.update(providerEcosystemState).set({
    verificationStatus: nextStatus,
    verificationReviewedBy: input.userId,
    verificationReviewedAt: new Date(),
    verificationReason: input.reviewNotes.trim().slice(0, 500),
    updatedAt: new Date()
  }).where(eq(providerEcosystemState.organizationId, doc.organizationId));
  await core.audit(ecoDb, {
    organizationId: doc.organizationId,
    actorUserId: input.userId,
    action: `review_decision.${input.decision}`,
    entityType: 'documents',
    entityId: doc.id,
    reason: input.reviewNotes.trim()
  });

  await recomputeProviderCompleteness(db, doc.organizationId, input.userId);
  return { status: 'reviewed' as const, decision: input.decision };
}

export { documentKinds };
