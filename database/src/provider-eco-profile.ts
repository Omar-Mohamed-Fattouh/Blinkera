import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  asList,
  asText,
  capacityFieldsFor,
  EcoValidationError,
  ecoOnboardingSteps,
  entityDef,
  hasValue,
  offeringFieldsFor,
  validateEcoConsistency,
  validateEcoFields,
  fieldVisible,
  type EcoData,
  type EcoEntityKey,
  type EcoField
} from '@blinkera/domain/provider-ecosystem';
import { evaluateProviderQuality, type IntelligenceProfile } from '@blinkera/domain/provider-intelligence';
import { syncPublishedMatchesForProvider } from './opportunities';
import { transitionProviderProfile } from './providers';
import { roleAllows } from '@blinkera/domain/authorization';
import * as s from './schema';
import {
  audit, conflict, deny, ecoTable, encryptProviderBytes, encryptProviderText, ensureProvider,
  hash, invalid, isOps, loadProviderBundle, lockProvider, membershipOf, missing,
  notifyOps, projectPublicProvider, providerCategories, ProviderEcoError, requireOps, requireProvider,
  secretContext, single,
  type EcoActor, type EcoDb, type ProviderBundle, type Row
} from './provider-eco-core';

export function toIntelligence(bundle: ProviderBundle, responseRate?: number | null): IntelligenceProfile {
  return {
    organizationId: bundle.organizationId,
    name: bundle.name,
    listingStatus: bundle.listingStatus,
    accountStatus: bundle.state.accountStatus,
    verificationStatus: bundle.state.verificationStatus,
    records: bundle.records,
    files: bundle.files,
    reviews: bundle.reviews,
    responseRate
  };
}

export function wrapValidation(error: unknown): never {
  if (error instanceof EcoValidationError) throw new ProviderEcoError('invalid', error.message, error.field);
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    throw new ProviderEcoError('invalid', issue ? `${issue.path.join('.')}: ${issue.message}` : 'Invalid input.', issue?.path.join('.'));
  }
  throw error;
}

export type ProvenanceInput = {
  source: 'provider_reported' | 'ai_assisted' | 'document_extraction' | 'operations_correction' | 'completed_engagement';
  sourceRef?: string;
  confidence?: number | null;
};

export const saveRecordSchema = z.object({
  entity: z.string(),
  id: z.uuid().optional(),
  data: z.record(z.string(), z.unknown()),
  attributes: z.record(z.string(), z.unknown()).optional(),
  publicFields: z.array(z.string().max(100)).max(100).optional(),
  expectedUpdatedAt: z.string().nullable().optional()
}).strict();

export async function saveProviderRecord(
  db: EcoDb,
  actor: EcoActor,
  entity: EcoEntityKey,
  input: {
    id?: string;
    data: Record<string, unknown>;
    attributes?: Record<string, unknown>;
    publicFields?: string[];
    expectedUpdatedAt?: string | null;
  },
  provenance: ProvenanceInput = { source: 'provider_reported' }
) {
  try {
    return await db.transaction(async (tx) => saveProviderRecordTx(tx, actor, entity, input, provenance));
  } catch (error) {
    return wrapValidation(error);
  }
}

