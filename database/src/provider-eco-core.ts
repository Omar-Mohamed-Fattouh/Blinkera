import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';
import { and, asc, eq, getTableColumns, inArray, isNull, sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT, PgTable } from 'drizzle-orm/pg-core';
import {
  asList,
  asText,
  documentState,
  ecoEntities,
  ecoEntityKeys,
  entityDef,
  fieldVisible,
  hasValue,
  type EcoData,
  type EcoEntityKey,
  type EcoValue
} from '@blinkera/domain/provider-ecosystem';
import { roleAllows, platformRoleAllows } from '@blinkera/domain/authorization';
import { createOrganizationNotifications } from './notifications';
import * as s from './schema';

export type EcoDb = PgDatabase<PgQueryResultHKT, Record<string, unknown>, TablesRelationalConfig>;
// Generic access to the declarative provider tables.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyTable = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

export class ProviderEcoError extends Error {
  constructor(
    public readonly code: 'forbidden' | 'not_found' | 'invalid' | 'conflict' | 'unavailable',
    message: string,
    public readonly field?: string
  ) {
    super(message);
    this.name = 'ProviderEcoError';
  }
}

export function deny(message = 'You do not have permission to perform this action.'): never {
  throw new ProviderEcoError('forbidden', message);
}
export function invalid(message: string, field?: string): never {
  throw new ProviderEcoError('invalid', message, field);
}
export function missing(message = 'Record not found.'): never {
  throw new ProviderEcoError('not_found', message);
}
export function conflict(message: string): never {
  throw new ProviderEcoError('conflict', message);
}

export type EcoActor = { userId: string; organizationId?: string | null };

export async function membershipOf(db: EcoDb, userId: string, organizationId: string | null | undefined) {
  if (!userId || !organizationId) return null;
  const [row] = await db
    .select({ role: s.member.role, kind: s.organization.kind, name: s.organization.name })
    .from(s.member)
    .innerJoin(s.organization, eq(s.organization.id, s.member.organizationId))
    .where(and(eq(s.member.userId, userId), eq(s.member.organizationId, organizationId)))
    .limit(1);
  return row ?? null;
}

export async function isOps(db: EcoDb, userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const rows = await db
    .select({ role: s.member.role })
    .from(s.member)
    .innerJoin(s.organization, eq(s.organization.id, s.member.organizationId))
    .where(and(eq(s.member.userId, userId), eq(s.organization.kind, 'platform')));
  return rows.some((row) => platformRoleAllows(row.role, 'provider:verify'));
}

export async function requireOps(db: EcoDb, userId: string) {
  if (!(await isOps(db, userId))) deny();
}

export type ProviderAccess = 'read' | 'manage' | 'respond' | 'finance';

export async function requireProvider(
  db: EcoDb,
  actor: EcoActor,
  access: ProviderAccess = 'read'
): Promise<{ userId: string; organizationId: string; role: string; manager: boolean }> {
  const m = await membershipOf(db, actor.userId, actor.organizationId);
  if (!m || m.kind !== 'provider' || !actor.organizationId) return deny();
  const manager = roleAllows(m.role, 'provider:manage');
  const roles = m.role.split(',');
  if (access === 'manage' && !manager) deny();
  if (access === 'read' && !roleAllows(m.role, 'provider:read')) deny();
  if (access === 'respond' && !roleAllows(m.role, 'opportunity:respond')) deny();
  if (access === 'finance' && !manager && !roles.includes('finance')) deny();
  if (access === 'manage' || access === 'respond') {
    const [state] = await db
      .select({ accountStatus: s.providerEcosystemState.accountStatus })
      .from(s.providerEcosystemState)
      .where(eq(s.providerEcosystemState.organizationId, actor.organizationId))
      .limit(1);
    if (state?.accountStatus === 'suspended') deny('This provider account is suspended. Contact Blinkera support.');
    if (state?.accountStatus === 'restricted' && access === 'respond') {
      deny('This provider account is restricted from responding to opportunities.');
    }
  }
  return { userId: actor.userId, organizationId: actor.organizationId, role: m.role, manager };
}

