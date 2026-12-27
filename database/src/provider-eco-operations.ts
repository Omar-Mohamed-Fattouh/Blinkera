import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import {
  asList, asText, capacityFieldsFor, documentState, entityDef, hasValue, isEcoEntityKey, offeringFieldsFor,
  type EcoEntityKey
} from '@blinkera/domain/provider-ecosystem';
import { compareIntelligenceMatches, evaluateProviderQuality, matchProviderIntelligence } from '@blinkera/domain/provider-intelligence';
import { countUnreadMessagesForUser } from './conversations';
import * as s from './schema';
import {
  audit, conflict, createProviderBundleLoader, decryptProviderText, deny, ecoTable, encryptProviderText, ensureProvider, invalid, iso, loadProviderBundle,
  lockKey, lockProvider, membershipOf, missing, notifyOrg, providerCategories, requireOps, requireProvider, secretContext,
  type EcoActor, type EcoDb
} from './provider-eco-core';
import { saveProviderRecordTx, toIntelligence, touchState, wrapValidation } from './provider-eco-profile';
import {
  createMatchHistoryWriter, criteriaFromRow, listEcoOpportunities, loadOpportunities, loadOpportunity, persistMatch, toMatchOpportunity
} from './provider-eco-commercial';

export async function listEcoOpsProviders(
  db: EcoDb,
  actor: EcoActor,
  filters: { q?: string; category?: string; capability?: string; verification?: string; type?: string } = {}
) {
  await requireOps(db, actor.userId);
  const orgs = await db.select({ id: s.organization.id }).from(s.organization).where(eq(s.organization.kind, 'provider'));
  const result = [];
  const loadBundle = createProviderBundleLoader(db, orgs.map((org) => org.id));
  for (const org of orgs) {
    const b = await loadBundle(org.id);
    const identity = b.records.identity[0]!.data;
    const spec = b.records.specializations[0]!.data;
    const categories = [...asList(spec.primaryCategories), ...asList(spec.secondaryCategories)];
    const capabilities = b.records.capabilities.map((c) => asText(c.data.title));
    const q = (filters.q ?? '').trim().toLowerCase();
    if (q && ![b.name, asText(identity.hqCity), asText(identity.hqCountry), asText(b.records.overview[0]!.data.summary), ...capabilities]
      .join(' ').toLowerCase().includes(q)) continue;
    if (filters.category && !categories.includes(filters.category)) continue;
    if (filters.capability && !capabilities.some((c) => c.toLowerCase().includes(filters.capability!.toLowerCase()))) continue;
    if (filters.verification && b.state.verificationStatus !== filters.verification) continue;
    if (filters.type && identity.providerTypeSlug !== filters.type) continue;
    const capacity = b.records.capacity[0]!;
    result.push({
      organizationId: org.id,
      name: b.name,
      slug: b.slug,
      entityKind: asText(identity.entityKind),
      type: asText(identity.providerTypeSlug),
      categories,
      capabilities,
      listingStatus: b.listingStatus,
      verificationStatus: b.state.verificationStatus,
      accountStatus: b.state.accountStatus,
      quality: evaluateProviderQuality(toIntelligence(b)).score,
      capacity: {
        amount: asText(capacity.data.capacityAmount),
        unit: asText(capacity.data.capacityUnit),
        period: asText(capacity.data.capacityPeriod),
        updatedAt: capacity.updatedAt
      },
      availability: asText(b.records.availability[0]!.data.status),
      pendingDocuments: b.records.documents.filter((d) => ['submitted', 'under_review'].includes(d.verificationStatus)).length,
      flagged: Object.values(b.records).some((list) => list.some((r) => r.flagged))
    });
  }
  return result;
}