export async function saveProviderRecordTx(
  db: EcoDb,
  actor: EcoActor,
  entity: EcoEntityKey,
  input: {
    id?: string;
    data: Record<string, unknown>;
    attributes?: Record<string, unknown>;
    publicFields?: string[];
    expectedUpdatedAt?: string | null;
  },
  provenance: ProvenanceInput = { source: 'provider_reported' },
  operationsCorrection = false
) {
  let access: Awaited<ReturnType<typeof requireProvider>>;
  if (operationsCorrection) {
    await requireOps(db, actor.userId);
    if (!actor.organizationId) return deny();
    if (await membershipOf(db, actor.userId, actor.organizationId)) {
      return deny('You cannot correct a provider organization you belong to.');
    }
    const [org] = await db.select({ kind: s.organization.kind }).from(s.organization)
      .where(eq(s.organization.id, actor.organizationId)).limit(1);
    if (org?.kind !== 'provider') return missing('Provider not found.');
    access = { userId: actor.userId, organizationId: actor.organizationId, role: 'operations', manager: true };
  } else {
    access = await requireProvider(db, actor, 'manage');
  }
  const org = access.organizationId;
  await lockProvider(db, org);
  await ensureProvider(db, org, access.userId);
  const bundle = await loadProviderBundle(db, org, true);
  const def = entityDef(entity);
  const existing = def.singleton
    ? bundle.records[entity][0]
    : input.id ? bundle.records[entity].find((r) => r.id === input.id) : undefined;
  if (!def.singleton && input.id && !existing) missing();

  if (input.expectedUpdatedAt && existing?.updatedAt && input.expectedUpdatedAt !== existing.updatedAt) {
    conflict('This information was changed by another user. Reload and try again.');
  }

  const existingData = existing?.data ?? {};
  const defaults: EcoData = {};
  for (const field of def.fields) {
    if (field.default !== undefined) defaults[field.key] = field.default;
  }

  // Secret fields returned as masked values must not overwrite the stored secret.
  const incoming = { ...input.data };
  for (const field of def.fields) {
    if (field.type === 'secret' && incoming[field.key] === '••••') delete incoming[field.key];
  }

  const data = validateEcoFields(def.fields, incoming, {
    partial: true,
    existing: { ...defaults, ...existingData }
  });

  if (entity === 'identity') {
    const types = await db.select().from(s.providerTypes).where(eq(s.providerTypes.active, true));
    const known = new Set(types.map((t) => t.slug));
    const type = asText(data.providerTypeSlug);
    if (type && !known.has(type)) invalid('Unknown provider type.', 'providerTypeSlug');
    for (const secondary of asList(data.secondaryTypes)) {
      if (!known.has(secondary)) invalid('Unknown additional provider type.', 'secondaryTypes');
    }
    if (data.entityKind === 'individual') {
      // Individuals are not required to provide company registration information.
      for (const key of ['registrationNumber', 'legalEntityType', 'registrationStatus']) {
        if (key in incoming && hasValue(data[key])) {
          invalid('Company registration fields apply to organizations only.', key);
        }
      }
    }
  }

  // Preserve previously saved identity details when switching account types.
  // Public projections omit identity fields that do not apply to the current type.
  for (const field of def.fields) {
    if (!fieldVisible(field, data) && hasValue(data[field.key])) {
      if (entity === 'identity' && data.entityKind === 'individual') {
        if (field.key in incoming && JSON.stringify(normalize(existingData[field.key])) !== JSON.stringify(normalize(data[field.key]))) {
          invalid(`${field.en} does not apply to this provider account.`, field.key);
        }
      } else if (entity === 'offerings') {
        if (field.key in incoming && hasValue(incoming[field.key] as never)) {
          invalid(`${field.en} does not apply to this offering type.`, field.key);
        }
        data[field.key] = ['list', 'urls', 'categories', 'offerings'].includes(field.type) ? [] : null;
      }
    }
  }

  validateEcoConsistency(entity, data);

  const categoryValues = new Set<string>();
  for (const field of def.fields) {
    if (field.type === 'category' && hasValue(data[field.key])) categoryValues.add(asText(data[field.key]));
    if (field.type === 'categories') for (const c of asList(data[field.key])) categoryValues.add(c);
  }
  if (categoryValues.size) {
    const rows = await db.select().from(s.categories).where(inArray(s.categories.slug, [...categoryValues]));
    for (const category of categoryValues) {
      const row = rows.find((r) => r.slug === category);
      if (!row || !row.active || !row.parentSlug) invalid(`Unknown or unavailable category: ${category}`, 'category');
    }
  }

  const id = def.singleton ? org : existing?.id ?? randomUUID();
  for (const related of asList(data.relatedOfferings)) {
    if (related === id || !bundle.records.offerings.some((o) => o.id === related)) {
      invalid('Related offering does not belong to this provider.', 'relatedOfferings');
    }
  }

  let attributes: EcoData = { ...(existing?.attributes ?? {}) };
  let attributeFields: EcoField[] = [];
  if (entity === 'capacity' || entity === 'offerings') {
    const identity = single(bundle, 'identity');
    attributeFields = entity === 'capacity'
      ? capacityFieldsFor({
          providerType: asText(identity.providerTypeSlug) || null,
          secondaryTypes: asList(identity.secondaryTypes),
          categories: providerCategories(bundle)
        })
      : offeringFieldsFor({ categories: hasValue(data.category) ? [asText(data.category)] : [] });
    if (input.attributes) {
      attributes = validateEcoFields(attributeFields, input.attributes, { partial: true, existing: attributes });
    }
  } else if (input.attributes && Object.keys(input.attributes).length) {
    invalid('This section does not support additional attributes.');
  }

  let publicFields = existing?.publicFields ?? [];
  if (input.publicFields) {
    const allowed = new Set<string>();
    for (const field of def.fields) {
      if (field.privacy === 'secret' || field.type === 'secret') continue;
      allowed.add(field.key);
      allowed.add(`-${field.key}`);
    }
    for (const field of attributeFields) {
      allowed.add(`attributes.${field.key}`);
      allowed.add(`-attributes.${field.key}`);
    }
    for (const key of input.publicFields) {
      if (!allowed.has(key)) invalid(`This field cannot be made public: ${key}`, key);
    }
    publicFields = [...new Set(input.publicFields)];
  }

  if (entity === 'capabilities') {
    const title = asText(data.title);
    if (bundle.records.capabilities.some((c) => c.id !== id && asText(c.data.title).toLowerCase() === title.toLowerCase())) {
      conflict('This capability already exists.');
    }
  }
  if (entity === 'experience' && existing?.meta.sourceAgreementId) {
    // Keep linked engagement records consistent with the source agreement.
    if (data.visibility === 'public' && data.confidentiality !== 'confidential' && !existing.meta.clientConfirmedAt) {
      invalid('Publish platform engagement history as a confidential, anonymized record unless the client has confirmed it.', 'visibility');
    }
  }

  if (entity === 'experience' && data.confidentiality === 'confidential') {
    const publicSummary = asText(data.publicSummary).toLowerCase();
    const client = asText(data.clientName).toLowerCase();
    if (client && publicSummary.includes(client)) {
      invalid('The anonymized summary must not contain the client name.', 'publicSummary');
    }
  }

  const values: Row = { publicFields, updatedAt: new Date() };
  for (const field of def.fields) {
    const value = data[field.key] ?? null;
    if (field.type === 'secret') {
      values[`${field.key}Encrypted`] = hasValue(value)
        ? encryptProviderText(asText(value), secretContext(org, entity, id, field.key))
        : null;
    } else {
      values[field.key] = value;
    }
  }
  if (entity === 'capacity' || entity === 'offerings') values.attributes = attributes;

  const changed: string[] = [];
  for (const field of def.fields) {
    if (JSON.stringify(normalize(existingData[field.key])) !== JSON.stringify(normalize(data[field.key]))) {
      changed.push(field.key);
    }
  }
  const changedAttributes: string[] = [];
  for (const key of new Set([...Object.keys(existing?.attributes ?? {}), ...Object.keys(attributes)])) {
    if (JSON.stringify(normalize(existing?.attributes[key])) !== JSON.stringify(normalize(attributes[key]))) {
      changedAttributes.push(`attributes.${key}`);
    }
  }

  const substantiveChange = changed.some((key) => key !== 'visibility' && key !== 'showCredential') || changedAttributes.length > 0;
  if (!def.singleton && existing && substantiveChange) {
    values.verificationStatus = 'provider_reported';
    values.verifiedBy = null;
    values.verifiedAt = null;
    values.verificationNote = '';
    if (entity === 'experience') {
      values.clientConfirmedAt = null;
      values.clientConfirmedBy = null;
    }
  }

  const table = ecoTable(entity);
  const [stored] = def.singleton
    ? await db.select().from(table).where(eq(table.organizationId, org)).limit(1)
    : await db.select().from(table).where(and(eq(table.id, id), eq(table.organizationId, org))).limit(1);

  if (stored) {
    await db.update(table).set(values).where(
      def.singleton ? eq(table.organizationId, org) : and(eq(table.id, id), eq(table.organizationId, org))
    );
  } else {
    await db.insert(table).values({
      ...values,
      ...(def.singleton ? {} : { id }),
      organizationId: org,
      createdBy: access.userId
    });
  }

  await syncLegacy(db, org, access.userId, entity, id, data, existingData, Boolean(existing && (def.singleton ? stored : true)), substantiveChange);

  if (entity === 'documents' && !stored) {
    const previous = [...bundle.records.documents].reverse().find((d) =>
      d.id !== id &&
      d.data.documentKind === data.documentKind &&
      asText(d.data.title).trim().toLowerCase() === asText(data.title).trim().toLowerCase() &&
      d.meta.renewalStatus !== 'renewed'
    );
    if (previous) {
      await db.update(s.providerDocumentDetails).set({ renewsDocumentId: previous.id })
        .where(eq(s.providerDocumentDetails.id, id));
    }
  }

  const provenanceFields = [...changed, ...changedAttributes];
  if (provenanceFields.length) {
    await db.insert(s.providerFieldProvenance).values(provenanceFields.map((field) => ({
      organizationId: org,
      entityType: entity,
      entityId: id,
      field,
      source: provenance.source,
      sourceRef: provenance.sourceRef ?? '',
      confidence: provenance.confidence ?? null,
      actorUserId: access.userId
    })));
  }

  // Changing legal identity requires a new verification review.
  if (entity === 'identity' && bundle.state.verificationStatus === 'verified' &&
      changed.some((key) => ['legalName', 'registrationNumber', 'entityKind', 'providerTypeSlug'].includes(key))) {
    await db.update(s.providerEcosystemState).set({
      verificationStatus: 'requires_renewal',
      verificationReason: 'Business identity changed after verification.'
    }).where(eq(s.providerEcosystemState.organizationId, org));
    await db.update(s.providerProfiles).set({ verificationStatus: 'unverified' }).where(eq(s.providerProfiles.organizationId, org));
  }

  await touchState(db, org);
  await audit(db, {
    organizationId: org,
    actorUserId: access.userId,
    action: stored ? 'record.updated' : 'record.created',
    entityType: entity,
    entityId: id,
    details: { changedFields: provenanceFields, visibilityChanged: JSON.stringify(existing?.publicFields ?? []) !== JSON.stringify(publicFields) }
  });

  if (['specializations', 'offerings', 'capabilities', 'overview'].includes(entity) && bundle.listingStatus === 'listed') {
    await syncPublishedMatchesForProvider(db, { providerOrganizationId: org, actorUserId: access.userId });
  }
  return { id, entity };
}