export async function lockProvider(db: EcoDb, organizationId: string) {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext(${'provider-eco:' + organizationId}))`);
}

export async function lockKey<Q extends PgQueryResultHKT, F extends Record<string, unknown>, T extends TablesRelationalConfig>(
  db: PgDatabase<Q, F, T>,
  key: string
) {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
}

function encryptionKey(source?: 'e' | 'a'): { key: Buffer; source: 'e' | 'a' } {
  const dedicated = process.env.BLINKERA_PROVIDER_ENCRYPTION_KEY;
  const auth = process.env.BETTER_AUTH_SECRET;
  const selected = source ?? (dedicated ? 'e' : 'a');
  const secret = selected === 'e' ? dedicated : auth;
  if (!secret || secret.length < 32) {
    throw new ProviderEcoError('unavailable', 'Secure storage is not configured. Contact the platform administrator.');
  }
  const key = Buffer.from(hkdfSync('sha256', secret, 'blinkera-provider-data', 'aes-256-gcm-v1', 32));
  return { key, source: selected };
}

export function encryptProviderBytes(bytes: Uint8Array, context: string): Buffer {
  const { key, source } = encryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(context));
  const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from([1, source === 'e' ? 1 : 2]), iv, tag, encrypted]);
}

export function decryptProviderBytes(bytes: Uint8Array, context: string): Buffer {
  const buffer = Buffer.from(bytes);
  if (buffer.length < 30 || buffer[0] !== 1) {
    throw new ProviderEcoError('unavailable', 'Protected provider data could not be read.');
  }
  const { key } = encryptionKey(buffer[1] === 1 ? 'e' : 'a');
  const decipher = createDecipheriv('aes-256-gcm', key, buffer.subarray(2, 14));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(buffer.subarray(14, 30));
  return Buffer.concat([decipher.update(buffer.subarray(30)), decipher.final()]);
}

export function encryptProviderText(value: string, context: string): string {
  return encryptProviderBytes(Buffer.from(value, 'utf8'), context).toString('base64');
}
export function decryptProviderText(value: string, context: string): string {
  return decryptProviderBytes(Buffer.from(value, 'base64'), context).toString('utf8');
}
export function secretContext(organizationId: string, entity: string, id: string, field: string) {
  return `${organizationId}:${entity}:${id}:${field}`;
}

export function hash(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

export async function audit(
  db: EcoDb,
  input: {
    organizationId: string;
    actorUserId: string | null;
    action: string;
    entityType?: string;
    entityId?: string;
    reason?: string;
    details?: Record<string, unknown>;
  }
) {
  await db.insert(s.providerEcosystemAudit).values({
    organizationId: input.organizationId,
    actorUserId: input.actorUserId,
    action: input.action,
    entityType: input.entityType ?? '',
    entityId: input.entityId ?? '',
    reason: input.reason ?? '',
    details: input.details ?? {}
  });
}

export async function notifyOrg<Q extends PgQueryResultHKT, F extends Record<string, unknown>, T extends TablesRelationalConfig>(
  db: PgDatabase<Q, F, T>,
  input: {
    organizationId: string;
    title: string;
    body: string;
    href: string;
    category?: 'opportunities' | 'commercial' | 'verification';
    actorUserId?: string | null;
    kind?: Parameters<typeof createOrganizationNotifications>[1]['kind'];
  }
) {
  const category = input.category ?? 'commercial';
  const kind = input.kind ?? (
    category === 'opportunities' ? 'opportunity_matched' :
    category === 'verification' ? 'requirement_clarification' :
    'negotiation_message'
  );
  // Use the existing notification pipeline, then remove notifications for users
  // who disabled this provider notification category would be racy; filter first.
  const members = await db
    .select({ userId: s.member.userId, role: s.member.role })
    .from(s.member)
    .where(eq(s.member.organizationId, input.organizationId));
  for (const m of members) {
    if (m.userId === input.actorUserId) continue;
    const [pref] = await db
      .select()
      .from(s.providerNotificationPreferences)
      .where(eq(s.providerNotificationPreferences.userId, m.userId))
      .limit(1);
    if (pref && pref[category] === false) continue;
    const [global] = await db
      .select()
      .from(s.notificationPreferences)
      .where(eq(s.notificationPreferences.userId, m.userId))
      .limit(1);
    if (global && !global.inAppEnabled) continue;
    await db.insert(s.notifications).values({
      recipientUserId: m.userId,
      organizationId: input.organizationId,
      kind,
      title: input.title.slice(0, 160),
      body: input.body.slice(0, 500),
      href: input.href,
      actorUserId: input.actorUserId ?? null
    });
  }
}

export async function notifyMatchedProviders(
  db: EcoDb,
  organizationIds: string[],
  input: { title: string; href: string; actorUserId: string }
) {
  for (let offset = 0; offset < organizationIds.length; offset += 200) {
    const ids = organizationIds.slice(offset, offset + 200);
    const recipients = await db.select({
      organizationId: s.member.organizationId,
      userId: s.member.userId,
      opportunities: s.providerNotificationPreferences.opportunities,
      inAppEnabled: s.notificationPreferences.inAppEnabled
    }).from(s.member)
      .leftJoin(s.providerNotificationPreferences, eq(s.providerNotificationPreferences.userId, s.member.userId))
      .leftJoin(s.notificationPreferences, eq(s.notificationPreferences.userId, s.member.userId))
      .where(inArray(s.member.organizationId, ids));
    const values = recipients
      .filter((r) => r.userId !== input.actorUserId && r.opportunities !== false && r.inAppEnabled !== false)
      .map((r) => ({
        recipientUserId: r.userId,
        organizationId: r.organizationId,
        kind: 'opportunity_matched' as const,
        title: 'New matched opportunity',
        body: input.title.slice(0, 500),
        href: input.href,
        actorUserId: input.actorUserId
      }));
    if (values.length) await db.insert(s.notifications).values(values);
  }
}

export async function notifyOps(db: EcoDb, input: { title: string; body: string; href: string; actorUserId?: string }) {
  const platforms = await db.select({ id: s.organization.id }).from(s.organization).where(eq(s.organization.kind, 'platform'));
  for (const platform of platforms) {
    const members = await db.select().from(s.member).where(eq(s.member.organizationId, platform.id));
    for (const m of members) {
      if (!platformRoleAllows(m.role, 'provider:verify') || m.userId === input.actorUserId) continue;
      await db.insert(s.notifications).values({
        recipientUserId: m.userId,
        organizationId: platform.id,
        kind: 'requirement_clarification',
        title: input.title.slice(0, 160),
        body: input.body.slice(0, 500),
        href: input.href,
        actorUserId: input.actorUserId ?? null
      });
    }
  }
}

const tableByEntity: Record<EcoEntityKey, AnyTable> = {
  identity: s.providerBusinessIdentity,
  overview: s.providerProfessionalOverview,
  specializations: s.providerSpecializations,
  locations: s.providerLocations,
  offerings: s.providerOfferings,
  capabilities: s.providerCapabilityDetails,
  capacity: s.providerCapacity,
  availability: s.providerAvailability,
  commercial: s.providerCommercialPreferences,
  experience: s.providerExperienceDetails,
  portfolio: s.providerPortfolioDetails,
  testimonials: s.providerTestimonials,
  documents: s.providerDocumentDetails
};

export function ecoTable(entity: EcoEntityKey): AnyTable {
  return tableByEntity[entity];
}

export type EcoRecord = {
  id: string;
  data: EcoData;
  attributes: EcoData;
  publicFields: string[];
  verificationStatus: string;
  verifiedAt: string | null;
  verifiedBy: string | null;
  verificationNote: string;
  flagged: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  meta: Record<string, string | boolean | null>;
};

export type EcoFile = {
  id: string;
  entityType: string;
  entityId: string;
  purpose: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  visibility: string;
  sharedOrganizationIds: string[];
  createdAt: string;
};

export type ProviderBundle = {
  organizationId: string;
  slug: string;
  name: string;
  listingStatus: string;
  legacyVerificationStatus: string;
  state: {
    onboardingStep: string;
    completedSteps: string[];
    onboardingCompletedAt: string | null;
    accountStatus: string;
    accountReason: string;
    verificationStatus: string;
    verificationReason: string;
    revision: number;
  };
  records: Record<EcoEntityKey, EcoRecord[]>;
  files: EcoFile[];
  reviews: Array<{
    id: string;
    rating: number;
    body: string;
    providerResponse: string | null;
    createdAt: string;
    qualityRating: number | null;
    communicationRating: number | null;
    professionalismRating: number | null;
    timelinessRating: number | null;
    responsivenessRating: number | null;
    specificationRating: number | null;
  }>;
};

export function iso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function normalizeNumber(value: unknown): string {
  const text = String(value);
  if (!text.includes('.')) return text;
  return text.replace(/0+$/, '').replace(/\.$/, '');
}

function emptyRecord(id: string): EcoRecord {
  return {
    id,
    data: {},
    attributes: {},
    publicFields: [],
    verificationStatus: 'provider_reported',
    verifiedAt: null,
    verifiedBy: null,
    verificationNote: '',
    flagged: false,
    createdAt: null,
    updatedAt: null,
    meta: {}
  };
}

export function decodeRecord(entity: EcoEntityKey, row: Row, decryptSecrets = true): EcoRecord {
  const def = entityDef(entity);
  const id = def.singleton ? String(row.organizationId) : String(row.id);
  const record = emptyRecord(id);
  for (const field of def.fields) {
    if (field.type === 'secret') {
      const encrypted = row[`${field.key}Encrypted`] as string | null;
      if (encrypted) {
        record.data[field.key] = decryptSecrets
          ? decryptProviderText(encrypted, secretContext(String(row.organizationId), entity, id, field.key))
          : '••••';
      }
      continue;
    }
    const value = row[field.key];
    if (value === null || value === undefined) continue;
    if (field.type === 'number') record.data[field.key] = normalizeNumber(value);
    else if (field.type === 'money') record.data[field.key] = Number(value).toFixed(2);
    else record.data[field.key] = value as EcoValue;
  }
  record.attributes = (row.attributes ?? {}) as EcoData;
  record.publicFields = Array.isArray(row.publicFields) ? row.publicFields as string[] : [];
  record.verificationStatus = row.verificationStatus ?? 'provider_reported';
  record.verifiedAt = iso(row.verifiedAt);
  record.verifiedBy = row.verifiedBy ?? null;
  record.verificationNote = row.verificationNote ?? '';
  record.flagged = Boolean(row.flagged);
  record.createdAt = iso(row.createdAt);
  record.updatedAt = iso(row.updatedAt);
  if (entity === 'experience') {
    record.meta = {
      sourceAgreementId: row.sourceAgreementId ?? null,
      providerConfirmedAt: iso(row.providerConfirmedAt),
      clientConfirmedAt: iso(row.clientConfirmedAt)
    };
  }
  if (entity === 'documents') {
    record.meta = {
      renewalStatus: row.renewalStatus ?? 'none',
      renewsDocumentId: row.renewsDocumentId ?? null
    };
  }
  return record;
}

export async function ensureProvider(db: EcoDb, organizationId: string, userId: string) {
  await db.insert(s.providerProfiles).values({
    organizationId,
    updatedByUserId: userId,
    verificationStatus: 'profile_incomplete'
  }).onConflictDoNothing();
  await db.insert(s.providerEcosystemState).values({ organizationId }).onConflictDoNothing();
}

/** Import records created through the original provider pages without deleting existing data. */
export async function importLegacyProviderData(db: EcoDb, organizationId: string) {
  const [profile] = await db.select().from(s.providerProfiles).where(eq(s.providerProfiles.organizationId, organizationId)).limit(1);
  if (!profile) return;

  const work = await db.select().from(s.providerWorkHistory).where(eq(s.providerWorkHistory.organizationId, organizationId));
  const workDetails = await db.select({ id: s.providerExperienceDetails.id }).from(s.providerExperienceDetails).where(eq(s.providerExperienceDetails.organizationId, organizationId));
  const portfolio = await db.select().from(s.providerPortfolioItems).where(eq(s.providerPortfolioItems.organizationId, organizationId));
  const portfolioDetails = await db.select({ id: s.providerPortfolioDetails.id }).from(s.providerPortfolioDetails).where(eq(s.providerPortfolioDetails.organizationId, organizationId));
  const docs = await db.select().from(s.providerVerificationDocuments).where(eq(s.providerVerificationDocuments.organizationId, organizationId));
  const docDetails = await db.select({ id: s.providerDocumentDetails.id }).from(s.providerDocumentDetails).where(eq(s.providerDocumentDetails.organizationId, organizationId));
  const caps = await db.select().from(s.providerProfileCapabilities).where(eq(s.providerProfileCapabilities.organizationId, organizationId));
  const capDetails = await db.select().from(s.providerCapabilityDetails).where(eq(s.providerCapabilityDetails.organizationId, organizationId));

  const workIds = new Set(workDetails.map((r) => r.id));
  for (const row of work) {
    if (workIds.has(row.id)) continue;
    // Legacy agreements automatically created history. Keep those entries private
    // and do not present an agreement record as proof of completed work.
    let sourceAgreementId: string | null = null;
    if (row.sourceAgreementId) {
      const [agreement] = await db.select({ id: s.agreements.id }).from(s.agreements).where(eq(s.agreements.id, row.sourceAgreementId)).limit(1);
      if (agreement) {
        const [used] = await db.select({ id: s.providerExperienceDetails.id }).from(s.providerExperienceDetails)
          .where(eq(s.providerExperienceDetails.sourceAgreementId, agreement.id)).limit(1);
        if (!used) sourceAgreementId = agreement.id;
      }
    }
    await db.insert(s.providerExperienceDetails).values({
      id: row.id,
      organizationId,
      title: row.title,
      projectType: row.sourceAgreementId ? 'service' : 'completed',
      category: row.categorySlug,
      description: row.customerVisibleSummary,
      completionDate: row.sourceAgreementId ? null : row.completedAt?.toISOString().slice(0, 10) ?? null,
      confidentiality: row.sourceAgreementId ? 'confidential' : 'standard',
      visibility: 'private',
      sourceAgreementId,
      createdBy: profile.updatedByUserId,
      createdAt: row.createdAt
    }).onConflictDoNothing();
  }

  const portfolioIds = new Set(portfolioDetails.map((r) => r.id));
  for (const row of portfolio) {
    if (portfolioIds.has(row.id)) continue;
    await db.insert(s.providerPortfolioDetails).values({
      id: row.id,
      organizationId,
      title: row.title,
      kind: 'other',
      category: row.categorySlug,
      industry: row.industry,
      description: row.summary,
      externalUrl: row.externalUrl || null,
      visibility: row.published ? 'public' : 'private',
      createdBy: row.createdByUserId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    }).onConflictDoNothing();
  }

  const docIds = new Set(docDetails.map((r) => r.id));
  for (const row of docs) {
    if (docIds.has(row.id)) continue;
    await db.insert(s.providerDocumentDetails).values({
      id: row.id,
      organizationId,
      title: row.title,
      documentKind: row.documentKind,
      expirationDate: row.expiresAt?.toISOString().slice(0, 10) ?? null,
      notes: row.notes,
      showCredential: false,
      createdBy: row.submittedByUserId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    }).onConflictDoNothing();
  }

  const capNames = new Set(capDetails.map((r) => r.title));
  for (const row of caps) {
    if (capNames.has(row.capability)) continue;
    await db.insert(s.providerCapabilityDetails).values({
      id: row.id,
      organizationId,
      title: row.capability,
      kind: 'technical',
      visibility: 'public',
      createdBy: profile.updatedByUserId
    }).onConflictDoNothing();
  }
}

export async function loadProviderBundle(db: EcoDb, organizationId: string, decryptSecrets = false): Promise<ProviderBundle> {
  const [base] = await db
    .select({
      profile: s.providerProfiles,
      name: s.organization.name,
      slug: s.organization.slug
    })
    .from(s.organization)
    .leftJoin(s.providerProfiles, eq(s.providerProfiles.organizationId, s.organization.id))
    .where(and(eq(s.organization.id, organizationId), eq(s.organization.kind, 'provider')))
    .limit(1);
  if (!base) return missing('Provider not found.');

  const records = Object.fromEntries(ecoEntityKeys.map((key) => [key, [] as EcoRecord[]])) as unknown as Record<EcoEntityKey, EcoRecord[]>;
  const profile = base.profile;

  const state: ProviderBundle['state'] = {
    onboardingStep: 'identity',
    completedSteps: [],
    onboardingCompletedAt: null,
    accountStatus: 'active',
    accountReason: '',
    verificationStatus: 'not_submitted',
    verificationReason: '',
    revision: 0
  };

  if (!profile) {
    records.identity = [emptyRecord(organizationId)];
    records.identity[0]!.data.displayName = base.name;
    for (const key of ['overview', 'specializations', 'capacity', 'availability', 'commercial'] as const) {
      records[key] = [emptyRecord(organizationId)];
    }
    return {
      organizationId, slug: base.slug, name: base.name, listingStatus: 'draft',
      legacyVerificationStatus: 'unverified', state, records, files: [], reviews: []
    };
  }

  await importLegacyProviderData(db, organizationId);

  const [stateRow] = await db.select().from(s.providerEcosystemState).where(eq(s.providerEcosystemState.organizationId, organizationId)).limit(1);
  if (stateRow) {
    Object.assign(state, {
      onboardingStep: stateRow.onboardingStep,
      completedSteps: Array.isArray(stateRow.completedSteps) ? stateRow.completedSteps as string[] : [],
      onboardingCompletedAt: iso(stateRow.onboardingCompletedAt),
      accountStatus: stateRow.accountStatus,
      accountReason: stateRow.accountReason,
      verificationStatus: stateRow.verificationStatus,
      verificationReason: stateRow.verificationReason,
      revision: stateRow.revision
    });
  }

  for (const entity of ecoEntityKeys) {
    const table = ecoTable(entity);
    const rows: Row[] = await db.select().from(table as PgTable).where(eq(table.organizationId, organizationId)).orderBy(asc(table.createdAt));
    records[entity] = rows.map((row) => decodeRecord(entity, row, decryptSecrets));
    if (ecoEntities[entity].singleton && records[entity].length === 0) {
      records[entity] = [emptyRecord(organizationId)];
    }
  }

  const identity = records.identity[0]!.data;
  if (!hasValue(identity.displayName)) identity.displayName = base.name;
  if (!hasValue(identity.entityKind)) identity.entityKind = 'organization';

  // The original profile columns remain the source of truth for shared fields.
  const baseProfile = profile as unknown as Row;
  for (const key of identityBaseFields) {
    const value = baseProfile[key];
    if (value !== null && value !== undefined && value !== '') identity[key] = String(value);
    else delete identity[key];
  }
  const overview = records.overview[0]!.data;
  if (profile.summary) overview.summary = profile.summary;
  else delete overview.summary;

  const categoryRows = await db.select().from(s.providerProfileCategories).where(eq(s.providerProfileCategories.organizationId, organizationId));
  const actualCategories = categoryRows.map((r) => r.categorySlug);
  const spec = records.specializations[0]!.data;
  const secondary = asList(spec.secondaryCategories).filter((c) => actualCategories.includes(c));
  spec.primaryCategories = actualCategories.filter((c) => !secondary.includes(c));
  spec.secondaryCategories = secondary;

  const legacyCaps = await db.select().from(s.providerProfileCapabilities).where(eq(s.providerProfileCapabilities.organizationId, organizationId));
  const legacyCapNames = new Set(legacyCaps.map((c) => c.capability));
  records.capabilities = records.capabilities.filter((c) => legacyCapNames.has(asText(c.data.title)));

  // Preserve legacy type-specific attributes for matching and display.
  if (!records.capacity[0]!.updatedAt) {
    try {
      const legacy = JSON.parse(profile.attributesJson || '{}') as Record<string, unknown>;
      for (const [key, value] of Object.entries(legacy)) {
        if (typeof value === 'string' && value) records.capacity[0]!.meta[`legacy_${key}`] = value;
      }
    } catch {
      // Legacy attributes are optional; structured capacity remains available.
    }
  }

  const legacyPortfolio = await db.select().from(s.providerPortfolioItems).where(eq(s.providerPortfolioItems.organizationId, organizationId));
  const portfolioMap = new Map(legacyPortfolio.map((p) => [p.id, p]));
  records.portfolio = records.portfolio.filter((p) => portfolioMap.has(p.id)).map((p) => {
    const legacy = portfolioMap.get(p.id)!;
    p.data.title = legacy.title;
    p.data.visibility = legacy.published ? 'public' : 'private';
    if (legacy.categorySlug) p.data.category = legacy.categorySlug;
    else delete p.data.category;
    if (legacy.industry) p.data.industry = legacy.industry;
    return p;
  });

  const legacyDocs = await db.select().from(s.providerVerificationDocuments).where(eq(s.providerVerificationDocuments.organizationId, organizationId));
  const docMap = new Map(legacyDocs.map((d) => [d.id, d]));
  records.documents = records.documents.filter((d) => docMap.has(d.id)).map((d) => {
    const legacy = docMap.get(d.id)!;
    let status: string = documentState({
      status: legacy.status,
      expirationDate: asText(d.data.expirationDate) || null
    });
    if (d.meta.renewalStatus === 'requested' && status === 'verified') status = 'requires_renewal';
    d.verificationStatus = status;
    d.verifiedAt = iso(legacy.reviewedAt);
    d.verifiedBy = legacy.reviewedByUserId;
    d.verificationNote = legacy.reviewNotes;
    return d;
  });

  // Legacy verification remains valid only when backed by an accepted, unexpired document.
  const validDocs = records.documents.filter((d) =>
    (d.verificationStatus === 'verified' || d.verificationStatus === 'requires_renewal') && !d.flagged
  );
  if (state.verificationStatus === 'not_submitted' && profile.verificationStatus === 'verified' && validDocs.length > 0) {
    state.verificationStatus = 'verified';
  }
  if (state.verificationStatus === 'verified' && validDocs.length === 0) {
    state.verificationStatus = records.documents.some((d) => d.verificationStatus === 'expired') ? 'expired' : 'not_submitted';
  }

  const fileRows = await db.select().from(s.providerFiles)
    .where(and(eq(s.providerFiles.organizationId, organizationId), isNull(s.providerFiles.deletedAt)))
    .orderBy(asc(s.providerFiles.createdAt));
  const files: EcoFile[] = fileRows.map((file) => ({
    id: file.id,
    entityType: file.entityType,
    entityId: file.entityId,
    purpose: file.purpose,
    fileName: file.fileName,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    visibility: file.visibility,
    sharedOrganizationIds: Array.isArray(file.sharedOrganizationIds) ? file.sharedOrganizationIds as string[] : [],
    createdAt: file.createdAt.toISOString()
  }));

  const reviewRows = await db.select({
    review: s.providerReviews,
    detail: s.providerReviewDetails
  }).from(s.providerReviews)
    .leftJoin(s.providerReviewDetails, eq(s.providerReviewDetails.reviewId, s.providerReviews.id))
    .where(and(eq(s.providerReviews.providerOrganizationId, organizationId), eq(s.providerReviews.published, true)));

  return {
    organizationId,
    slug: base.slug,
    name: asText(identity.displayName) || base.name,
    listingStatus: profile.status,
    legacyVerificationStatus: profile.verificationStatus,
    state,
    records,
    files,
    reviews: reviewRows
      .filter((r) => !r.detail || r.detail.moderationStatus === 'published')
      .map(({ review, detail }) => ({
        id: review.id,
        rating: review.rating,
        body: review.body,
        providerResponse: review.providerResponse,
        createdAt: review.createdAt.toISOString(),
        qualityRating: review.qualityRating,
        communicationRating: review.communicationRating,
        professionalismRating: review.professionalismRating,
        timelinessRating: review.timelinessRating,
        responsivenessRating: detail?.responsivenessRating ?? null,
        specificationRating: detail?.specificationRating ?? null
      }))
  };
}

/**
 * Loads provider bundles in batches so publishing and directory pages do not
 * issue the same set of queries separately for every provider.
 * The cache exists only for the lifetime of this loader.
 */
export function createProviderBundleLoader(
  db: EcoDb,
  organizationIds: readonly string[]
): (organizationId: string) => Promise<ProviderBundle> {
  const ids = [...new Set(organizationIds)];
  const chunkSize = 100;
  const chunks = new Map<string, number>();
  ids.forEach((id, index) => chunks.set(id, Math.floor(index / chunkSize)));

  const tables = new Set<unknown>([
    s.providerProfiles,
    s.providerWorkHistory,
    s.providerPortfolioItems,
    s.providerVerificationDocuments,
    s.providerProfileCapabilities,
    s.providerEcosystemState,
    s.providerProfileCategories,
    s.providerFiles,
    ...ecoEntityKeys.map((entity) => ecoTable(entity))
  ]);

  type Chunk = {
    ids: string[];
    queries: Map<unknown, Promise<Map<string, Row[]>>>;
  };
  let current: { index: number; chunk: Chunk } | undefined;

  function grouped(rows: Row[], key: (row: Row) => string) {
    const map = new Map<string, Row[]>();
    for (const row of rows) {
      const id = key(row);
      const list = map.get(id);
      if (list) list.push(row);
      else map.set(id, [row]);
    }
    return map;
  }

  function load(chunk: Chunk, table: AnyTable): Promise<Map<string, Row[]>> {
    const existing = chunk.queries.get(table);
    if (existing) return existing;
    let query: Promise<Map<string, Row[]>>;
    if (table === s.organization) {
      query = db.select({
        id: s.organization.id,
        profile: s.providerProfiles,
        name: s.organization.name,
        slug: s.organization.slug
      }).from(s.organization)
        .leftJoin(s.providerProfiles, eq(s.providerProfiles.organizationId, s.organization.id))
        .where(and(inArray(s.organization.id, chunk.ids), eq(s.organization.kind, 'provider')))
        .then((rows) => new Map(rows.map(({ id, ...rest }) => [id, [rest as Row]])));
    } else if (table === s.providerReviews) {
      query = db.select({
        review: s.providerReviews,
        detail: s.providerReviewDetails
      }).from(s.providerReviews)
        .leftJoin(s.providerReviewDetails, eq(s.providerReviewDetails.reviewId, s.providerReviews.id))
        .where(and(inArray(s.providerReviews.providerOrganizationId, chunk.ids), eq(s.providerReviews.published, true)))
        .then((rows) => grouped(rows as Row[], (row) => row.review.providerOrganizationId));
    } else {
      const columns = getTableColumns(table) as Record<string, AnyTable>;
      const condition = table === s.providerFiles
        ? and(inArray(table.organizationId, chunk.ids), isNull(s.providerFiles.deletedAt))
        : inArray(table.organizationId, chunk.ids);
      const base = db.select().from(table as PgTable).where(condition);
      const result: Promise<Row[]> = columns.createdAt ? base.orderBy(asc(columns.createdAt)) : base;
      query = result.then((rows) => grouped(rows, (row) => row.organizationId));
    }
    chunk.queries.set(table, query);
    return query;
  }

  return async (organizationId: string) => {
    const index = chunks.get(organizationId);
    if (index === undefined) return loadProviderBundle(db, organizationId);
    if (!current || current.index !== index) {
      current = {
        index,
        chunk: { ids: ids.slice(index * chunkSize, (index + 1) * chunkSize), queries: new Map() }
      };
    }
    const chunk = current.chunk;
    let legacyImported = false;

    const adapter = new Proxy(db, {
      get(target, property) {
        if (property === 'insert') {
          return (...args: unknown[]) => {
            // Legacy data was imported; read the updated records directly.
            legacyImported = true;
            return (target.insert as (...values: unknown[]) => unknown).apply(target, args);
          };
        }
        if (property === 'select') {
          return (fields?: Record<string, AnyTable>) => {
            const original = () => (fields ? target.select(fields as never) : target.select()) as AnyTable;
            return {
              from(table: AnyTable) {
                if (legacyImported || (!tables.has(table) && table !== s.organization && table !== s.providerReviews)) {
                  return original().from(table);
                }
                let limit: number | undefined;
                const builder: AnyTable = {
                  leftJoin() { return builder; },
                  where() { return builder; },
                  orderBy() { return builder; },
                  limit(value: number) { limit = value; return builder; },
                  then(resolve: (value: Row[]) => unknown, reject: (reason: unknown) => unknown) {
                    return load(chunk, table).then((map) => {
                      let rows = map.get(organizationId) ?? [];
                      if (limit !== undefined) rows = rows.slice(0, limit);
                      return rows.map((row) => {
                        if (!fields || table === s.organization || table === s.providerReviews) {
                          return structuredClone(row);
                        }
                        return Object.fromEntries(Object.keys(fields).map((key) => [key, structuredClone(row[key])]));
                      });
                    }).then(resolve, reject);
                  }
                };
                return builder;
              }
            };
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      }
    });
    return loadProviderBundle(adapter, organizationId);
  };
}

export const identityBaseFields = [
  'providerTypeSlug', 'legalName', 'websiteUrl', 'hqCountry', 'hqCity',
  'yearEstablished', 'employeeBand', 'serviceArea'
] as const;

export function single(bundle: ProviderBundle, entity: EcoEntityKey): EcoData {
  return bundle.records[entity][0]?.data ?? {};
}

export function providerCategories(bundle: ProviderBundle): string[] {
  const spec = single(bundle, 'specializations');
  return [...new Set([...asList(spec.primaryCategories), ...asList(spec.secondaryCategories)])];
}

export function isFieldPublic(entity: EcoEntityKey, record: EcoRecord, fieldKey: string): boolean {
  const field = entityDef(entity).fields.find((f) => f.key === fieldKey);
  if (!field || field.privacy === 'secret' || field.type === 'secret') return false;
  if (entity === 'identity' && !fieldVisible(field, record.data)) return false;
  if (record.publicFields.includes(`-${fieldKey}`)) return false;
  if (field.privacy === 'private') return record.publicFields.includes(fieldKey);
  return true;
}

export type PublicProviderRecord = {
  id: string;
  data: EcoData;
  attributes: EcoData;
  verificationStatus: string;
  verifiedAt: string | null;
  updatedAt: string | null;
  files: Array<Pick<EcoFile, 'id' | 'fileName' | 'mimeType' | 'purpose' | 'visibility'>>;
};

export function projectPublicProvider(
  bundle: ProviderBundle,
  viewerOrganizationId?: string | null
) {
  const records = {} as Record<EcoEntityKey, PublicProviderRecord[]>;
  for (const entity of ecoEntityKeys) {
    records[entity] = [];
    for (const record of bundle.records[entity]) {
      if (record.flagged) continue;
      if (entity === 'documents') {
        if (
          (record.verificationStatus === 'verified' || record.verificationStatus === 'requires_renewal') &&
          record.data.showCredential === true &&
          !['identity', 'tax_document'].includes(asText(record.data.documentKind))
        ) {
          records[entity].push({
            id: record.id,
            data: Object.fromEntries(
              ['title', 'documentKind', 'issuingAuthority', 'expirationDate']
                .filter((key) => !record.publicFields.includes(`-${key}`))
                .map((key) => [key, asText(record.data[key])])
            ),
            attributes: {},
            verificationStatus: record.verificationStatus,
            verifiedAt: record.verifiedAt,
            updatedAt: record.updatedAt,
            files: []
          });
        }
        continue;
      }
      if (!entityDef(entity).singleton && record.data.visibility !== 'public') continue;

      const data: EcoData = {};
      const confidential = entity === 'experience' && record.data.confidentiality === 'confidential';
      if (confidential) {
        data.title = 'Confidential project';
        data.confidentiality = 'confidential';
        data.description = asText(record.data.publicSummary);
        for (const key of ['projectType', 'category', 'clientIndustry', 'startDate', 'completionDate']) {
          if (hasValue(record.data[key]) && isFieldPublic(entity, record, key)) data[key] = record.data[key]!;
        }
      } else {
        for (const field of entityDef(entity).fields) {
          if (isFieldPublic(entity, record, field.key) && hasValue(record.data[field.key])) {
            data[field.key] = record.data[field.key]!;
          }
        }
      }

      const attributes: EcoData = {};
      if (entity === 'capacity' || entity === 'offerings') {
        for (const [key, value] of Object.entries(record.attributes)) {
          if (privateCapacityAttributes.has(key)) {
            if (record.publicFields.includes(`attributes.${key}`)) attributes[key] = value;
          } else if (!record.publicFields.includes(`-attributes.${key}`)) {
            attributes[key] = value;
          }
        }
      }

      const files = confidential ? [] : bundle.files
        .filter((file) => file.entityType === entity && file.entityId === record.id)
        .filter((file) =>
          file.visibility === 'public' ||
          (file.visibility === 'shared' && !!viewerOrganizationId && file.sharedOrganizationIds.includes(viewerOrganizationId))
        )
        .map(({ id, fileName, mimeType, purpose, visibility }) => ({ id, fileName, mimeType, purpose, visibility }));

      if (entityDef(entity).singleton && Object.keys(data).length === 0 && files.length === 0) continue;
      records[entity].push({
        id: record.id,
        data,
        attributes,
        verificationStatus: record.verificationStatus,
        verifiedAt: record.verifiedAt,
        updatedAt: record.updatedAt,
        files
      });
    }
  }
  const reviews = bundle.reviews.map(({ id, rating, body, providerResponse, createdAt, qualityRating, communicationRating, professionalismRating, timelinessRating, responsivenessRating, specificationRating }) => ({
    id, rating, body, providerResponse, createdAt, qualityRating, communicationRating,
    professionalismRating, timelinessRating, responsivenessRating, specificationRating
  }));
  return {
    organizationId: bundle.organizationId,
    slug: bundle.slug,
    name: asText(records.identity[0]?.data.displayName),
    listingStatus: bundle.listingStatus,
    verified: bundle.state.verificationStatus === 'verified',
    records,
    reviews,
    rating: reviews.length ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(2)) : null
  };
}

export const privateCapacityAttributes = new Set(['stockQuantities', 'securityEvidence', 'projectReferences']);

export type PublicProviderProfile = ReturnType<typeof projectPublicProvider>;