export async function getEcoOpsProvider(db: EcoDb, actor: EcoActor, organizationId: string) {
  await requireOps(db, actor.userId);
  const bundle = await loadProviderBundle(db, organizationId, true);
  const provenance = await db.select().from(s.providerFieldProvenance)
    .where(eq(s.providerFieldProvenance.organizationId, organizationId))
    .orderBy(desc(s.providerFieldProvenance.createdAt)).limit(500);
  const history = await db.select({
    event: s.providerEcosystemAudit,
    actorName: s.user.name
  }).from(s.providerEcosystemAudit)
    .leftJoin(s.user, eq(s.user.id, s.providerEcosystemAudit.actorUserId))
    .where(eq(s.providerEcosystemAudit.organizationId, organizationId))
    .orderBy(desc(s.providerEcosystemAudit.createdAt)).limit(300);
  const matches = await db.select({
    match: s.providerMatchHistory,
    title: s.opportunities.title
  }).from(s.providerMatchHistory)
    .innerJoin(s.opportunities, eq(s.opportunities.id, s.providerMatchHistory.opportunityId))
    .where(eq(s.providerMatchHistory.organizationId, organizationId))
    .orderBy(desc(s.providerMatchHistory.createdAt)).limit(100);
  const clarifications = await db.select().from(s.providerClarificationRequests)
    .where(eq(s.providerClarificationRequests.organizationId, organizationId))
    .orderBy(desc(s.providerClarificationRequests.createdAt));
  const reports = await db.select({
    review: s.providerReviews,
    report: s.providerReviewReports
  }).from(s.providerReviews)
    .leftJoin(s.providerReviewReports, eq(s.providerReviewReports.reviewId, s.providerReviews.id))
    .where(eq(s.providerReviews.providerOrganizationId, organizationId));

  await audit(db, {
    organizationId,
    actorUserId: actor.userId,
    action: 'operations.profile_inspected'
  });

  return {
    bundle,
    quality: evaluateProviderQuality(toIntelligence(bundle)),
    provenance,
    history: history.map((h) => {
      const details = h.event.details as Record<string, unknown>;
      if (h.event.action === 'operations.field_corrected' && Array.isArray(details?.changes)) {
        const changes = (details.changes as Array<Record<string, unknown>>).map((change) => {
          if (typeof change.encrypted !== 'string') return change;
          const decoded = JSON.parse(decryptProviderText(
            change.encrypted,
            secretContext(organizationId, h.event.entityType, h.event.entityId, `audit.${String(change.field)}`)
          )) as { previous: unknown; next: unknown };
          return { field: change.field, ...decoded };
        });
        return { ...h.event, details: { ...details, changes }, actorName: h.actorName };
      }
      return { ...h.event, actorName: h.actorName };
    }),
    matches: matches.map((m) => ({ ...m.match, title: m.title })),
    clarifications,
    reviews: reports.map((r) => ({
      id: r.review.id,
      rating: r.review.rating,
      body: r.review.body,
      published: r.review.published,
      report: r.report ? { id: r.report.id, reason: r.report.reason, status: r.report.status } : null
    }))
  };
}

export const opsReviewSchema = z.object({
  organizationId: z.string().min(1),
  entity: z.string(),
  id: z.string().min(1),
  decision: z.enum(['under_review', 'verified', 'rejected', 'requires_renewal', 'flag', 'unflag']),
  reason: z.string().trim().max(1000).default('')
}).strict();