function normalize(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return null;
  if (Array.isArray(value) && value.length === 0) return null;
  return value;
}

export async function touchState(db: EcoDb, org: string) {
  await db.insert(s.providerEcosystemState).values({ organizationId: org }).onConflictDoUpdate({
    target: s.providerEcosystemState.organizationId,
    set: { revision: sql`${s.providerEcosystemState.revision} + 1`, updatedAt: new Date() }
  });
}

async function syncLegacy(
  db: EcoDb,
  org: string,
  userId: string,
  entity: EcoEntityKey,
  id: string,
  data: EcoData,
  previous: EcoData,
  existed: boolean,
  substantiveChange: boolean
) {
  const now = new Date();
  if (entity === 'identity') {
    await db.update(s.providerProfiles).set({
      providerTypeSlug: asText(data.providerTypeSlug) || null,
      legalName: asText(data.legalName),
      websiteUrl: asText(data.websiteUrl),
      hqCountry: asText(data.hqCountry),
      hqCity: asText(data.hqCity),
      yearEstablished: hasValue(data.yearEstablished) ? Number(data.yearEstablished) : null,
      employeeBand: asText(data.employeeBand),
      serviceArea: asText(data.serviceArea),
      updatedByUserId: userId,
      updatedAt: now
    }).where(eq(s.providerProfiles.organizationId, org));
  } else if (entity === 'overview') {
    await db.update(s.providerProfiles).set({
      summary: asText(data.summary),
      updatedByUserId: userId,
      updatedAt: now
    }).where(eq(s.providerProfiles.organizationId, org));
  } else if (entity === 'specializations') {
    await db.delete(s.providerProfileCategories).where(eq(s.providerProfileCategories.organizationId, org));
    const categories = [...new Set([...asList(data.primaryCategories), ...asList(data.secondaryCategories)])];
    if (categories.length) {
      await db.insert(s.providerProfileCategories).values(categories.map((categorySlug) => ({ organizationId: org, categorySlug })));
    }
  } else if (entity === 'capabilities') {
    if (hasValue(previous.title)) {
      await db.delete(s.providerProfileCapabilities).where(and(
        eq(s.providerProfileCapabilities.organizationId, org),
        eq(s.providerProfileCapabilities.capability, asText(previous.title))
      ));
    }
    await db.insert(s.providerProfileCapabilities).values({ organizationId: org, capability: asText(data.title) }).onConflictDoNothing();
  } else if (entity === 'experience') {
    const confidential = data.confidentiality === 'confidential';
    const values = {
      title: asText(data.title),
      categorySlug: asText(data.category) || null,
      customerVisibleSummary: confidential ? asText(data.publicSummary).slice(0, 1000) : asText(data.description).slice(0, 1000),
      completedAt: hasValue(data.completionDate) ? new Date(`${asText(data.completionDate)}T00:00:00Z`) : null
    };
    if (existed) {
      await db.update(s.providerWorkHistory).set({
        ...values,
        ...(substantiveChange ? { verifiedCompletion: false } : {})
      }).where(and(eq(s.providerWorkHistory.id, id), eq(s.providerWorkHistory.organizationId, org)));
    } else {
      await db.insert(s.providerWorkHistory).values({ id, organizationId: org, ...values });
    }
  } else if (entity === 'portfolio') {
    const values = {
      title: asText(data.title),
      summary: asText(data.description).slice(0, 1000),
      industry: asText(data.industry),
      categorySlug: asText(data.category) || null,
      externalUrl: asText(data.externalUrl),
      published: data.visibility === 'public',
      updatedAt: now
    };
    if (existed) {
      await db.update(s.providerPortfolioItems).set(values)
        .where(and(eq(s.providerPortfolioItems.id, id), eq(s.providerPortfolioItems.organizationId, org)));
    } else {
      await db.insert(s.providerPortfolioItems).values({ id, organizationId: org, createdByUserId: userId, ...values });
    }
  } else if (entity === 'documents') {
    const values = {
      title: asText(data.title),
      documentKind: asText(data.documentKind),
      notes: asText(data.notes),
      expiresAt: hasValue(data.expirationDate) ? new Date(`${asText(data.expirationDate)}T23:59:59Z`) : null,
      updatedAt: now
    };
    if (existed) {
      await db.update(s.providerVerificationDocuments).set({
        ...values,
        ...(substantiveChange ? { status: 'submitted', reviewedAt: null, reviewedByUserId: null, reviewNotes: '' } : {})
      }).where(and(eq(s.providerVerificationDocuments.id, id), eq(s.providerVerificationDocuments.organizationId, org)));
    } else {
      await db.insert(s.providerVerificationDocuments).values({
        id, organizationId: org, submittedByUserId: userId, status: 'submitted', storageRef: '', ...values
      });
    }
  }
}