export async function reviewEcoProviderItems(db: EcoDb, actor: EcoActor, raw: unknown) {
  const parsed = z.array(opsReviewSchema).min(1).max(50).safeParse(raw);
  if (!parsed.success) return invalid('Invalid review request.');
  return db.transaction(async (tx) => {
    await requireOps(tx, actor.userId);
    const results = [];
    for (const input of parsed.data) {
      const org = input.organizationId;
      if (await membershipOf(tx, actor.userId, org)) deny('You cannot review a provider organization you belong to.');
      await lockProvider(tx, org);
      const bundle = await loadProviderBundle(tx, org);
      const now = new Date();
      if (['rejected', 'requires_renewal', 'flag'].includes(input.decision) && input.reason.length < 3) {
        invalid('Provide a reason for this decision.');
      }

      if (input.entity === 'profile') {
        if (input.decision === 'flag' || input.decision === 'unflag') invalid('Select a specific record to flag.');
        if (input.decision === 'verified') {
          const valid = bundle.records.documents.some((d) =>
            (d.verificationStatus === 'verified' || d.verificationStatus === 'requires_renewal') &&
            !d.flagged &&
            bundle.files.some((f) => f.entityType === 'documents' && f.entityId === d.id)
          );
          if (!valid) conflict('Verify at least one uploaded document before verifying the provider.');
        }
        await ensureProvider(tx, org, actor.userId);
        await tx.update(s.providerEcosystemState).set({
          verificationStatus: input.decision,
          verificationReviewedBy: actor.userId,
          verificationReviewedAt: now,
          verificationReason: input.reason,
          updatedAt: now
        }).where(eq(s.providerEcosystemState.organizationId, org));
        const legacy = input.decision === 'verified' ? 'verified'
          : input.decision === 'rejected' ? 'rejected'
          : input.decision === 'under_review' ? 'under_review' : 'unverified';
        await tx.update(s.providerProfiles).set({ verificationStatus: legacy, updatedAt: now })
          .where(eq(s.providerProfiles.organizationId, org));
      } else {
        if (!isEcoEntityKey(input.entity) || entityDef(input.entity).singleton) return invalid('Unknown review target.');
        const entity: EcoEntityKey = input.entity;
        const record = bundle.records[entity].find((r) => r.id === input.id);
        if (!record) return missing();
        const table = ecoTable(entity);

        if (input.decision === 'flag' || input.decision === 'unflag') {
          await tx.update(table).set({ flagged: input.decision === 'flag', verificationNote: input.reason })
            .where(and(eq(table.id, input.id), eq(table.organizationId, org)));
        } else if (entity === 'documents') {
          if (input.decision === 'verified') {
            const files = await tx.select({ id: s.providerFiles.id }).from(s.providerFiles).where(and(
              eq(s.providerFiles.organizationId, org),
              eq(s.providerFiles.entityType, 'documents'),
              eq(s.providerFiles.entityId, input.id),
              isNull(s.providerFiles.deletedAt)
            ));
            if (!files.length) conflict('The document has no uploaded file to verify.');
            if (documentState({ status: 'accepted', expirationDate: asText(record.data.expirationDate) || null }) === 'expired') {
              conflict('An expired document cannot be verified.');
            }
          }
          if (input.decision === 'requires_renewal' &&
              !['verified', 'requires_renewal'].includes(record.verificationStatus)) {
            conflict('Only a verified document can be marked as requiring renewal.');
          }
          const status = input.decision === 'verified' ? 'accepted'
            : input.decision === 'requires_renewal' ? 'accepted' : input.decision;
          await tx.update(s.providerVerificationDocuments).set({
            status,
            reviewedByUserId: actor.userId,
            reviewedAt: now,
            reviewNotes: input.reason.slice(0, 500),
            updatedAt: now
          }).where(and(eq(s.providerVerificationDocuments.id, input.id), eq(s.providerVerificationDocuments.organizationId, org)));
          await tx.update(s.providerDocumentDetails).set({
            renewalStatus: input.decision === 'requires_renewal' ? 'requested' : 'none'
          }).where(eq(s.providerDocumentDetails.id, input.id));

          if (input.decision === 'verified' && record.meta.renewsDocumentId) {
            await tx.update(s.providerDocumentDetails).set({ renewalStatus: 'renewed' })
              .where(and(
                eq(s.providerDocumentDetails.id, String(record.meta.renewsDocumentId)),
                eq(s.providerDocumentDetails.organizationId, org)
              ));
          }
        } else {
          if (input.decision === 'requires_renewal') invalid('Renewal applies to documents and profiles.');
          const status = input.decision === 'verified' ? 'platform_verified' : input.decision;
          await tx.update(table).set({
            verificationStatus: status,
            verifiedBy: actor.userId,
            verifiedAt: now,
            verificationNote: input.reason
          }).where(and(eq(table.id, input.id), eq(table.organizationId, org)));
          if (entity === 'experience') {
            await tx.update(s.providerWorkHistory).set({ verifiedCompletion: input.decision === 'verified' })
              .where(eq(s.providerWorkHistory.id, input.id));
          }
        }
      }

      await touchState(tx, org);
      await audit(tx, {
        organizationId: org,
        actorUserId: actor.userId,
        action: `review_decision.${input.decision}`,
        entityType: input.entity,
        entityId: input.id,
        reason: input.reason
      });
      await notifyOrg(tx, {
        organizationId: org,
        category: 'verification',
        title: 'Provider verification update',
        body: `${input.entity}: ${input.decision.replace(/_/g, ' ')}${input.reason ? ` — ${input.reason}` : ''}`,
        href: '/provider/workspace/verification',
        actorUserId: actor.userId
      });
      results.push({ id: input.id, decision: input.decision });
    }
    return { results };
  });
}

export async function setEcoProviderAccount(
  db: EcoDb,
  actor: EcoActor,
  organizationId: string,
  status: 'active' | 'restricted' | 'suspended',
  reason: string
) {
  return db.transaction(async (tx) => {
    await requireOps(tx, actor.userId);
    if (reason.trim().length < 5) invalid('Provide a reason for changing the account status.');
    await loadProviderBundle(tx, organizationId);
    await lockProvider(tx, organizationId);
    await ensureProvider(tx, organizationId, actor.userId);
    await tx.update(s.providerEcosystemState).set({
      accountStatus: status,
      accountReason: reason.trim(),
      updatedAt: new Date()
    }).where(eq(s.providerEcosystemState.organizationId, organizationId));
    await audit(tx, {
      organizationId, actorUserId: actor.userId,
      action: `account.${status}`, reason: reason.trim()
    });
    await notifyOrg(tx, {
      organizationId,
      category: 'verification',
      title: 'Provider account status changed',
      body: reason.trim(),
      href: '/provider/workspace/overview',
      actorUserId: actor.userId
    });
    return { status };
  });
}