export async function deleteProviderRecord(db: EcoDb, actor: EcoActor, entity: EcoEntityKey, id: string) {
  return db.transaction(async (tx) => {
    const access = await requireProvider(tx, actor, 'manage');
    const org = access.organizationId;
    if (entityDef(entity).singleton) invalid('This section cannot be deleted.');
    await lockProvider(tx, org);
    const bundle = await loadProviderBundle(tx, org);
    const record = bundle.records[entity].find((r) => r.id === id);
    if (!record) return missing();

    if (entity === 'offerings') {
      const [used] = await tx.select({ id: s.providerProposalLineItems.id }).from(s.providerProposalLineItems)
        .where(eq(s.providerProposalLineItems.offeringId, id)).limit(1);
      if (used) conflict('This offering is referenced by a proposal. Set it to private or unavailable instead.');
      // Remove references from other catalog and history records.
      for (const other of ['offerings', 'experience', 'portfolio'] as const) {
        for (const row of bundle.records[other]) {
          const related = asList(row.data.relatedOfferings);
          if (related.includes(id)) {
            const table = ecoTable(other);
            await tx.update(table).set({ relatedOfferings: related.filter((r) => r !== id) }).where(eq(table.id, row.id));
          }
        }
      }
    }

    const files = await tx.select({ id: s.providerFiles.id }).from(s.providerFiles).where(and(
      eq(s.providerFiles.organizationId, org),
      eq(s.providerFiles.entityType, entity),
      eq(s.providerFiles.entityId, id)
    ));
    if (files.length) {
      await tx.delete(s.providerFiles).where(inArray(s.providerFiles.id, files.map((f) => f.id)));
    }
    const table = ecoTable(entity);
    await tx.delete(table).where(and(eq(table.id, id), eq(table.organizationId, org)));
    if (entity === 'experience') await tx.delete(s.providerWorkHistory).where(and(eq(s.providerWorkHistory.id, id), eq(s.providerWorkHistory.organizationId, org)));
    if (entity === 'portfolio') await tx.delete(s.providerPortfolioItems).where(and(eq(s.providerPortfolioItems.id, id), eq(s.providerPortfolioItems.organizationId, org)));
    if (entity === 'documents') await tx.delete(s.providerVerificationDocuments).where(and(eq(s.providerVerificationDocuments.id, id), eq(s.providerVerificationDocuments.organizationId, org)));
    if (entity === 'capabilities') {
      await tx.delete(s.providerProfileCapabilities).where(and(
        eq(s.providerProfileCapabilities.organizationId, org),
        eq(s.providerProfileCapabilities.capability, asText(record.data.title))
      ));
    }
    await touchState(tx, org);
    await audit(tx, { organizationId: org, actorUserId: actor.userId, action: 'record.deleted', entityType: entity, entityId: id });
    return { id };
  });
}

export async function getProviderEcoWorkspace(db: EcoDb, actor: EcoActor) {
  const access = await requireProvider(db, actor, 'read');
  const bundle = await loadProviderBundle(db, access.organizationId, access.manager);
  if (!access.manager) {
    bundle.records.documents = [];
    bundle.files = bundle.files.filter((f) => f.entityType !== 'documents');
    for (const record of bundle.records.experience) {
      delete record.data.clientName;
      delete record.data.clientReference;
    }
    for (const field of entityDef('identity').fields) {
      if (field.type === 'secret') delete bundle.records.identity[0]!.data[field.key];
    }
  }
  const [categories, types, mappings, clarifications, provenance] = [
    await db.select().from(s.categories).where(eq(s.categories.active, true)),
    await db.select().from(s.providerTypes).where(eq(s.providerTypes.active, true)),
    await db.select().from(s.providerCategoryCapabilities),
    await db.select().from(s.providerClarificationRequests)
      .where(eq(s.providerClarificationRequests.organizationId, access.organizationId))
      .orderBy(desc(s.providerClarificationRequests.createdAt)),
    access.manager
      ? await db.select().from(s.providerFieldProvenance)
          .where(eq(s.providerFieldProvenance.organizationId, access.organizationId))
          .orderBy(desc(s.providerFieldProvenance.createdAt)).limit(300)
      : []
  ];
  return {
    bundle,
    role: access.role,
    manager: access.manager,
    quality: evaluateProviderQuality(toIntelligence(bundle)),
    categories: categories.filter((c) => c.parentSlug).map((c) => ({ slug: c.slug, label: c.label, parentSlug: c.parentSlug })),
    types: types.sort((a, b) => a.sortOrder - b.sortOrder).map((t) => ({ slug: t.slug, label: t.label, description: t.description })),
    mappings: mappings.map((m) => ({ id: m.id, category: m.categorySlug, capability: m.capability })),
    clarifications,
    provenance
  };
}