export async function requestEcoClarification(db: EcoDb, actor: EcoActor, organizationId: string, question: string) {
  await requireOps(db, actor.userId);
  if (question.trim().length < 3 || question.length > 2000) invalid('Enter a clarification question.');
  return db.transaction(async (tx) => {
    await loadProviderBundle(tx, organizationId);
    await ensureProvider(tx, organizationId, actor.userId);
    const [row] = await tx.insert(s.providerClarificationRequests).values({
      organizationId, requestedBy: actor.userId, question: question.trim()
    }).returning();
    await audit(tx, {
      organizationId, actorUserId: actor.userId, action: 'clarification.requested',
      entityType: 'clarification', entityId: row!.id, reason: question.trim()
    });
    await notifyOrg(tx, {
      organizationId, category: 'verification',
      title: 'Blinkera requested clarification',
      body: question.trim(),
      href: '/provider/workspace/overview',
      actorUserId: actor.userId
    });
    return { id: row!.id };
  });
}

export async function respondEcoClarification(db: EcoDb, actor: EcoActor, id: string, response: string) {
  return db.transaction(async (tx) => {
    const access = await requireProvider(tx, actor, 'manage');
    if (response.trim().length < 2 || response.length > 2000) invalid('Enter a response.');
    const [row] = await tx.update(s.providerClarificationRequests).set({
      response: response.trim(), status: 'answered', respondedAt: new Date()
    }).where(and(
      eq(s.providerClarificationRequests.id, id),
      eq(s.providerClarificationRequests.organizationId, access.organizationId),
      eq(s.providerClarificationRequests.status, 'open')
    )).returning();
    if (!row) return missing();
    await audit(tx, {
      organizationId: access.organizationId, actorUserId: actor.userId,
      action: 'clarification.answered', entityType: 'clarification', entityId: id
    });
    return { id };
  });
}