export type EcoOnboardingProgress = {
  action: 'complete' | 'skip' | 'position';
  current?: string;
};

export async function saveEcoOnboarding(
  db: EcoDb,
  actor: EcoActor,
  step: string,
  complete = false,
  progress?: EcoOnboardingProgress | null
) {
  return db.transaction(async (tx) => {
    const access = await requireProvider(tx, actor, 'manage');
    const definition = ecoOnboardingSteps.find((s) => s.key === step);
    if (!definition) return invalid('Unknown onboarding step.');
    if (progress?.current !== undefined && !ecoOnboardingSteps.some((s) => s.key === progress.current)) {
      return invalid('Unknown onboarding step.');
    }
    await lockProvider(tx, access.organizationId);
    await ensureProvider(tx, access.organizationId, access.userId);
    const bundle = await loadProviderBundle(tx, access.organizationId);
    const completed = new Set(bundle.state.completedSteps);
    const action = complete ? 'complete' : progress?.action ?? 'complete';
    if (action === 'skip') {
      if (!definition.optional) return invalid('Only optional onboarding steps can be skipped.');
      if (!completed.has(step)) completed.add(`skipped:${step}`);
    } else if (action === 'complete') {
      completed.delete(`skipped:${step}`);
      completed.add(step);
    }
    const savedStep = progress
      ? `current:${progress.current ?? step}`
      : step;
    if (complete) {
      const identity = single(bundle, 'identity');
      if (!hasValue(identity.displayName) || !hasValue(identity.providerTypeSlug)) {
        invalid('Add your display name and provider type before completing onboarding.');
      }
      if (!providerCategories(bundle).length) invalid('Select at least one business category before completing onboarding.');
      if (!hasValue(single(bundle, 'overview').summary)) invalid('Add a business summary before completing onboarding.');
    }
    await tx.update(s.providerEcosystemState).set({
      onboardingStep: savedStep,
      completedSteps: [...completed],
      ...(complete ? { onboardingCompletedAt: new Date() } : {}),
      updatedAt: new Date()
    }).where(eq(s.providerEcosystemState.organizationId, access.organizationId));
    return { step: savedStep, completed: complete };
  });
}

export async function setEcoListing(db: EcoDb, actor: EcoActor, listed: boolean) {
  const access = await requireProvider(db, actor, 'manage');
  const bundle = await loadProviderBundle(db, access.organizationId);
  if (listed) {
    if (!hasValue(single(bundle, 'identity').providerTypeSlug) || !providerCategories(bundle).length) {
      invalid('Select a provider type and at least one category before publishing.');
    }
    if (!hasValue(single(bundle, 'overview').summary) || !hasValue(single(bundle, 'identity').serviceArea)) {
      invalid('Add a business summary and service coverage before publishing.');
    }
  }
  if ((bundle.listingStatus === 'listed') === listed) return { listed };
  const result = await transitionProviderProfile(db, {
    userId: access.userId,
    organizationId: access.organizationId,
    nextStatus: listed ? 'listed' : 'draft'
  });
  if (result.status !== 'updated') invalid('The profile listing could not be changed.');
  await audit(db, {
    organizationId: access.organizationId,
    actorUserId: access.userId,
    action: listed ? 'profile.published' : 'profile.unpublished'
  });
  return { listed };
}

export async function submitEcoVerification(db: EcoDb, actor: EcoActor) {
  return db.transaction(async (tx) => {
    const access = await requireProvider(tx, actor, 'manage');
    const org = access.organizationId;
    await lockProvider(tx, org);
    await ensureProvider(tx, org, access.userId);
    const bundle = await loadProviderBundle(tx, org);
    const docsWithFiles = bundle.records.documents.filter((d) =>
      bundle.files.some((f) => f.entityType === 'documents' && f.entityId === d.id) &&
      !['expired', 'rejected'].includes(d.verificationStatus)
    );
    if (!docsWithFiles.length) invalid('Upload at least one supporting document before submitting for verification.');
    if (['submitted', 'under_review'].includes(bundle.state.verificationStatus)) {
      conflict('Your verification request is already awaiting review.');
    }
    await tx.update(s.providerEcosystemState).set({
      verificationStatus: 'submitted',
      verificationSubmittedAt: new Date(),
      verificationReason: ''
    }).where(eq(s.providerEcosystemState.organizationId, org));
    await tx.update(s.providerProfiles).set({ verificationStatus: 'documents_submitted' })
      .where(eq(s.providerProfiles.organizationId, org));
    await audit(tx, { organizationId: org, actorUserId: actor.userId, action: 'verification.submitted' });
    await notifyOps(tx, {
      title: 'Provider verification submitted',
      body: bundle.name,
      href: `/admin/providers?provider=${encodeURIComponent(org)}`,
      actorUserId: actor.userId
    });
    return { status: 'submitted' };
  });
}