/** Operations corrections are audited and always return the record to an unverified state. */
export async function correctEcoProviderField(
  db: EcoDb,
  actor: EcoActor,
  input: { organizationId: string; entity: EcoEntityKey; id: string; field: string; value: unknown; reason: string }
) {
  try {
    return await db.transaction(async (tx) => {
      await requireOps(tx, actor.userId);
      const org = input.organizationId;
      if (await membershipOf(tx, actor.userId, org)) {
        return deny('You cannot correct a provider organization you belong to.');
      }
      const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
      if (reason.length < 5 || reason.length > 2000) return invalid('Provide a reason of 5 to 2000 characters for this correction.');
      if (!isEcoEntityKey(input.entity)) return invalid('Unknown profile section.');
      const entity = input.entity;
      const def = entityDef(entity);
      await loadProviderBundle(tx, org);
      await lockProvider(tx, org);
      await ensureProvider(tx, org, actor.userId);
      const before = await loadProviderBundle(tx, org, true);
      const record = before.records[entity].find((r) => r.id === input.id);
      if (!record) return missing();

      const attributeKey = input.field.startsWith('attributes.') ? input.field.slice('attributes.'.length) : null;
      const identity = before.records.identity[0]!.data;
      const attributeFields = entity === 'capacity'
        ? capacityFieldsFor({
            providerType: asText(identity.providerTypeSlug) || null,
            secondaryTypes: asList(identity.secondaryTypes),
            categories: providerCategories(before)
          })
        : entity === 'offerings'
          ? offeringFieldsFor({ categories: hasValue(record.data.category) ? [asText(record.data.category)] : [] })
          : [];
      const field = attributeKey
        ? attributeFields.find((f) => f.key === attributeKey)
        : def.fields.find((f) => f.key === input.field);
      if (!field) return invalid(`Unknown field: ${input.field}`);
      if (input.value === undefined) return invalid('Provide a corrected value.');

      if (field.key === 'visibility' && input.value !== 'private' && input.value !== record.data.visibility) {
        return deny('Only the provider can publish this information.');
      }
      if (field.key === 'confidentiality' && input.value !== 'confidential' && input.value !== record.data.confidentiality) {
        return deny('Only the provider can remove the confidentiality of this information.');
      }
      if (field.key === 'showCredential' && input.value === true && record.data.showCredential !== true) {
        return deny('Only the provider can publish this credential.');
      }
      if (field.key === 'entityKind' && input.value !== record.data.entityKind) {
        return deny('Only the provider can change between an individual and an organization profile.');
      }

      const previous = (attributeKey ? record.attributes[attributeKey] : record.data[field.key]) ?? null;
      const saved = await saveProviderRecordTx(
        tx,
        { userId: actor.userId, organizationId: org },
        entity,
        {
          ...(def.singleton ? {} : { id: record.id }),
          data: attributeKey ? {} : { [field.key]: input.value },
          ...(attributeKey ? { attributes: { [attributeKey]: input.value } } : {})
        },
        { source: 'operations_correction', sourceRef: reason.slice(0, 1000) },
        true
      );
      const after = await loadProviderBundle(tx, org, true);
      const updated = after.records[entity].find((r) => r.id === saved.id);
      if (!updated) return missing();
      const next = (attributeKey ? updated.attributes[attributeKey] : updated.data[field.key]) ?? null;
      if (JSON.stringify(normalizeCorrection(previous)) === JSON.stringify(normalizeCorrection(next))) {
        return invalid('The corrected value is the same as the current value.');
      }

      if (before.state.verificationStatus === 'verified' || before.state.verificationStatus === 'under_review') {
        await tx.update(s.providerEcosystemState).set({
          verificationStatus: 'requires_renewal',
          verificationReason: `Operations corrected provider information: ${reason}`.slice(0, 2000),
          updatedAt: new Date()
        }).where(eq(s.providerEcosystemState.organizationId, org));
        await tx.update(s.providerProfiles).set({ verificationStatus: 'unverified' })
          .where(eq(s.providerProfiles.organizationId, org));
      }

      const changes = Object.keys({ ...record.data, ...updated.data })
        .filter((key) => JSON.stringify(normalizeCorrection(record.data[key])) !== JSON.stringify(normalizeCorrection(updated.data[key])))
        .map((key) => {
          const definition = def.fields.find((f) => f.key === key);
          return {
            field: key,
            previous: record.data[key] ?? null,
            next: updated.data[key] ?? null,
            sensitive: !definition || definition.type === 'secret' || definition.privacy === 'secret' ||
              definition.privacy === 'private' || entity === 'documents' ||
              (entity === 'experience' && record.data.confidentiality === 'confidential')
          };
        });
      if (attributeKey) {
        changes.push({ field: input.field, previous, next, sensitive: true });
      }
      const auditChanges = changes.map((change) => change.sensitive
        ? {
            field: change.field,
            encrypted: encryptProviderText(
              JSON.stringify({ previous: change.previous, next: change.next }),
              secretContext(org, entity, saved.id, `audit.${change.field}`)
            )
          }
        : { field: change.field, previous: change.previous, next: change.next });

      await audit(tx, {
        organizationId: org,
        actorUserId: actor.userId,
        action: 'operations.field_corrected',
        entityType: entity,
        entityId: saved.id,
        reason,
        details: { changes: auditChanges }
      });
      await notifyOrg(tx, {
        organizationId: org,
        category: 'verification',
        title: 'Blinkera corrected your provider profile',
        body: `${def.en}: ${field.en} — ${reason}`,
        href: '/provider/workspace/verification',
        actorUserId: actor.userId
      });
      return { id: saved.id, entity, field: input.field };
    });
  } catch (error) {
    return wrapValidation(error);
  }
}

function normalizeCorrection(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return null;
  if (Array.isArray(value) && value.length === 0) return null;
  return value;
}

export async function listEcoOpsOpportunities(db: EcoDb, actor: EcoActor) {
  await requireOps(db, actor.userId);
  const rows = await db.select({
    id: s.opportunities.id,
    title: s.opportunities.title,
    status: s.opportunities.status,
    category: s.opportunities.categorySlug,
    createdAt: s.opportunities.createdAt
  }).from(s.opportunities).orderBy(desc(s.opportunities.createdAt)).limit(200);
  return rows;
}

export async function getEcoOpsOpportunity(db: EcoDb, actor: EcoActor, opportunityId: string) {
  await requireOps(db, actor.userId);
  return opportunityWorkspace(db, opportunityId);
}

export async function getEcoBuyerOpportunity(db: EcoDb, actor: EcoActor, opportunityId: string) {
  const row = await loadOpportunity(db, opportunityId);
  const m = await membershipOf(db, actor.userId, actor.organizationId);
  const { roleAllows } = await import('@blinkera/domain/authorization');
  if (!m || m.kind !== 'customer' || actor.organizationId !== row.buyerOrganizationId || !roleAllows(m.role, 'project:read')) {
    return missing('Opportunity not found.');
  }
  return {
    opportunity: {
      id: row.opportunity.id,
      title: row.opportunity.title,
      status: row.opportunity.status,
      category: row.opportunity.categorySlug
    },
    requirements: requirementView(row)
  };
}

function requirementView(row: Awaited<ReturnType<typeof loadOpportunity>>) {
  const r = row.requirements;
  return {
    ...criteriaFromRow(r),
    budgetVisible: r?.budgetVisible ?? false,
    proposalDeadline: iso(r?.proposalDeadline),
    constraints: Array.isArray(r?.constraints) ? r!.constraints as string[] : [],
    responseInformation: r?.responseInformation ?? '',
    publicSummary: r?.publicSummary ?? ''
  };
}

async function opportunityWorkspace(db: EcoDb, opportunityId: string) {
  const row = await loadOpportunity(db, opportunityId);
  const providers = await db.select({
    id: s.organization.id,
    profileId: s.providerProfiles.organizationId
  }).from(s.organization)
    .leftJoin(s.providerProfiles, eq(s.providerProfiles.organizationId, s.organization.id))
    .where(eq(s.organization.kind, 'provider'));
  const existing = await db.select().from(s.opportunityMatches).where(eq(s.opportunityMatches.opportunityId, opportunityId));
  const results = [];
  const loadBundle = createProviderBundleLoader(db, providers.map((p) => p.id));
  const matchOpportunity = toMatchOpportunity(row);
  const matchWriter = await createMatchHistoryWriter(db, matchOpportunity);
  for (const p of providers) {
    const bundle = await loadBundle(p.id);
    const match = p.profileId
      ? matchWriter.record(bundle)
      : matchProviderIntelligence(toIntelligence(bundle), matchOpportunity);
    const current = existing.find((m) => m.providerOrganizationId === p.id);
    results.push({
      organizationId: p.id,
      name: bundle.name,
      invitationStatus: current?.status ?? null,
      match
    });
  }
  await matchWriter.flush();
  const history = await db.select({
    id: s.providerMatchHistory.id,
    organizationId: s.providerMatchHistory.organizationId,
    eligibility: s.providerMatchHistory.eligibility,
    score: s.providerMatchHistory.score,
    algorithmVersion: s.providerMatchHistory.algorithmVersion,
    evidence: s.providerMatchHistory.evidence,
    providerName: s.organization.name,
    createdAt: s.providerMatchHistory.createdAt
  }).from(s.providerMatchHistory)
    .leftJoin(s.organization, eq(s.organization.id, s.providerMatchHistory.organizationId))
    .where(eq(s.providerMatchHistory.opportunityId, opportunityId))
    .orderBy(desc(s.providerMatchHistory.createdAt)).limit(200);

  const questions = await db.select().from(s.providerOpportunityQuestions)
    .where(eq(s.providerOpportunityQuestions.opportunityId, opportunityId))
    .orderBy(desc(s.providerOpportunityQuestions.createdAt));

  return {
    opportunity: {
      id: row.opportunity.id,
      title: row.opportunity.title,
      status: row.opportunity.status,
      category: row.opportunity.categorySlug
    },
    requirements: requirementView(row),
    providers: results.sort((a, b) => compareIntelligenceMatches(a.match, b.match)),
    history,
    questions
  };
}

export async function inviteEcoProvider(db: EcoDb, actor: EcoActor, opportunityId: string, organizationId: string) {
  return db.transaction(async (tx) => {
    await requireOps(tx, actor.userId);
    await lockKey(tx, `invite:${opportunityId}:${organizationId}`);
    const row = await loadOpportunity(tx, opportunityId);
    if (row.opportunity.status !== 'published') conflict('Only published opportunities can receive invitations.');
    const bundle = await loadProviderBundle(tx, organizationId);
    const match = await persistMatch(tx, bundle, toMatchOpportunity(row));
    if (match.eligibility === 'ineligible') conflict('An ineligible provider cannot be invited.');
    await tx.insert(s.opportunityMatches).values({
      opportunityId,
      providerOrganizationId: organizationId,
      eligibilityReason: match.explanation.en.slice(0, 240),
      status: 'invited'
    }).onConflictDoUpdate({
      target: [s.opportunityMatches.opportunityId, s.opportunityMatches.providerOrganizationId],
      set: { status: 'invited' }
    });
    await notifyOrg(tx, {
      organizationId,
      category: 'opportunities',
      title: 'Invitation to an opportunity',
      body: row.opportunity.title,
      href: `/provider/workspace/opportunities?id=${opportunityId}`,
      actorUserId: actor.userId
    });
    await audit(tx, {
      organizationId, actorUserId: actor.userId, action: 'opportunity.invited',
      entityType: 'opportunity', entityId: opportunityId
    });
    return { invited: true };
  });
}