export function detectProviderFile(bytes: Uint8Array): { mime: string; kind: 'image' | 'document' | 'video' } | null {
  const b = Buffer.from(bytes);
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: 'image/png', kind: 'image' };
  }
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', kind: 'image' };
  if (b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    return { mime: 'image/webp', kind: 'image' };
  }
  if (b.length >= 5 && b.toString('ascii', 0, 5) === '%PDF-') return { mime: 'application/pdf', kind: 'document' };
  if (b.length >= 12 && b.toString('ascii', 4, 8) === 'ftyp') return { mime: 'video/mp4', kind: 'video' };
  if (b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { mime: 'video/webm', kind: 'video' };
  if (b.length > 0 && b.length <= 1024 * 1024) {
    // Plain-text catalogs are accepted only when explicitly requested by the caller.
  }
  return null;
}

export const fileUploadSchema = z.object({
  entityType: z.enum(['identity', 'offerings', 'experience', 'portfolio', 'documents', 'capabilities', 'proposal']),
  entityId: z.string().min(1).max(100),
  purpose: z.enum(['logo', 'cover', 'image', 'before', 'after', 'video', 'document', 'catalog', 'datasheet', 'certificate']),
  visibility: z.enum(['public', 'private', 'shared']).default('private'),
  sharedOrganizationIds: z.array(z.string().min(1).max(100)).max(30).default([])
}).strict();

async function allowedBuyerOrganizations(db: EcoDb, providerOrg: string): Promise<Set<string>> {
  const rows = await db.select({ buyer: s.projects.organizationId })
    .from(s.opportunityMatches)
    .innerJoin(s.opportunities, eq(s.opportunities.id, s.opportunityMatches.opportunityId))
    .innerJoin(s.projects, eq(s.projects.id, s.opportunities.projectId))
    .where(and(
      eq(s.opportunityMatches.providerOrganizationId, providerOrg),
      inArray(s.opportunityMatches.status, ['eligible', 'invited'])
    ));
  return new Set(rows.map((r) => r.buyer));
}

export async function listProviderFileRecipients(db: EcoDb, actor: EcoActor) {
  const access = await requireProvider(db, actor, 'manage');
  const ids = [...await allowedBuyerOrganizations(db, access.organizationId)];
  if (!ids.length) return [];
  // Do not disclose buyer identities before an agreement. Use opportunity titles as labels.
  const rows = await db.select({
    buyer: s.projects.organizationId,
    opportunity: s.opportunities.title,
    opportunityId: s.opportunities.id
  }).from(s.opportunityMatches)
    .innerJoin(s.opportunities, eq(s.opportunities.id, s.opportunityMatches.opportunityId))
    .innerJoin(s.projects, eq(s.projects.id, s.opportunities.projectId))
    .where(and(
      eq(s.opportunityMatches.providerOrganizationId, access.organizationId),
      inArray(s.opportunityMatches.status, ['eligible', 'invited'])
    ));
  return rows.map((r) => ({ id: r.buyer, label: r.opportunity, opportunityId: r.opportunityId }));
}

async function validateFileSharing(
  db: EcoDb,
  org: string,
  input: { entityType: string; visibility: string; sharedOrganizationIds: string[] }
) {
  if (input.entityType === 'documents' && input.visibility !== 'private') {
    invalid('Verification documents are always private.');
  }
  if (input.entityType === 'proposal' && input.visibility === 'public') {
    invalid('Proposal attachments cannot be public.');
  }
  if (input.visibility === 'shared') {
    if (!input.sharedOrganizationIds.length) invalid('Select at least one buyer to share this file with.');
    const allowed = await allowedBuyerOrganizations(db, org);
    if (input.sharedOrganizationIds.some((id) => !allowed.has(id))) deny('Files can only be shared with buyers of your matched opportunities.');
  }
}