export async function updateEcoCategoryMapping(
  db: EcoDb,
  actor: EcoActor,
  input: { category: string; capability: string; removeId?: string }
) {
  const staff = await requireOps(db, actor.userId);
  void staff;
  if (input.removeId) {
    await db.delete(s.providerCategoryCapabilities).where(eq(s.providerCategoryCapabilities.id, input.removeId));
    return { removed: true };
  }
  const capability = input.capability.trim();
  if (capability.length < 2 || capability.length > 80) invalid('Enter a capability of 2 to 80 characters.');
  const [category] = await db.select().from(s.categories).where(eq(s.categories.slug, input.category)).limit(1);
  if (!category || !category.parentSlug) invalid('Select a valid category.');
  await db.insert(s.providerCategoryCapabilities).values({
    categorySlug: input.category, capability, createdBy: actor.userId
  }).onConflictDoNothing();
  return { saved: true };
}

export async function getEcoDashboard(db: EcoDb, actor: EcoActor) {
  const access = await requireProvider(db, actor, 'read');
  const org = access.organizationId;
  const bundle = await loadProviderBundle(db, org);
  const opportunities = await listEcoOpportunities(db, actor);
  const proposals = await db.select().from(s.proposals).where(eq(s.proposals.providerOrganizationId, org));
  const proposalIds = proposals.map((p) => p.id);
  const negotiations = proposalIds.length
    ? await db.select().from(s.negotiationThreads).where(inArray(s.negotiationThreads.proposalId, proposalIds))
    : [];
  const agreements = proposalIds.length
    ? await db.select({ agreement: s.agreements, lifecycle: s.providerAgreementLifecycle })
        .from(s.agreements)
        .leftJoin(s.providerAgreementLifecycle, eq(s.providerAgreementLifecycle.agreementId, s.agreements.id))
        .where(inArray(s.agreements.proposalId, proposalIds))
    : [];
  const activity = await db.select().from(s.providerActivity).where(eq(s.providerActivity.organizationId, org));
  const notifications = await db.select().from(s.notifications).where(and(
    eq(s.notifications.recipientUserId, actor.userId),
    eq(s.notifications.organizationId, org),
    isNull(s.notifications.deletedAt)
  )).orderBy(desc(s.notifications.createdAt)).limit(10);

  const unreadNotifications = await db.select({ id: s.notifications.id }).from(s.notifications).where(and(
    eq(s.notifications.recipientUserId, actor.userId),
    eq(s.notifications.organizationId, org),
    isNull(s.notifications.deletedAt),
    isNull(s.notifications.readAt)
  ));
  const unreadMessages = await countUnreadMessagesForUser(db, {
    userId: actor.userId, organizationId: org, isStaff: false
  });
  const questions = await db.select().from(s.providerOpportunityQuestions)
    .where(eq(s.providerOpportunityQuestions.organizationId, org));

  const submittedIds = new Set<string>();
  if (proposalIds.length) {
    const events = await db.select().from(s.proposalEvents).where(and(
      inArray(s.proposalEvents.proposalId, proposalIds),
      eq(s.proposalEvents.eventType, 'submitted')
    ));
    for (const e of events) submittedIds.add(e.proposalId);
  }
  for (const p of proposals) if (p.status !== 'draft' && p.status !== 'withdrawn') submittedIds.add(p.id);

  const respondedIds = new Set<string>();
  for (const a of agreements) {
    if (a.lifecycle?.buyerAcceptedAt) respondedIds.add(a.agreement.proposalId);
  }
  for (const q of questions) {
    if (q.authorKind === 'customer' && q.proposalId && submittedIds.has(q.proposalId)) respondedIds.add(q.proposalId);
  }
  if (negotiations.length) {
    const customerThreads = await db.selectDistinct({ threadId: s.negotiationMessages.threadId })
      .from(s.negotiationMessages)
      .where(and(
        inArray(s.negotiationMessages.threadId, negotiations.map((n) => n.id)),
        eq(s.negotiationMessages.authorKind, 'customer')
      ));
    const respondedThreads = new Set(customerThreads.map((m) => m.threadId));
    for (const n of negotiations) {
      if (respondedThreads.has(n.id)) respondedIds.add(n.proposalId);
    }
  }

  const responseTimes: number[] = [];
  for (const q of questions.filter((q) => q.authorKind !== 'provider')) {
    const reply = questions
      .filter((r) => r.authorKind === 'provider' && r.parentId === q.id)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
    if (reply) responseTimes.push(reply.createdAt.getTime() - q.createdAt.getTime());
  }

  const completed = agreements.filter((a) => a.lifecycle?.completedAt);
  const recorded = agreements.filter((a) => a.agreement.status === 'recorded');
  const activeAgreements = recorded.filter((a) => !a.lifecycle?.completedAt);
  const timed = completed.filter((a) => a.lifecycle?.onTime !== null && a.lifecycle?.onTime !== undefined);
  const buyers = new Map<string, number>();
  const proposalsById = new Map(proposals.map((p) => [p.id, p]));
  const completedOpportunities = await loadOpportunities(db, completed.map((a) => proposalsById.get(a.agreement.proposalId)!.opportunityId));
  for (const a of completed) {
    const p = proposalsById.get(a.agreement.proposalId)!;
    const row = completedOpportunities.get(p.opportunityId) ?? await loadOpportunity(db, p.opportunityId);
    buyers.set(row.buyerOrganizationId, (buyers.get(row.buyerOrganizationId) ?? 0) + 1);
  }

  const pct = (a: number, b: number) => b > 0 ? Math.round((a / b) * 100) : null;
  const relevant = opportunities.filter((o) => !o.closed && !o.expired && !o.dismissed && o.match.eligibility !== 'ineligible');

  return {
    name: bundle.name,
    quality: evaluateProviderQuality(toIntelligence(bundle)),
    verificationStatus: bundle.state.verificationStatus,
    accountStatus: bundle.state.accountStatus,
    listingStatus: bundle.listingStatus,
    onboardingCompleted: Boolean(bundle.state.onboardingCompletedAt),
    availability: {
      status: asText(bundle.records.availability[0]!.data.status),
      updatedAt: bundle.records.availability[0]!.updatedAt
    },
    overview: {
      activeOpportunities: relevant.length,
      newOpportunities: relevant.filter((o) => !o.viewed).length,
      submittedProposals: submittedIds.size,
      pendingProposals: proposals.filter((p) => ['submitted', 'under_review'].includes(p.status)).length,
      shortlisted: proposals.filter((p) => p.status === 'shortlisted').length,
      negotiations: negotiations.filter((n) => n.status === 'open').length,
      activeAgreements: activeAgreements.length,
      completedEngagements: completed.length,
      unreadMessages: unreadMessages + questions.filter((q) => q.authorKind !== 'provider' && !q.readAt).length,
      unreadNotifications: unreadNotifications.length
    },
    performance: {
      profileViews: activity.filter((a) => a.kind === 'profile_view').length,
      qualifiedOpportunityViews: activity.filter((a) => a.kind === 'qualified_opportunity_view').length,
      proposalSubmissionRate: pct(
        activity.filter((a) => a.kind === 'qualified_opportunity_view' &&
          proposals.some((p) => p.opportunityId === a.opportunityId && submittedIds.has(p.id))).length,
        activity.filter((a) => a.kind === 'qualified_opportunity_view').length
      ),
      buyerResponseRate: pct(respondedIds.size, submittedIds.size),
      proposalAcceptanceRate: pct(proposals.filter((p) => p.status === 'accepted').length, submittedIds.size),
      averageResponseHours: responseTimes.length
        ? Number((responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length / 3600000).toFixed(1))
        : null,
      completionRate: pct(completed.length, completed.length + agreements.filter((a) => a.agreement.status === 'cancelled' && a.agreement.recordedAt).length + activeAgreements.length),
      onTimeRate: pct(timed.filter((a) => a.lifecycle?.onTime).length, timed.length),
      rating: bundle.reviews.length
        ? Number((bundle.reviews.reduce((sum, r) => sum + r.rating, 0) / bundle.reviews.length).toFixed(2))
        : null,
      reviewCount: bundle.reviews.length,
      repeatBuyers: completed.length ? [...buyers.values()].filter((n) => n > 1).length : null
    },
    recommended: relevant.slice(0, 5).map((o) => ({
      id: o.id, title: o.title, score: o.match.score, eligibility: o.match.eligibility, explanation: o.match.explanation
    })),
    notifications: notifications.map((n) => ({
      id: n.id, kind: n.kind, title: n.title, body: n.body, href: n.href, createdAt: iso(n.createdAt), read: Boolean(n.readAt)
    }))
  };
}

export async function getEcoNotificationPreferences(db: EcoDb, actor: EcoActor) {
  const [row] = await db.select().from(s.providerNotificationPreferences)
    .where(eq(s.providerNotificationPreferences.userId, actor.userId)).limit(1);
  return {
    opportunities: row?.opportunities ?? true,
    commercial: row?.commercial ?? true,
    verification: row?.verification ?? true
  };
}

export async function setEcoNotificationPreferences(
  db: EcoDb,
  actor: EcoActor,
  input: { opportunities: boolean; commercial: boolean; verification: boolean }
) {
  const values = z.object({
    opportunities: z.boolean(), commercial: z.boolean(), verification: z.boolean()
  }).strict().parse(input);
  await db.insert(s.providerNotificationPreferences).values({ userId: actor.userId, ...values })
    .onConflictDoUpdate({
      target: s.providerNotificationPreferences.userId,
      set: { ...values, updatedAt: new Date() }
    });
  return values;
}