export async function uploadProviderFile(
  db: EcoDb,
  actor: EcoActor,
  raw: unknown,
  file: { name: string; bytes: Uint8Array; type?: string }
) {
  try {
    const input = fileUploadSchema.parse(raw);
    return await db.transaction(async (tx) => {
      const access = await requireProvider(tx, actor, 'manage');
      const org = access.organizationId;
      await lockProvider(tx, org);
      await ensureProvider(tx, org, access.userId);
      if (!file.bytes.length || file.bytes.length > 4 * 1024 * 1024) invalid('Files must be between 1 byte and 4 MB.');

      let detected = detectProviderFile(file.bytes);
      if (!detected && /\.txt$/i.test(file.name) && file.bytes.length <= 1024 * 1024) {
        try {
          const text = new TextDecoder('utf-8', { fatal: true }).decode(file.bytes);
          if (!text.includes('\u0000')) detected = { mime: 'text/plain', kind: 'document' };
        } catch {
          detected = null;
        }
      }
      if (!detected) return invalid('Upload a PNG, JPEG, WebP, PDF, MP4, WebM, or plain-text file.');
      if (['logo', 'cover', 'image', 'before', 'after'].includes(input.purpose) && detected.kind !== 'image') {
        invalid('This attachment must be an image.');
      }
      if (input.purpose === 'video' && detected.kind !== 'video') invalid('This attachment must be a video.');
      if (detected.mime === 'application/pdf') {
        const content = Buffer.from(file.bytes).toString('latin1');
        if (/\/(JavaScript|JS|Launch|EmbeddedFile)\b/.test(content)) {
          invalid('PDF files containing active or embedded content are not accepted.');
        }
      }

      if (input.entityType === 'identity') {
        if (input.entityId !== org) deny();
      } else if (input.entityType === 'proposal') {
        if (!z.uuid().safeParse(input.entityId).success) invalid('Invalid proposal.');
        const [proposal] = await tx.select().from(s.proposals)
          .where(and(eq(s.proposals.id, input.entityId), eq(s.proposals.providerOrganizationId, org))).limit(1);
        if (!proposal) missing('Proposal not found.');
      } else {
        const bundle = await loadProviderBundle(tx, org);
        if (!bundle.records[input.entityType].some((r) => r.id === input.entityId)) missing();
      }
      await validateFileSharing(tx, org, input);

      const id = randomUUID();
      const fileName = file.name.replace(/[\\/\u0000-\u001f\u007f"]/g, '_').trim().slice(0, 180) || 'file';
      await tx.insert(s.providerFiles).values({
        id,
        organizationId: org,
        entityType: input.entityType,
        entityId: input.entityId,
        purpose: input.purpose,
        fileName,
        mimeType: detected.mime,
        sizeBytes: file.bytes.length,
        sha256: hash(file.bytes),
        visibility: input.visibility,
        sharedOrganizationIds: input.visibility === 'shared' ? input.sharedOrganizationIds : [],
        uploadedBy: access.userId
      });
      await tx.insert(s.providerFileContents).values({
        fileId: id,
        content: encryptProviderBytes(file.bytes, `${org}:file:${id}`)
      });

      if (input.purpose === 'logo' || input.purpose === 'cover') {
        // Keep only the most recent logo or cover.
        const old = await tx.select({ id: s.providerFiles.id }).from(s.providerFiles).where(and(
          eq(s.providerFiles.organizationId, org),
          eq(s.providerFiles.entityType, 'identity'),
          eq(s.providerFiles.purpose, input.purpose),
          isNull(s.providerFiles.deletedAt)
        ));
        const remove = old.map((o) => o.id).filter((oldId) => oldId !== id);
        if (remove.length) await tx.delete(s.providerFiles).where(inArray(s.providerFiles.id, remove));
      }

      if (input.entityType === 'documents') {
        await tx.update(s.providerVerificationDocuments).set({
          storageRef: `provider-file:${id}`,
          status: 'submitted',
          reviewedAt: null,
          reviewedByUserId: null,
          reviewNotes: '',
          updatedAt: new Date()
        }).where(eq(s.providerVerificationDocuments.id, input.entityId));
      } else if (['experience', 'portfolio', 'offerings', 'capabilities'].includes(input.entityType)) {
        const table = ecoTable(input.entityType as EcoEntityKey);
        await tx.update(table).set({ verificationStatus: 'provider_reported', verifiedAt: null, verifiedBy: null })
          .where(and(eq(table.id, input.entityId), eq(table.organizationId, org)));
      }

      await audit(tx, {
        organizationId: org, actorUserId: actor.userId, action: 'file.uploaded',
        entityType: input.entityType, entityId: input.entityId,
        details: { fileId: id, mimeType: detected.mime, visibility: input.visibility }
      });
      return { id };
    });
  } catch (error) {
    return wrapValidation(error);
  }
}

export async function updateProviderFile(
  db: EcoDb,
  actor: EcoActor,
  fileId: string,
  input: { visibility: 'public' | 'private' | 'shared'; sharedOrganizationIds: string[] } | null
) {
  return db.transaction(async (tx) => {
    const access = await requireProvider(tx, actor, 'manage');
    const [file] = await tx.select().from(s.providerFiles).where(and(
      eq(s.providerFiles.id, fileId),
      eq(s.providerFiles.organizationId, access.organizationId),
      isNull(s.providerFiles.deletedAt)
    )).limit(1);
    if (!file) return missing();
    if (file.entityType === 'proposal') {
      const [proposal] = await tx.select().from(s.proposals).where(eq(s.proposals.id, file.entityId)).limit(1);
      const sharingPrivateFile = input?.visibility === 'shared' && file.visibility === 'private';
      if (proposal && proposal.status !== 'draft' && !sharingPrivateFile) {
        conflict('Attachments to a submitted proposal are retained for the audit trail.');
      }
    }
    if (input === null) {
      await tx.delete(s.providerFiles).where(eq(s.providerFiles.id, fileId));
      if (file.entityType === 'documents') {
        await tx.update(s.providerVerificationDocuments).set({ status: 'expired', updatedAt: new Date() })
          .where(eq(s.providerVerificationDocuments.id, file.entityId));
      }
    } else {
      await validateFileSharing(tx, access.organizationId, { entityType: file.entityType, ...input });
      await tx.update(s.providerFiles).set({
        visibility: input.visibility,
        sharedOrganizationIds: input.visibility === 'shared' ? input.sharedOrganizationIds : []
      }).where(eq(s.providerFiles.id, fileId));
    }
    await audit(tx, {
      organizationId: access.organizationId, actorUserId: actor.userId,
      action: input === null ? 'file.deleted' : 'file.visibility_changed',
      entityType: file.entityType, entityId: file.entityId,
      details: { fileId, visibility: input?.visibility ?? null }
    });
    return { id: fileId };
  });
}

export async function buyerProposalRelease(
  db: EcoDb,
  proposal: { id: string; status: string; currentVersion: number }
) {
  const current = ['shortlisted', 'accepted'].includes(proposal.status);
  const [shortlist] = await db.select().from(s.proposalShortlists)
    .where(eq(s.proposalShortlists.proposalId, proposal.id)).limit(1);
  const [event] = await db.select().from(s.proposalEvents)
    .where(and(eq(s.proposalEvents.proposalId, proposal.id), eq(s.proposalEvents.eventType, 'shortlisted')))
    .orderBy(desc(s.proposalEvents.createdAt)).limit(1);
  const lifecycles = await db.select({
    version: s.providerAgreementLifecycle.proposalVersion,
    createdAt: s.providerAgreementLifecycle.createdAt
  }).from(s.providerAgreementLifecycle)
    .where(eq(s.providerAgreementLifecycle.proposalId, proposal.id));

  const versions = await db.select({
    id: s.proposalVersions.id,
    versionNumber: s.proposalVersions.versionNumber,
    createdAt: s.proposalVersions.createdAt,
    detailId: s.providerProposalDetails.proposalVersionId,
    submittedAt: s.providerProposalDetails.submittedAt
  }).from(s.proposalVersions)
    .leftJoin(s.providerProposalDetails, eq(s.providerProposalDetails.proposalVersionId, s.proposalVersions.id))
    .where(eq(s.proposalVersions.proposalId, proposal.id))
    .orderBy(desc(s.proposalVersions.versionNumber));

  const times = [
    shortlist?.decidedAt,
    event?.createdAt,
    ...lifecycles.map((l) => l.createdAt)
  ].filter((d): d is Date => Boolean(d)).map((d) => d.getTime());
  const releasedAt = times.length ? Math.max(...times) : null;
  const agreementVersions = new Set(lifecycles.map((l) => l.version));

  const visibleVersions = versions.filter((v) => {
    if (v.detailId ? !v.submittedAt : proposal.status === 'draft') return false;
    if (current) return v.versionNumber <= proposal.currentVersion;
    if (agreementVersions.has(v.versionNumber)) return true;
    return releasedAt !== null && (v.submittedAt ?? v.createdAt).getTime() <= releasedAt;
  }).map((v) => v.versionNumber);

  return { current, releasedAt, visibleVersions };
}

export function proposalFileSharedWith(
  file: { visibility: string; sharedOrganizationIds: unknown; createdAt: Date },
  buyerOrganizationId: string,
  release: { current: boolean; releasedAt: number | null }
): boolean {
  if (file.visibility !== 'shared' || !Array.isArray(file.sharedOrganizationIds) ||
      !(file.sharedOrganizationIds as string[]).includes(buyerOrganizationId)) return false;
  return release.current || (release.releasedAt !== null && file.createdAt.getTime() <= release.releasedAt);
}

export async function readProviderFile(db: EcoDb, actor: EcoActor | null, fileId: string) {
  const { decryptProviderBytes } = await import('./provider-eco-core');
  if (!z.uuid().safeParse(fileId).success) return missing();
  const [file] = await db.select().from(s.providerFiles)
    .where(and(eq(s.providerFiles.id, fileId), isNull(s.providerFiles.deletedAt))).limit(1);
  if (!file) return missing();

  let allowed = false;
  if (actor) {
    const member = await membershipOf(db, actor.userId, file.organizationId);
    if (member?.kind === 'provider') {
      const manager = member.role.split(',').some((r) => r === 'owner' || r === 'admin');
      const reader = member.role.split(',').some((r) => ['owner', 'admin', 'member'].includes(r));
      if (manager || (reader && file.entityType !== 'documents')) allowed = true;
    }
    if (!allowed && await isOps(db, actor.userId)) allowed = true;
  }

  if (!allowed && file.entityType !== 'documents') {
    const bundle = await loadProviderBundle(db, file.organizationId);
    if (bundle.state.accountStatus === 'active') {
      if (file.entityType === 'proposal') {
        if (actor?.organizationId) {
          const [proposal] = await db.select({
            id: s.proposals.id,
            status: s.proposals.status,
            currentVersion: s.proposals.currentVersion,
            buyer: s.projects.organizationId
          }).from(s.proposals)
            .innerJoin(s.opportunities, eq(s.opportunities.id, s.proposals.opportunityId))
            .innerJoin(s.projects, eq(s.projects.id, s.opportunities.projectId))
            .where(eq(s.proposals.id, file.entityId)).limit(1);
          const buyer = await membershipOf(db, actor.userId, actor.organizationId);
          if (proposal && buyer?.kind === 'customer' && proposal.buyer === actor.organizationId &&
              roleAllows(buyer.role, 'project:read')) {
            const release = await buyerProposalRelease(db, proposal);
            allowed = proposalFileSharedWith(file, actor.organizationId, release);
          }
        }
      } else {
        const entity = file.entityType as EcoEntityKey;
        const parent = bundle.records[entity]?.find((r) => r.id === file.entityId);
        const parentPublic = parent && !parent.flagged &&
          (entityDef(entity).singleton || parent.data.visibility === 'public') &&
          !(entity === 'experience' && parent.data.confidentiality === 'confidential');
        if (parentPublic && bundle.listingStatus === 'listed' && file.visibility === 'public') allowed = true;
        if (actor?.organizationId && file.visibility === 'shared') {
          const shared = Array.isArray(file.sharedOrganizationIds) ? file.sharedOrganizationIds as string[] : [];
          const viewer = await membershipOf(db, actor.userId, actor.organizationId);
          if (viewer?.kind === 'customer' && shared.includes(actor.organizationId)) allowed = true;
        }
      }
    }
  }
  if (!allowed) return missing();

  const [content] = await db.select().from(s.providerFileContents).where(eq(s.providerFileContents.fileId, file.id)).limit(1);
  if (!content) return missing();
  return {
    fileName: file.fileName,
    mimeType: file.mimeType,
    bytes: decryptProviderBytes(content.content, `${file.organizationId}:file:${file.id}`)
  };
}

export async function getEcoPublicProfile(
  db: EcoDb,
  slug: string,
  viewer: EcoActor | null = null,
  track = false
) {
  const [org] = await db.select().from(s.organization)
    .where(and(eq(s.organization.slug, slug), eq(s.organization.kind, 'provider'))).limit(1);
  if (!org) return missing('Provider not found.');
  const bundle = await loadProviderBundle(db, org.id);
  if (bundle.listingStatus !== 'listed' || bundle.state.accountStatus !== 'active') return missing('Provider not found.');

  let viewerOrg: string | null = null;
  if (viewer?.organizationId) {
    const m = await membershipOf(db, viewer.userId, viewer.organizationId);
    if (m) viewerOrg = viewer.organizationId;
  }
  if (track) {
    const own = viewer ? await membershipOf(db, viewer.userId, org.id) : null;
    if (!own) {
      const day = new Date().toISOString().slice(0, 10);
      // Anonymous views are aggregated per day to avoid storing identifying data.
      const viewerKey = viewer?.userId ?? `anonymous-${randomUUID()}`;
      await db.insert(s.providerActivity).values({
        organizationId: org.id,
        actorUserId: viewer?.userId ?? null,
        viewerOrganizationId: viewerOrg,
        kind: 'profile_view',
        dedupeKey: `profile:${org.id}:${viewerKey}:${day}`
      }).onConflictDoNothing();
    }
  }
  return projectPublicProvider(bundle, viewerOrg);
}
