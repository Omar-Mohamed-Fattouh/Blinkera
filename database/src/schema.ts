import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
  type AnyPgColumn
} from 'drizzle-orm/pg-core';
import {
  opportunityMatchStatuses,
  opportunityStatuses
} from '@blinkera/domain/opportunities';
import { organizationKinds } from '@blinkera/domain/organizations';
import {
  analysisAdapters,
  analysisItemDecisions,
  analysisItemKinds
} from '@blinkera/domain/project-analysis';
import { projectStatuses } from '@blinkera/domain/projects';
import { proposalStatuses } from '@blinkera/domain/proposals';
import {
  agreementStatuses,
  negotiationParticipantKinds,
  negotiationThreadStatuses
} from '@blinkera/domain/negotiations';
import { notificationKinds } from '@blinkera/domain/notifications';
import {
  commissionPolicyKinds,
  commissionPolicyParties,
  ledgerEntryKinds
} from '@blinkera/domain/commerce';
import {
  conversationStatuses,
  conversationTypes,
  messageVisibilities,
  conversationParticipantRoles
} from '@blinkera/domain/conversations';
import {
  supportTicketPriorities,
  supportTicketStatuses,
  supportTeams
} from '@blinkera/domain/support-tickets';
import {
  commerceTransactionStatuses,
  milestoneStatuses
} from '@blinkera/domain/commerce-transactions';
import {
  paymentProviderIds,
  paymentStatuses,
  platformPaymentPurposes,
  refundStatuses
} from '@blinkera/domain/payments';
import { platformPricingMethods } from '@blinkera/domain/platform-pricing';
import { payoutStatuses } from '@blinkera/domain/payouts';
import { disputeCategories, disputeStatuses } from '@blinkera/domain/disputes';
import { providerProfileStatuses } from '@blinkera/domain/providers';
import { providerVerificationStatuses } from '@blinkera/domain/provider-types';
import {
  projectRequirementBuyerDecisions,
  projectRequirementOrigins,
  projectRequirementPriorities,
  projectRequirementRequiredness,
  projectRequirementStatuses,
  requestStatuses,
  requirementClarificationAuthorKinds
} from '@blinkera/domain/requirements';

const requestStatusSql = sql.raw(requestStatuses.map((status) => `'${status}'`).join(', '));
const projectRequirementStatusSql = sql.raw(projectRequirementStatuses.map((status) => `'${status}'`).join(', '));
const projectRequirementPrioritySql = sql.raw(projectRequirementPriorities.map((priority) => `'${priority}'`).join(', '));
const projectRequirementOriginSql = sql.raw(projectRequirementOrigins.map((origin) => `'${origin}'`).join(', '));
const projectRequirementRequirednessSql = sql.raw(
  projectRequirementRequiredness.map((value) => `'${value}'`).join(', ')
);
const projectRequirementBuyerDecisionSql = sql.raw(
  projectRequirementBuyerDecisions.map((value) => `'${value}'`).join(', ')
);
const requirementClarificationAuthorKindSql = sql.raw(
  requirementClarificationAuthorKinds.map((kind) => `'${kind}'`).join(', ')
);
const projectStatusSql = sql.raw(projectStatuses.map((status) => `'${status}'`).join(', '));
const providerProfileStatusSql = sql.raw(providerProfileStatuses.map((status) => `'${status}'`).join(', '));
const providerVerificationStatusSql = sql.raw(providerVerificationStatuses.map((status) => `'${status}'`).join(', '));
const analysisAdapterSql = sql.raw(analysisAdapters.map((adapter) => `'${adapter}'`).join(', '));
const analysisItemKindSql = sql.raw(analysisItemKinds.map((kind) => `'${kind}'`).join(', '));
const analysisItemDecisionSql = sql.raw(analysisItemDecisions.map((decision) => `'${decision}'`).join(', '));
const organizationKindSql = sql.raw(organizationKinds.map((kind) => `'${kind}'`).join(', '));
const opportunityStatusSql = sql.raw(opportunityStatuses.map((status) => `'${status}'`).join(', '));
const opportunityMatchStatusSql = sql.raw(opportunityMatchStatuses.map((status) => `'${status}'`).join(', '));
const proposalStatusSql = sql.raw(proposalStatuses.map((status) => `'${status}'`).join(', '));
const negotiationThreadStatusSql = sql.raw(negotiationThreadStatuses.map((status) => `'${status}'`).join(', '));
const negotiationParticipantKindSql = sql.raw(negotiationParticipantKinds.map((kind) => `'${kind}'`).join(', '));
const agreementStatusSql = sql.raw(agreementStatuses.map((status) => `'${status}'`).join(', '));
const commissionPolicyKindSql = sql.raw(commissionPolicyKinds.map((kind) => `'${kind}'`).join(', '));
const commissionPolicyPartySql = sql.raw(commissionPolicyParties.map((party) => `'${party}'`).join(', '));
const ledgerEntryKindSql = sql.raw(ledgerEntryKinds.map((kind) => `'${kind}'`).join(', '));
const notificationKindSql = sql.raw(notificationKinds.map((kind) => `'${kind}'`).join(', '));
const conversationTypeSql = sql.raw(conversationTypes.map((value) => `'${value}'`).join(', '));
const conversationStatusSql = sql.raw(conversationStatuses.map((value) => `'${value}'`).join(', '));
const messageVisibilitySql = sql.raw(messageVisibilities.map((value) => `'${value}'`).join(', '));
const conversationParticipantRoleSql = sql.raw(conversationParticipantRoles.map((value) => `'${value}'`).join(', '));
const supportTicketStatusSql = sql.raw(supportTicketStatuses.map((value) => `'${value}'`).join(', '));
const supportTicketPrioritySql = sql.raw(supportTicketPriorities.map((value) => `'${value}'`).join(', '));
const supportTeamSql = sql.raw(supportTeams.map((value) => `'${value}'`).join(', '));
const commerceTransactionStatusSql = sql.raw(commerceTransactionStatuses.map((value) => `'${value}'`).join(', '));
const milestoneStatusSql = sql.raw(milestoneStatuses.map((value) => `'${value}'`).join(', '));
const paymentStatusSql = sql.raw(paymentStatuses.map((value) => `'${value}'`).join(', '));
const paymentProviderIdSql = sql.raw(paymentProviderIds.map((value) => `'${value}'`).join(', '));
const platformPaymentPurposeSql = sql.raw(platformPaymentPurposes.map((value) => `'${value}'`).join(', '));
const platformPricingMethodSql = sql.raw(platformPricingMethods.map((value) => `'${value}'`).join(', '));
const refundStatusSql = sql.raw(refundStatuses.map((value) => `'${value}'`).join(', '));
const payoutStatusSql = sql.raw(payoutStatuses.map((value) => `'${value}'`).join(', '));
const disputeCategorySql = sql.raw(disputeCategories.map((value) => `'${value}'`).join(', '));
const disputeStatusSql = sql.raw(disputeStatuses.map((value) => `'${value}'`).join(', '));
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow().$onUpdate(() => new Date())
}, (table) => [
  index('user_email_idx').on(table.email)
]);

/** Personal identity for any signed-in user (1:1 with auth user). */
export const userProfiles = pgTable('user_profiles', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  phone: varchar('phone', { length: 40 }).notNull().default(''),
  phoneSecondary: varchar('phone_secondary', { length: 40 }).notNull().default(''),
  addressLine1: varchar('address_line1', { length: 200 }).notNull().default(''),
  addressLine2: varchar('address_line2', { length: 200 }).notNull().default(''),
  city: varchar('city', { length: 120 }).notNull().default(''),
  region: varchar('region', { length: 120 }).notNull().default(''),
  postalCode: varchar('postal_code', { length: 32 }).notNull().default(''),
  country: varchar('country', { length: 120 }).notNull().default(''),
  jobTitle: varchar('job_title', { length: 160 }).notNull().default(''),
  bio: varchar('bio', { length: 2000 }).notNull().default(''),
  avatarStorageKey: varchar('avatar_storage_key', { length: 260 }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow().$onUpdate(() => new Date()),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  activeOrganizationId: text('active_organization_id')
}, (table) => [
  index('session_user_id_idx').on(table.userId),
  index('session_active_organization_idx').on(table.activeOrganizationId)
]);

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow().$onUpdate(() => new Date())
}, (table) => [
  index('account_user_id_idx').on(table.userId),
  unique('account_provider_account_unique').on(table.providerId, table.accountId)
]);

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow().$onUpdate(() => new Date())
}, (table) => [
  index('verification_identifier_idx').on(table.identifier)
]);

export const organization = pgTable('organization', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logo: text('logo'),
  kind: varchar('kind', { length: 32 }).notNull().default('customer'),
  createdAt: timestamp('created_at').notNull(),
  metadata: text('metadata')
}, (table) => [
  index('organization_slug_idx').on(table.slug),
  index('organization_kind_idx').on(table.kind),
  check('organization_kind_check', sql`${table.kind} in (${organizationKindSql})`)
]);

export const member = pgTable('member', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  role: text('role').notNull().default('member'),
  createdAt: timestamp('created_at').notNull().defaultNow()
}, (table) => [
  unique('member_organization_user_unique').on(table.organizationId, table.userId),
  index('member_user_id_idx').on(table.userId),
  check('member_role_check', sql`${table.role} ~ '^(owner|admin|member|support|finance)(,(owner|admin|member|support|finance))*$'`)
]);

export const invitation = pgTable('invitation', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  role: text('role'),
  status: text('status').notNull().default('pending'),
  expiresAt: timestamp('expires_at').notNull(),
  inviterId: text('inviter_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').notNull().defaultNow()
}, (table) => [
  index('invitation_organization_id_idx').on(table.organizationId),
  index('invitation_email_idx').on(table.email),
  check('invitation_status_check', sql`${table.status} in ('pending', 'accepted', 'rejected', 'canceled')`),
  check('invitation_role_check', sql`${table.role} is null or ${table.role} ~ '^(owner|admin|member|support|finance)(,(owner|admin|member|support|finance))*$'`)
]);

export const emailMessages = pgTable('email_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  recipient: varchar('recipient', { length: 254 }).notNull(),
  purpose: varchar('purpose', { length: 40 }).notNull(),
  link: text('link').notNull(),
  /** Plaintext OTP / message body for outbox copy-paste and audit. */
  body: text('body'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('email_messages_created_at_idx').on(table.createdAt),
  check('email_messages_purpose_check', sql`${table.purpose} in ('verify_email', 'reset_password', 'organization_invitation')`)
]);

export const aiUsageRecords = pgTable('ai_usage_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  provider: varchar('provider', { length: 32 }).notNull(),
  model: varchar('model', { length: 80 }),
  promptVersion: varchar('prompt_version', { length: 80 }).notNull(),
  requestType: varchar('request_type', { length: 40 }).notNull(),
  inputTokens: integer('input_tokens'),
  outputTokens: integer('output_tokens'),
  estimatedCostUsd: varchar('estimated_cost_usd', { length: 32 }),
  durationMs: integer('duration_ms').notNull(),
  success: boolean('success').notNull(),
  errorCode: varchar('error_code', { length: 80 }),
  organizationId: text('organization_id').references(() => organization.id, { onDelete: 'set null' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('ai_usage_provider_created_idx').on(table.provider, table.createdAt),
  index('ai_usage_project_created_idx').on(table.projectId, table.createdAt),
  check('ai_usage_provider_check', sql`${table.provider} in ('deterministic_dev', 'openai', 'python_nlp', 'gemini')`)
]);

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  recipientUserId: text('recipient_user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  organizationId: text('organization_id').references(() => organization.id, { onDelete: 'cascade' }),
  kind: varchar('kind', { length: 40 }).notNull(),
  title: varchar('title', { length: 160 }).notNull(),
  body: varchar('body', { length: 500 }).notNull(),
  href: varchar('href', { length: 500 }).notNull(),
  priority: varchar('priority', { length: 16 }).notNull().default('normal'),
  actorUserId: text('actor_user_id').references(() => user.id, { onDelete: 'set null' }),
  readAt: timestamp('read_at', { withTimezone: true }),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  snoozedUntil: timestamp('snoozed_until', { withTimezone: true }),
  pinnedAt: timestamp('pinned_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  groupKey: varchar('group_key', { length: 120 }),
  metadataJson: text('metadata_json'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('notifications_recipient_created_idx').on(table.recipientUserId, table.createdAt),
  index('notifications_recipient_unread_idx').on(table.recipientUserId, table.readAt),
  index('notifications_recipient_state_idx').on(
    table.recipientUserId,
    table.deletedAt,
    table.archivedAt,
    table.snoozedUntil
  ),
  check('notifications_kind_check', sql`${table.kind} in (${notificationKindSql})`),
  check('notifications_priority_check', sql`${table.priority} in ('urgent','high','normal','low')`)
]);

/** Guided Business Discovery sessions (AI Intelligence Engine 2.0). */
export const aiDiscoverySessions = pgTable('ai_discovery_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  organizationId: text('organization_id').references(() => organization.id, { onDelete: 'set null' }),
  locale: varchar('locale', { length: 8 }).notNull().default('en'),
  ideaText: varchar('idea_text', { length: 2000 }).notNull().default(''),
  stage: varchar('stage', { length: 64 }).notNull().default('EARLY_IDEA'),
  completenessScore: integer('completeness_score').notNull().default(0),
  answersJson: text('answers_json').notNull().default('[]'),
  briefJson: text('brief_json'),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  adapter: varchar('adapter', { length: 32 }).notNull().default('deterministic_dev'),
  promptVersion: varchar('prompt_version', { length: 80 }).notNull().default('business-discovery.turn.v1'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('ai_discovery_sessions_user_idx').on(table.userId, table.updatedAt),
  check('ai_discovery_sessions_score_check', sql`${table.completenessScore} >= 0 and ${table.completenessScore} <= 100`)
]);

export const aiBlueprintVersions = pgTable('ai_blueprint_versions', {
  id: uuid('id').primaryKey().defaultRandom(),
  discoverySessionId: uuid('discovery_session_id').notNull().references(() => aiDiscoverySessions.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  versionNumber: integer('version_number').notNull().default(1),
  blueprintJson: text('blueprint_json').notNull(),
  adapter: varchar('adapter', { length: 32 }).notNull().default('deterministic_dev'),
  promptVersion: varchar('prompt_version', { length: 80 }).notNull(),
  createdByUserId: text('created_by_user_id').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('ai_blueprint_versions_session_version_unique').on(table.discoverySessionId, table.versionNumber),
  index('ai_blueprint_versions_session_idx').on(table.discoverySessionId, table.createdAt)
]);

export const aiEmbeddings = pgTable('ai_embeddings', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerKind: varchar('owner_kind', { length: 40 }).notNull(),
  ownerId: varchar('owner_id', { length: 80 }).notNull(),
  model: varchar('model', { length: 80 }).notNull(),
  adapter: varchar('adapter', { length: 40 }).notNull(),
  dimensions: integer('dimensions').notNull(),
  vectorJson: text('vector_json').notNull(),
  contentHash: varchar('content_hash', { length: 64 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('ai_embeddings_owner_model_unique').on(table.ownerKind, table.ownerId, table.model),
  index('ai_embeddings_owner_idx').on(table.ownerKind, table.ownerId)
]);

export const aiMemoryItems = pgTable('ai_memory_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  scopeKind: varchar('scope_kind', { length: 40 }).notNull(),
  scopeId: varchar('scope_id', { length: 80 }).notNull(),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  organizationId: text('organization_id').references(() => organization.id, { onDelete: 'set null' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  key: varchar('key', { length: 120 }).notNull(),
  valueJson: text('value_json').notNull(),
  source: varchar('source', { length: 40 }).notNull().default('customer_confirmed'),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('ai_memory_scope_idx').on(table.scopeKind, table.scopeId, table.key)
]);

export const aiUserFeedback = pgTable('ai_user_feedback', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  organizationId: text('organization_id').references(() => organization.id, { onDelete: 'set null' }),
  targetKind: varchar('target_kind', { length: 40 }).notNull(),
  targetId: varchar('target_id', { length: 80 }).notNull(),
  rating: integer('rating'),
  helpful: boolean('helpful'),
  comment: varchar('comment', { length: 1000 }).notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('ai_user_feedback_target_idx').on(table.targetKind, table.targetId, table.createdAt)
]);

export const aiResearchSources = pgTable('ai_research_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id').references(() => aiDiscoverySessions.id, { onDelete: 'set null' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  query: varchar('query', { length: 500 }).notNull(),
  title: varchar('title', { length: 300 }).notNull(),
  url: varchar('url', { length: 1000 }).notNull().default(''),
  snippet: varchar('snippet', { length: 2000 }).notNull().default(''),
  retrievedAt: timestamp('retrieved_at', { withTimezone: true }).notNull().defaultNow(),
  reliability: varchar('reliability', { length: 40 }).notNull().default('unverified'),
  adapter: varchar('adapter', { length: 40 }).notNull(),
  createdByUserId: text('created_by_user_id').references(() => user.id, { onDelete: 'set null' })
}, (table) => [
  index('ai_research_sources_session_idx').on(table.sessionId, table.retrievedAt)
]);

export const aiDiscoveryDocuments = pgTable('ai_discovery_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id').notNull().references(() => aiDiscoverySessions.id, { onDelete: 'cascade' }),
  fileName: varchar('file_name', { length: 260 }).notNull(),
  mimeType: varchar('mime_type', { length: 120 }).notNull().default('text/plain'),
  storageRef: varchar('storage_ref', { length: 500 }).notNull().default(''),
  extractedText: text('extracted_text').notNull().default(''),
  extractionAdapter: varchar('extraction_adapter', { length: 40 }).notNull().default('deterministic_dev'),
  reviewStatus: varchar('review_status', { length: 32 }).notNull().default('pending_review'),
  uploadedByUserId: text('uploaded_by_user_id').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('ai_discovery_documents_session_idx').on(table.sessionId, table.createdAt)
]);

export const aiDiscoveryMessages = pgTable('ai_discovery_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id').notNull().references(() => aiDiscoverySessions.id, { onDelete: 'cascade' }),
  role: varchar('role', { length: 16 }).notNull(),
  content: text('content').notNull(),
  metadataJson: text('metadata_json').notNull().default('{}'),
  attachmentId: uuid('attachment_id').references(() => aiDiscoveryDocuments.id, { onDelete: 'set null' }),
  adapter: varchar('adapter', { length: 32 }),
  promptVersion: varchar('prompt_version', { length: 80 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('ai_discovery_messages_session_idx').on(table.sessionId, table.createdAt),
  check('ai_discovery_messages_role_check', sql`${table.role} in ('user', 'assistant', 'system')`)
]);

export const aiRuns = pgTable('ai_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  workflow: varchar('workflow', { length: 80 }).notNull(),
  status: varchar('status', { length: 32 }).notNull().default('queued'),
  adapter: varchar('adapter', { length: 40 }).notNull().default('deterministic_dev'),
  promptVersion: varchar('prompt_version', { length: 80 }).notNull().default(''),
  organizationId: text('organization_id').references(() => organization.id, { onDelete: 'set null' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  inputJson: text('input_json').notNull().default('{}'),
  outputJson: text('output_json').notNull().default('{}'),
  errorCode: varchar('error_code', { length: 80 }),
  estimatedCostUsd: varchar('estimated_cost_usd', { length: 32 }),
  durationMs: integer('duration_ms'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('ai_runs_workflow_created_idx').on(table.workflow, table.createdAt)
]);

export const userRelations = relations(user, ({ many, one }) => ({
  sessions: many(session),
  accounts: many(account),
  members: many(member),
  invitations: many(invitation),
  profile: one(userProfiles, {
    fields: [user.id],
    references: [userProfiles.userId]
  })
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id]
  })
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id]
  })
}));

export const organizationRelations = relations(organization, ({ many }) => ({
  members: many(member),
  invitations: many(invitation)
}));

export const memberRelations = relations(member, ({ one }) => ({
  organization: one(organization, {
    fields: [member.organizationId],
    references: [organization.id]
  }),
  user: one(user, {
    fields: [member.userId],
    references: [user.id]
  })
}));

export const invitationRelations = relations(invitation, ({ one }) => ({
  organization: one(organization, {
    fields: [invitation.organizationId],
    references: [organization.id]
  }),
  user: one(user, {
    fields: [invitation.inviterId],
    references: [user.id]
  })
}));

export const categories = pgTable('categories', {
  slug: varchar('slug', { length: 80 }).primaryKey(),
  label: varchar('label', { length: 120 }).notNull().unique(),
  parentSlug: varchar('parent_slug', { length: 80 }).references(
    (): AnyPgColumn => categories.slug,
    { onDelete: 'set null' }
  ),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('categories_parent_slug_idx').on(table.parentSlug),
  check('categories_parent_not_self_check', sql`${table.parentSlug} is null or ${table.parentSlug} <> ${table.slug}`)
]);

export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'restrict' }),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  name: varchar('name', { length: 120 }).notNull(),
  objective: varchar('objective', { length: 4000 }).notNull(),
  budget: varchar('budget', { length: 1000 }).notNull().default(''),
  deadline: varchar('deadline', { length: 1000 }).notNull().default(''),
  status: varchar('status', { length: 32 }).notNull().default('draft'),
  buyerServiceFeeStatus: varchar('buyer_service_fee_status', { length: 32 }).notNull().default('required'),
  buyerServiceFeePaidAt: timestamp('buyer_service_fee_paid_at', { withTimezone: true }),
  buyerServiceFeeInvoiceId: uuid('buyer_service_fee_invoice_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('projects_organization_created_idx').on(table.organizationId, table.createdAt),
  index('projects_buyer_service_fee_status_idx').on(table.buyerServiceFeeStatus),
  check('projects_status_check', sql`${table.status} in (${projectStatusSql})`),
  check(
    'projects_buyer_service_fee_status_check',
    sql`${table.buyerServiceFeeStatus} in ('not_required_legacy', 'required', 'pending', 'paid', 'failed', 'refunded')`
  )
]);

export const projectEvents = pgTable('project_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  actorUserId: text('actor_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  eventType: varchar('event_type', { length: 40 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('project_events_project_created_idx').on(table.projectId, table.createdAt),
  check('project_events_type_check', sql`${table.eventType} in ('created', 'updated', 'status_changed', 'draft_attached', 'submitted', 'analysis_created', 'analysis_decision')`)
]);

export const projectAnalyses = pgTable('project_analyses', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  adapter: varchar('adapter', { length: 40 }).notNull(),
  summary: varchar('summary', { length: 1000 }).notNull(),
  suggestedCategorySlug: varchar('suggested_category_slug', { length: 80 }).references(() => categories.slug),
  completenessScore: integer('completeness_score').notNull().default(0),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('project_analyses_project_created_idx').on(table.projectId, table.createdAt),
  check('project_analyses_adapter_check', sql`${table.adapter} in (${analysisAdapterSql})`),
  check('project_analyses_completeness_check', sql`${table.completenessScore} >= 0 and ${table.completenessScore} <= 100`)
]);

export const projectAnalysisItems = pgTable('project_analysis_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  analysisId: uuid('analysis_id').notNull().references(() => projectAnalyses.id, { onDelete: 'cascade' }),
  kind: varchar('kind', { length: 32 }).notNull(),
  content: varchar('content', { length: 2000 }).notNull(),
  decision: varchar('decision', { length: 32 }).notNull().default('pending'),
  decidedByUserId: text('decided_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('project_analysis_items_analysis_idx').on(table.analysisId),
  check('project_analysis_items_kind_check', sql`${table.kind} in (${analysisItemKindSql})`),
  check('project_analysis_items_decision_check', sql`${table.decision} in (${analysisItemDecisionSql})`)
]);

export const projectRequirements = pgTable('project_requirements', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  analysisId: uuid('analysis_id').references(() => projectAnalyses.id, { onDelete: 'set null' }),
  title: varchar('title', { length: 160 }).notNull(),
  description: varchar('description', { length: 2000 }).notNull().default(''),
  categorySlug: varchar('category_slug', { length: 80 }).references(() => categories.slug),
  priority: varchar('priority', { length: 16 }).notNull().default('medium'),
  origin: varchar('origin', { length: 32 }).notNull().default('ai_inferred'),
  confidence: integer('confidence').notNull().default(50),
  reason: varchar('reason', { length: 600 }).notNull(),
  status: varchar('status', { length: 32 }).notNull().default('suggested'),
  requiredness: varchar('requiredness', { length: 16 }).notNull().default('required'),
  missingInformation: varchar('missing_information', { length: 600 }).notNull().default(''),
  buyerDecision: varchar('buyer_decision', { length: 16 }).notNull().default('pending'),
  sortOrder: integer('sort_order').notNull().default(0),
  clarificationQuestion: varchar('clarification_question', { length: 1000 }),
  clarificationAnswer: varchar('clarification_answer', { length: 2000 }),
  clarificationAskedAt: timestamp('clarification_asked_at', { withTimezone: true }),
  clarificationAskedByUserId: text('clarification_asked_by_user_id').references(() => user.id, { onDelete: 'set null' }),
  clarificationAnsweredAt: timestamp('clarification_answered_at', { withTimezone: true }),
  clarificationAnsweredByUserId: text('clarification_answered_by_user_id').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('project_requirements_project_idx').on(table.projectId, table.sortOrder),
  index('project_requirements_status_idx').on(table.status),
  check('project_requirements_status_check', sql`${table.status} in (${projectRequirementStatusSql})`),
  check('project_requirements_priority_check', sql`${table.priority} in (${projectRequirementPrioritySql})`),
  check('project_requirements_origin_check', sql`${table.origin} in (${projectRequirementOriginSql})`),
  check(
    'project_requirements_requiredness_check',
    sql`${table.requiredness} in (${projectRequirementRequirednessSql})`
  ),
  check(
    'project_requirements_buyer_decision_check',
    sql`${table.buyerDecision} in (${projectRequirementBuyerDecisionSql})`
  ),
  check('project_requirements_confidence_check', sql`${table.confidence} >= 0 and ${table.confidence} <= 100`)
]);

/** Materialized dependency edges from blueprint operational needs (soft sequencing for ops). */
export const projectRequirementDependencies = pgTable('project_requirement_dependencies', {
  id: uuid('id').primaryKey().defaultRandom(),
  requirementId: uuid('requirement_id').notNull().references(() => projectRequirements.id, { onDelete: 'cascade' }),
  dependsOnRequirementId: uuid('depends_on_requirement_id').notNull().references(() => projectRequirements.id, { onDelete: 'cascade' }),
  source: varchar('source', { length: 40 }).notNull().default('blueprint'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('project_requirement_dependencies_edge_unique').on(table.requirementId, table.dependsOnRequirementId),
  index('project_requirement_dependencies_requirement_idx').on(table.requirementId),
  index('project_requirement_dependencies_depends_idx').on(table.dependsOnRequirementId),
  check(
    'project_requirement_dependencies_source_check',
    sql`${table.source} in ('blueprint', 'ops', 'system')`
  ),
  check(
    'project_requirement_dependencies_not_self_check',
    sql`${table.requirementId} <> ${table.dependsOnRequirementId}`
  )
]);

/** Multi-message clarification thread per requirement (keeps denormalized latest Q/A on project_requirements). */
export const requirementClarificationMessages = pgTable('requirement_clarification_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  requirementId: uuid('requirement_id').notNull().references(() => projectRequirements.id, { onDelete: 'cascade' }),
  authorUserId: text('author_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  authorKind: varchar('author_kind', { length: 32 }).notNull(),
  body: varchar('body', { length: 2000 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('requirement_clarification_messages_requirement_created_idx').on(table.requirementId, table.createdAt),
  check(
    'requirement_clarification_messages_author_kind_check',
    sql`${table.authorKind} in (${requirementClarificationAuthorKindSql})`
  ),
  check('requirement_clarification_messages_body_check', sql`char_length(trim(${table.body})) >= 1`)
]);

export const opportunities = pgTable('opportunities', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'restrict' }),
  requirementId: uuid('requirement_id').references(() => projectRequirements.id, { onDelete: 'set null' }),
  title: varchar('title', { length: 160 }).notNull(),
  publicBrief: varchar('public_brief', { length: 2000 }).notNull(),
  categorySlug: varchar('category_slug', { length: 80 }).references(() => categories.slug),
  status: varchar('status', { length: 32 }).notNull().default('draft'),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  publishedByUserId: text('published_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('opportunities_project_idx').on(table.projectId),
  unique('opportunities_requirement_unique').on(table.requirementId),
  index('opportunities_status_created_idx').on(table.status, table.createdAt),
  index('opportunities_category_idx').on(table.categorySlug),
  check('opportunities_status_check', sql`${table.status} in (${opportunityStatusSql})`)
]);

export const opportunityMatches = pgTable('opportunity_matches', {
  id: uuid('id').primaryKey().defaultRandom(),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id, { onDelete: 'cascade' }),
  providerOrganizationId: text('provider_organization_id').notNull().references(() => organization.id, { onDelete: 'restrict' }),
  eligibilityReason: varchar('eligibility_reason', { length: 240 }).notNull(),
  status: varchar('status', { length: 32 }).notNull().default('eligible'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('opportunity_matches_provider_unique').on(table.opportunityId, table.providerOrganizationId),
  index('opportunity_matches_provider_idx').on(table.providerOrganizationId),
  check('opportunity_matches_status_check', sql`${table.status} in (${opportunityMatchStatusSql})`)
]);

export const opportunityEvents = pgTable('opportunity_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id, { onDelete: 'cascade' }),
  actorUserId: text('actor_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  eventType: varchar('event_type', { length: 40 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('opportunity_events_opportunity_created_idx').on(table.opportunityId, table.createdAt),
  check('opportunity_events_type_check', sql`${table.eventType} in ('created', 'published', 'matched', 'closed', 'cancelled')`)
]);

export const proposals = pgTable('proposals', {
  id: uuid('id').primaryKey().defaultRandom(),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id, { onDelete: 'restrict' }),
  providerOrganizationId: text('provider_organization_id').notNull().references(() => organization.id, { onDelete: 'restrict' }),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  status: varchar('status', { length: 32 }).notNull().default('draft'),
  currentVersion: integer('current_version').notNull().default(1),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('proposals_opportunity_provider_unique').on(table.opportunityId, table.providerOrganizationId),
  index('proposals_provider_created_idx').on(table.providerOrganizationId, table.createdAt),
  index('proposals_opportunity_status_idx').on(table.opportunityId, table.status),
  index('proposals_expires_at_idx').on(table.expiresAt),
  check('proposals_status_check', sql`${table.status} in (${proposalStatusSql})`),
  check('proposals_version_check', sql`${table.currentVersion} >= 1`)
]);

export const proposalVersions = pgTable('proposal_versions', {
  id: uuid('id').primaryKey().defaultRandom(),
  proposalId: uuid('proposal_id').notNull().references(() => proposals.id, { onDelete: 'cascade' }),
  versionNumber: integer('version_number').notNull(),
  title: varchar('title', { length: 160 }).notNull(),
  summary: varchar('summary', { length: 1200 }).notNull(),
  priceAmount: varchar('price_amount', { length: 32 }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull().default('EGP'),
  deliveryTimeline: varchar('delivery_timeline', { length: 160 }).notNull(),
  commercialTerms: varchar('commercial_terms', { length: 1200 }).notNull().default(''),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('proposal_versions_unique').on(table.proposalId, table.versionNumber),
  index('proposal_versions_proposal_idx').on(table.proposalId),
  check('proposal_versions_number_check', sql`${table.versionNumber} >= 1`),
  check('proposal_versions_currency_check', sql`${table.currency} ~ '^[A-Z]{3}$'`),
  check('proposal_versions_price_check', sql`${table.priceAmount} ~ '^[0-9]+(\\.[0-9]{2})?$'`)
]);

export const proposalEvents = pgTable('proposal_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  proposalId: uuid('proposal_id').notNull().references(() => proposals.id, { onDelete: 'cascade' }),
  actorUserId: text('actor_user_id').references(() => user.id, { onDelete: 'restrict' }),
  eventType: varchar('event_type', { length: 40 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('proposal_events_proposal_created_idx').on(table.proposalId, table.createdAt),
  check('proposal_events_type_check', sql`${table.eventType} in ('created', 'revised', 'submitted', 'withdrawn', 'status_changed', 'evaluated', 'shortlisted', 'expired')`)
]);

export const proposalEvaluations = pgTable('proposal_evaluations', {
  id: uuid('id').primaryKey().defaultRandom(),
  proposalId: uuid('proposal_id').notNull().references(() => proposals.id, { onDelete: 'cascade' }),
  proposalVersion: integer('proposal_version').notNull(),
  adapter: varchar('adapter', { length: 40 }).notNull(),
  totalScore: integer('total_score').notNull(),
  criteriaJson: text('criteria_json').notNull(),
  risksJson: text('risks_json').notNull(),
  summary: varchar('summary', { length: 1000 }).notNull(),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('proposal_evaluations_proposal_created_idx').on(table.proposalId, table.createdAt),
  check('proposal_evaluations_adapter_check', sql`${table.adapter} in ('deterministic_dev')`),
  check('proposal_evaluations_adapter_check', sql`${table.adapter} in ('deterministic_dev', 'openai')`),
  check('proposal_evaluations_version_check', sql`${table.proposalVersion} >= 1`)
]);

export const proposalShortlists = pgTable('proposal_shortlists', {
  proposalId: uuid('proposal_id').primaryKey().references(() => proposals.id, { onDelete: 'cascade' }),
  evaluationId: uuid('evaluation_id').references(() => proposalEvaluations.id, { onDelete: 'restrict' }),
  reason: varchar('reason', { length: 500 }).notNull(),
  decidedByUserId: text('decided_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  decidedAt: timestamp('decided_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  check('proposal_shortlists_reason_check', sql`char_length(trim(${table.reason})) >= 8`)
]);

export const negotiationThreads = pgTable('negotiation_threads', {
  id: uuid('id').primaryKey().defaultRandom(),
  proposalId: uuid('proposal_id').notNull().references(() => proposals.id, { onDelete: 'restrict' }),
  status: varchar('status', { length: 32 }).notNull().default('open'),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('negotiation_threads_proposal_unique').on(table.proposalId),
  index('negotiation_threads_status_idx').on(table.status),
  check('negotiation_threads_status_check', sql`${table.status} in (${negotiationThreadStatusSql})`)
]);

export const negotiationMessages = pgTable('negotiation_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  threadId: uuid('thread_id').notNull().references(() => negotiationThreads.id, { onDelete: 'cascade' }),
  authorUserId: text('author_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  authorKind: varchar('author_kind', { length: 32 }).notNull(),
  body: varchar('body', { length: 2000 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('negotiation_messages_thread_created_idx').on(table.threadId, table.createdAt),
  check('negotiation_messages_author_kind_check', sql`${table.authorKind} in (${negotiationParticipantKindSql})`),
  check('negotiation_messages_body_check', sql`char_length(trim(${table.body})) >= 1`)
]);

export const agreements = pgTable('agreements', {
  id: uuid('id').primaryKey().defaultRandom(),
  proposalId: uuid('proposal_id').notNull().references(() => proposals.id, { onDelete: 'restrict' }),
  versionNumber: integer('version_number').notNull().default(1),
  status: varchar('status', { length: 32 }).notNull().default('draft'),
  title: varchar('title', { length: 160 }).notNull(),
  scopeSummary: varchar('scope_summary', { length: 2000 }).notNull(),
  commercialTerms: varchar('commercial_terms', { length: 2000 }).notNull(),
  customerPartyName: varchar('customer_party_name', { length: 160 }).notNull(),
  providerPartyName: varchar('provider_party_name', { length: 160 }).notNull(),
  intermediaryDisclosure: varchar('intermediary_disclosure', { length: 500 }).notNull(),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  recordedByUserId: text('recorded_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
  recordedAt: timestamp('recorded_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('agreements_proposal_version_unique').on(table.proposalId, table.versionNumber),
  index('agreements_proposal_status_idx').on(table.proposalId, table.status),
  check('agreements_status_check', sql`${table.status} in (${agreementStatusSql})`),
  check('agreements_version_check', sql`${table.versionNumber} >= 1`)
]);

export const commissionPolicies = pgTable('commission_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 120 }).notNull(),
  kind: varchar('kind', { length: 32 }).notNull(),
  party: varchar('party', { length: 32 }).notNull().default('provider'),
  percentageRate: varchar('percentage_rate', { length: 32 }),
  fixedAmount: varchar('fixed_amount', { length: 32 }),
  minimumFee: varchar('minimum_fee', { length: 32 }),
  maximumFee: varchar('maximum_fee', { length: 32 }),
  currency: varchar('currency', { length: 3 }).notNull().default('EGP'),
  categorySlug: varchar('category_slug', { length: 80 }).references(() => categories.slug),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull().defaultNow(),
  effectiveTo: timestamp('effective_to', { withTimezone: true }),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('commission_policies_category_effective_idx').on(table.categorySlug, table.effectiveFrom),
  index('commission_policies_party_effective_idx').on(table.party, table.effectiveFrom),
  check('commission_policies_kind_check', sql`${table.kind} in (${commissionPolicyKindSql})`),
  check('commission_policies_party_check', sql`${table.party} in (${commissionPolicyPartySql})`),
  check('commission_policies_currency_check', sql`${table.currency} ~ '^[A-Z]{3}$'`)
]);

export const financialLedgerEntries = pgTable('financial_ledger_entries', {
  id: uuid('id').primaryKey().defaultRandom(),
  agreementId: uuid('agreement_id').notNull().references(() => agreements.id, { onDelete: 'restrict' }),
  policyId: uuid('policy_id').references(() => commissionPolicies.id, { onDelete: 'restrict' }),
  entryKind: varchar('entry_kind', { length: 40 }).notNull(),
  amount: varchar('amount', { length: 32 }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull(),
  memo: varchar('memo', { length: 500 }).notNull().default(''),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('financial_ledger_agreement_created_idx').on(table.agreementId, table.createdAt),
  check('financial_ledger_kind_check', sql`${table.entryKind} in (${ledgerEntryKindSql})`),
  check('financial_ledger_currency_check', sql`${table.currency} ~ '^[A-Z]{3}$'`),
  check('financial_ledger_amount_check', sql`${table.amount} ~ '^[0-9]+(\\.[0-9]{2})?$'`)
]);

export const providerTypes = pgTable('provider_types', {
  slug: varchar('slug', { length: 80 }).primaryKey(),
  label: varchar('label', { length: 120 }).notNull().unique(),
  description: varchar('description', { length: 500 }).notNull().default(''),
  suggestedCategorySlugsJson: text('suggested_category_slugs_json').notNull().default('[]'),
  sortOrder: integer('sort_order').notNull().default(100),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const providerProfiles = pgTable('provider_profiles', {
  organizationId: text('organization_id').primaryKey().references(() => organization.id, { onDelete: 'restrict' }),
  summary: varchar('summary', { length: 800 }).notNull().default(''),
  serviceArea: varchar('service_area', { length: 160 }).notNull().default(''),
  status: varchar('status', { length: 32 }).notNull().default('draft'),
  providerTypeSlug: varchar('provider_type_slug', { length: 80 }).references(() => providerTypes.slug, { onDelete: 'set null' }),
  legalName: varchar('legal_name', { length: 160 }).notNull().default(''),
  websiteUrl: varchar('website_url', { length: 300 }).notNull().default(''),
  hqCountry: varchar('hq_country', { length: 80 }).notNull().default(''),
  hqCity: varchar('hq_city', { length: 120 }).notNull().default(''),
  yearEstablished: integer('year_established'),
  employeeBand: varchar('employee_band', { length: 32 }).notNull().default(''),
  verificationStatus: varchar('verification_status', { length: 32 }).notNull().default('unverified'),
  onboardingStep: varchar('onboarding_step', { length: 32 }).notNull().default('identity'),
  profileCompleteness: integer('profile_completeness').notNull().default(0),
  attributesJson: text('attributes_json').notNull().default('{}'),
  updatedByUserId: text('updated_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('provider_profiles_status_idx').on(table.status),
  index('provider_profiles_type_idx').on(table.providerTypeSlug),
  index('provider_profiles_verification_idx').on(table.verificationStatus),
  check('provider_profiles_status_check', sql`${table.status} in (${providerProfileStatusSql})`),
  check('provider_profiles_verification_status_check', sql`${table.verificationStatus} in (${providerVerificationStatusSql})`),
  check('provider_profiles_completeness_check', sql`${table.profileCompleteness} >= 0 and ${table.profileCompleteness} <= 100`)
]);

export const providerProfileCategories = pgTable('provider_profile_categories', {
  organizationId: text('organization_id').notNull().references(() => providerProfiles.organizationId, { onDelete: 'cascade' }),
  categorySlug: varchar('category_slug', { length: 80 }).notNull().references(() => categories.slug),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('provider_profile_categories_unique').on(table.organizationId, table.categorySlug),
  index('provider_profile_categories_category_idx').on(table.categorySlug)
]);

export const providerProfileCapabilities = pgTable('provider_profile_capabilities', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: text('organization_id').notNull().references(() => providerProfiles.organizationId, { onDelete: 'cascade' }),
  capability: varchar('capability', { length: 80 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('provider_profile_capabilities_unique').on(table.organizationId, table.capability),
  index('provider_profile_capabilities_capability_idx').on(table.capability)
]);

export const providerPortfolioItems = pgTable('provider_portfolio_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: text('organization_id').notNull().references(() => providerProfiles.organizationId, { onDelete: 'cascade' }),
  title: varchar('title', { length: 160 }).notNull(),
  summary: varchar('summary', { length: 1000 }).notNull().default(''),
  industry: varchar('industry', { length: 120 }).notNull().default(''),
  categorySlug: varchar('category_slug', { length: 80 }).references(() => categories.slug, { onDelete: 'set null' }),
  role: varchar('role', { length: 160 }).notNull().default(''),
  externalUrl: varchar('external_url', { length: 500 }).notNull().default(''),
  published: boolean('published').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('provider_portfolio_org_idx').on(table.organizationId, table.sortOrder)
]);

export const providerVerificationDocuments = pgTable('provider_verification_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: text('organization_id').notNull().references(() => providerProfiles.organizationId, { onDelete: 'cascade' }),
  documentKind: varchar('document_kind', { length: 64 }).notNull(),
  title: varchar('title', { length: 160 }).notNull(),
  storageRef: varchar('storage_ref', { length: 500 }).notNull().default(''),
  notes: varchar('notes', { length: 500 }).notNull().default(''),
  status: varchar('status', { length: 32 }).notNull().default('submitted'),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  reviewedByUserId: text('reviewed_by_user_id').references(() => user.id, { onDelete: 'set null' }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  reviewNotes: varchar('review_notes', { length: 500 }).notNull().default(''),
  submittedByUserId: text('submitted_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('provider_verification_docs_org_idx').on(table.organizationId, table.createdAt),
  check(
    'provider_verification_documents_status_check',
    sql`${table.status} in ('submitted', 'under_review', 'accepted', 'rejected', 'expired')`
  )
]);

export const providerWorkHistory = pgTable('provider_work_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: text('organization_id').notNull().references(() => providerProfiles.organizationId, { onDelete: 'cascade' }),
  title: varchar('title', { length: 160 }).notNull(),
  categorySlug: varchar('category_slug', { length: 80 }),
  customerVisibleSummary: varchar('customer_visible_summary', { length: 1000 }).notNull().default(''),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  verifiedCompletion: boolean('verified_completion').notNull().default(false),
  sourceAgreementId: uuid('source_agreement_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('provider_work_history_org_idx').on(table.organizationId, table.completedAt)
]);

/** Buyer reviews only after a recorded agreement — never fabricated star averages. */
export const providerReviews = pgTable('provider_reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  providerOrganizationId: text('provider_organization_id').notNull().references(() => providerProfiles.organizationId, { onDelete: 'cascade' }),
  customerOrganizationId: text('customer_organization_id').notNull().references(() => organization.id, { onDelete: 'restrict' }),
  agreementId: uuid('agreement_id').notNull().references(() => agreements.id, { onDelete: 'restrict' }),
  rating: integer('rating').notNull(),
  qualityRating: integer('quality_rating'),
  communicationRating: integer('communication_rating'),
  professionalismRating: integer('professionalism_rating'),
  timelinessRating: integer('timeliness_rating'),
  valueRating: integer('value_rating'),
  body: varchar('body', { length: 1000 }).notNull().default(''),
  providerResponse: varchar('provider_response', { length: 1000 }),
  published: boolean('published').notNull().default(true),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('provider_reviews_agreement_unique').on(table.agreementId),
  index('provider_reviews_provider_idx').on(table.providerOrganizationId, table.createdAt),
  check('provider_reviews_rating_check', sql`${table.rating} >= 1 and ${table.rating} <= 5`)
]);

export const draftSessions = pgTable('draft_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('draft_sessions_expires_at_idx').on(table.expiresAt)
]);

export const requestDrafts = pgTable('request_drafts', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerSessionId: uuid('owner_session_id').references(() => draftSessions.id, { onDelete: 'cascade' }),
  organizationId: text('organization_id').references(() => organization.id, { onDelete: 'restrict' }),
  createdByUserId: text('created_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'restrict' }),
  categorySlug: varchar('category_slug', { length: 80 }).notNull().references(() => categories.slug),
  customerObjective: varchar('customer_objective', { length: 500 }).notNull(),
  businessContext: varchar('business_context', { length: 800 }).notNull().default(''),
  budgetRange: varchar('budget_range', { length: 80 }).notNull().default(''),
  timeline: varchar('timeline', { length: 80 }).notNull().default(''),
  status: varchar('status', { length: 32 }).notNull().default('draft'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('request_drafts_owner_created_idx').on(table.ownerSessionId, table.createdAt),
  index('request_drafts_organization_created_idx').on(table.organizationId, table.createdAt),
  index('request_drafts_project_idx').on(table.projectId),
  index('request_drafts_category_status_idx').on(table.categorySlug, table.status),
  check('request_drafts_status_check', sql`${table.status} in (${requestStatusSql})`),
  check('request_drafts_owner_check', sql`(
    ${table.ownerSessionId} is not null and ${table.organizationId} is null and ${table.createdByUserId} is null and ${table.projectId} is null
  ) or (
    ${table.ownerSessionId} is null and ${table.organizationId} is not null and ${table.createdByUserId} is not null
  )`)
]);

export const requestDraftCapabilities = pgTable('request_draft_capabilities', {
  id: uuid('id').primaryKey().defaultRandom(),
  requestDraftId: uuid('request_draft_id').notNull().references(() => requestDrafts.id, { onDelete: 'cascade' }),
  capability: varchar('capability', { length: 80 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('request_draft_capabilities_request_capability_unique').on(table.requestDraftId, table.capability),
  index('request_draft_capabilities_capability_idx').on(table.capability)
]);

export const requestDraftEvents = pgTable('request_draft_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  requestDraftId: uuid('request_draft_id').notNull().references(() => requestDrafts.id, { onDelete: 'cascade' }),
  actorSessionId: uuid('actor_session_id').references(() => draftSessions.id, { onDelete: 'restrict' }),
  actorUserId: text('actor_user_id').references(() => user.id, { onDelete: 'restrict' }),
  eventType: varchar('event_type', { length: 40 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('request_draft_events_request_created_idx').on(table.requestDraftId, table.createdAt),
  check('request_draft_events_type_check', sql`${table.eventType} in ('created', 'updated', 'submitted_for_approval', 'published', 'cancelled')`),
  check('request_draft_events_actor_check', sql`(
    ${table.actorSessionId} is not null and ${table.actorUserId} is null
  ) or (
    ${table.actorSessionId} is null and ${table.actorUserId} is not null
  )`)
]);

/** CFM — unified conversations */
export const conversations = pgTable('conversations', {
  id: uuid('id').primaryKey().defaultRandom(),
  type: varchar('type', { length: 40 }).notNull(),
  status: varchar('status', { length: 32 }).notNull().default('open'),
  subject: varchar('subject', { length: 200 }).notNull().default(''),
  organizationId: text('organization_id').references(() => organization.id, { onDelete: 'restrict' }),
  counterpartyOrganizationId: text('counterparty_organization_id').references(() => organization.id, { onDelete: 'restrict' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'restrict' }),
  opportunityId: uuid('opportunity_id').references(() => opportunities.id, { onDelete: 'restrict' }),
  proposalId: uuid('proposal_id').references(() => proposals.id, { onDelete: 'restrict' }),
  agreementId: uuid('agreement_id').references(() => agreements.id, { onDelete: 'restrict' }),
  sourceNegotiationThreadId: uuid('source_negotiation_thread_id').references(() => negotiationThreads.id, { onDelete: 'restrict' }),
  unlockStage: varchar('unlock_stage', { length: 40 }),
  unlockAllowed: boolean('unlock_allowed').notNull().default(false),
  unlockCanPost: boolean('unlock_can_post').notNull().default(false),
  unlockReason: varchar('unlock_reason', { length: 500 }),
  unlockPolicyVersion: varchar('unlock_policy_version', { length: 40 }),
  unlockApprovedByUserId: text('unlock_approved_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
  unlockApprovedAt: timestamp('unlock_approved_at', { withTimezone: true }),
  shortlistClarificationEnabled: boolean('shortlist_clarification_enabled').notNull().default(false),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('conversations_type_status_idx').on(table.type, table.status),
  index('conversations_org_updated_idx').on(table.organizationId, table.updatedAt),
  index('conversations_project_idx').on(table.projectId),
  unique('conversations_negotiation_bridge_unique').on(table.sourceNegotiationThreadId),
  check('conversations_type_check', sql`${table.type} in (${conversationTypeSql})`),
  check('conversations_status_check', sql`${table.status} in (${conversationStatusSql})`)
]);

export const conversationParticipants = pgTable('conversation_participants', {
  id: uuid('id').primaryKey().defaultRandom(),
  conversationId: uuid('conversation_id').notNull().references(() => conversations.id, { onDelete: 'cascade' }),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  organizationId: text('organization_id').references(() => organization.id, { onDelete: 'cascade' }),
  participantRole: varchar('participant_role', { length: 32 }).notNull(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('conversation_participants_conversation_idx').on(table.conversationId),
  index('conversation_participants_user_idx').on(table.userId),
  check('conversation_participants_role_check', sql`${table.participantRole} in (${conversationParticipantRoleSql})`),
  check('conversation_participants_actor_check', sql`${table.userId} is not null or ${table.organizationId} is not null`)
]);

export const conversationMessages = pgTable('conversation_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  conversationId: uuid('conversation_id').notNull().references(() => conversations.id, { onDelete: 'cascade' }),
  authorUserId: text('author_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  visibility: varchar('visibility', { length: 32 }).notNull().default('customer_visible'),
  body: varchar('body', { length: 4000 }).notNull(),
  isSystemEvent: boolean('is_system_event').notNull().default(false),
  replyToMessageId: uuid('reply_to_message_id'),
  forwardedFromMessageId: uuid('forwarded_from_message_id'),
  editedAt: timestamp('edited_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  pinnedAt: timestamp('pinned_at', { withTimezone: true }),
  pinnedByUserId: text('pinned_by_user_id').references(() => user.id, { onDelete: 'set null' }),
  durationMs: integer('duration_ms'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('conversation_messages_conversation_created_idx').on(table.conversationId, table.createdAt),
  index('conversation_messages_pinned_idx').on(table.conversationId, table.pinnedAt),
  check('conversation_messages_visibility_check', sql`${table.visibility} in (${messageVisibilitySql})`)
]);

export const messageReactions = pgTable('message_reactions', {
  id: uuid('id').primaryKey().defaultRandom(),
  messageId: uuid('message_id').notNull().references(() => conversationMessages.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  emoji: varchar('emoji', { length: 16 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('message_reactions_unique').on(table.messageId, table.userId, table.emoji),
  index('message_reactions_message_idx').on(table.messageId)
]);

export const messageStars = pgTable('message_stars', {
  id: uuid('id').primaryKey().defaultRandom(),
  messageId: uuid('message_id').notNull().references(() => conversationMessages.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('message_stars_unique').on(table.messageId, table.userId),
  index('message_stars_user_idx').on(table.userId)
]);

export const conversationUserStates = pgTable('conversation_user_states', {
  id: uuid('id').primaryKey().defaultRandom(),
  conversationId: uuid('conversation_id').notNull().references(() => conversations.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  pinnedAt: timestamp('pinned_at', { withTimezone: true }),
  mutedUntil: timestamp('muted_until', { withTimezone: true }),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  markedUnread: boolean('marked_unread').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('conversation_user_states_unique').on(table.conversationId, table.userId),
  index('conversation_user_states_user_idx').on(table.userId)
]);

export const userPresence = pgTable('user_presence', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  typingConversationId: uuid('typing_conversation_id').references(() => conversations.id, { onDelete: 'set null' }),
  typingUntil: timestamp('typing_until', { withTimezone: true })
}, (table) => [
  index('user_presence_typing_idx').on(table.typingConversationId, table.typingUntil)
]);

export const messageAttachments = pgTable('message_attachments', {
  id: uuid('id').primaryKey().defaultRandom(),
  messageId: uuid('message_id').notNull().references(() => conversationMessages.id, { onDelete: 'cascade' }),
  storageKey: varchar('storage_key', { length: 500 }).notNull(),
  fileName: varchar('file_name', { length: 200 }).notNull(),
  mimeType: varchar('mime_type', { length: 120 }).notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('message_attachments_message_idx').on(table.messageId),
  check('message_attachments_size_check', sql`${table.sizeBytes} > 0 and ${table.sizeBytes} <= 10485760`)
]);

export const messageReads = pgTable('message_reads', {
  id: uuid('id').primaryKey().defaultRandom(),
  messageId: uuid('message_id').notNull().references(() => conversationMessages.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  readAt: timestamp('read_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('message_reads_message_user_unique').on(table.messageId, table.userId),
  index('message_reads_user_idx').on(table.userId)
]);

export const ticketCategories = pgTable('ticket_categories', {
  slug: varchar('slug', { length: 80 }).primaryKey(),
  label: varchar('label', { length: 120 }).notNull(),
  parentSlug: varchar('parent_slug', { length: 80 }),
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(100),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const supportTickets = pgTable('support_tickets', {
  id: uuid('id').primaryKey().defaultRandom(),
  conversationId: uuid('conversation_id').notNull().references(() => conversations.id, { onDelete: 'restrict' }),
  title: varchar('title', { length: 200 }).notNull(),
  categorySlug: varchar('category_slug', { length: 80 }).notNull().references(() => ticketCategories.slug),
  subcategorySlug: varchar('subcategory_slug', { length: 80 }).references(() => ticketCategories.slug),
  description: varchar('description', { length: 4000 }).notNull(),
  status: varchar('status', { length: 40 }).notNull().default('NEW'),
  priority: varchar('priority', { length: 16 }).notNull().default('NORMAL'),
  team: varchar('team', { length: 40 }),
  requesterUserId: text('requester_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  requesterOrganizationId: text('requester_organization_id').notNull().references(() => organization.id, { onDelete: 'restrict' }),
  assigneeUserId: text('assignee_user_id').references(() => user.id, { onDelete: 'restrict' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'restrict' }),
  opportunityId: uuid('opportunity_id').references(() => opportunities.id, { onDelete: 'restrict' }),
  proposalId: uuid('proposal_id').references(() => proposals.id, { onDelete: 'restrict' }),
  agreementId: uuid('agreement_id').references(() => agreements.id, { onDelete: 'restrict' }),
  commerceTransactionId: uuid('commerce_transaction_id'),
  preferredContactMethod: varchar('preferred_contact_method', { length: 40 }).notNull().default('in_app'),
  firstResponseAt: timestamp('first_response_at', { withTimezone: true }),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('support_tickets_conversation_unique').on(table.conversationId),
  index('support_tickets_status_priority_idx').on(table.status, table.priority),
  index('support_tickets_requester_org_idx').on(table.requesterOrganizationId, table.updatedAt),
  index('support_tickets_assignee_idx').on(table.assigneeUserId, table.status),
  check('support_tickets_status_check', sql`${table.status} in (${supportTicketStatusSql})`),
  check('support_tickets_priority_check', sql`${table.priority} in (${supportTicketPrioritySql})`),
  check('support_tickets_team_check', sql`${table.team} is null or ${table.team} in (${supportTeamSql})`)
]);

export const supportTicketEvents = pgTable('support_ticket_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  ticketId: uuid('ticket_id').notNull().references(() => supportTickets.id, { onDelete: 'cascade' }),
  actorUserId: text('actor_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  previousStatus: varchar('previous_status', { length: 40 }),
  newStatus: varchar('new_status', { length: 40 }).notNull(),
  reason: varchar('reason', { length: 1000 }),
  visibility: varchar('visibility', { length: 32 }).notNull().default('customer_visible'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('support_ticket_events_ticket_created_idx').on(table.ticketId, table.createdAt),
  check('support_ticket_events_visibility_check', sql`${table.visibility} in (${messageVisibilitySql})`)
]);

export const commissionPolicyVersions = pgTable('commission_policy_versions', {
  id: uuid('id').primaryKey().defaultRandom(),
  policyId: uuid('policy_id').notNull().references(() => commissionPolicies.id, { onDelete: 'restrict' }),
  versionNumber: integer('version_number').notNull(),
  kind: varchar('kind', { length: 32 }).notNull(),
  percentageRate: varchar('percentage_rate', { length: 32 }),
  fixedAmount: varchar('fixed_amount', { length: 32 }),
  minimumFee: varchar('minimum_fee', { length: 32 }),
  maximumFee: varchar('maximum_fee', { length: 32 }),
  currency: varchar('currency', { length: 3 }).notNull(),
  tiersJson: text('tiers_json').notNull().default('[]'),
  notes: varchar('notes', { length: 1000 }).notNull().default(''),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('commission_policy_versions_policy_version_unique').on(table.policyId, table.versionNumber),
  check('commission_policy_versions_kind_check', sql`${table.kind} in (${commissionPolicyKindSql})`)
]);

export const commissionOverrides = pgTable('commission_overrides', {
  id: uuid('id').primaryKey().defaultRandom(),
  policyId: uuid('policy_id').notNull().references(() => commissionPolicies.id, { onDelete: 'restrict' }),
  agreementId: uuid('agreement_id').references(() => agreements.id, { onDelete: 'restrict' }),
  kind: varchar('kind', { length: 32 }).notNull(),
  percentageRate: varchar('percentage_rate', { length: 32 }),
  fixedAmount: varchar('fixed_amount', { length: 32 }),
  reason: varchar('reason', { length: 1000 }).notNull(),
  status: varchar('status', { length: 32 }).notNull().default('pending'),
  requestedByUserId: text('requested_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  approvedByUserId: text('approved_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull().defaultNow(),
  effectiveTo: timestamp('effective_to', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('commission_overrides_policy_idx').on(table.policyId),
  check('commission_overrides_kind_check', sql`${table.kind} in (${commissionPolicyKindSql})`),
  check('commission_overrides_status_check', sql`${table.status} in ('pending', 'approved', 'rejected')`)
]);

export const commissionCalculations = pgTable('commission_calculations', {
  id: uuid('id').primaryKey().defaultRandom(),
  agreementId: uuid('agreement_id').references(() => agreements.id, { onDelete: 'restrict' }),
  commerceTransactionId: uuid('commerce_transaction_id'),
  policyId: uuid('policy_id').references(() => commissionPolicies.id, { onDelete: 'restrict' }),
  policyVersionId: uuid('policy_version_id').references(() => commissionPolicyVersions.id, { onDelete: 'restrict' }),
  overrideId: uuid('override_id').references(() => commissionOverrides.id, { onDelete: 'restrict' }),
  party: varchar('party', { length: 32 }).notNull(),
  projectValue: varchar('project_value', { length: 32 }).notNull(),
  commissionAmount: varchar('commission_amount', { length: 32 }).notNull(),
  providerNetAmount: varchar('provider_net_amount', { length: 32 }),
  currency: varchar('currency', { length: 3 }).notNull(),
  breakdownJson: text('breakdown_json').notNull(),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('commission_calculations_agreement_idx').on(table.agreementId),
  check('commission_calculations_party_check', sql`${table.party} in (${commissionPolicyPartySql})`)
]);

export const commerceTransactions = pgTable('commerce_transactions', {
  id: uuid('id').primaryKey().defaultRandom(),
  agreementId: uuid('agreement_id').notNull().references(() => agreements.id, { onDelete: 'restrict' }),
  proposalId: uuid('proposal_id').notNull().references(() => proposals.id, { onDelete: 'restrict' }),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'restrict' }),
  opportunityId: uuid('opportunity_id').references(() => opportunities.id, { onDelete: 'restrict' }),
  buyerOrganizationId: text('buyer_organization_id').notNull().references(() => organization.id, { onDelete: 'restrict' }),
  providerOrganizationId: text('provider_organization_id').notNull().references(() => organization.id, { onDelete: 'restrict' }),
  conversationId: uuid('conversation_id').references(() => conversations.id, { onDelete: 'restrict' }),
  status: varchar('status', { length: 40 }).notNull().default('DRAFT'),
  currency: varchar('currency', { length: 3 }).notNull().default('EGP'),
  agreedAmount: varchar('agreed_amount', { length: 32 }).notNull(),
  commissionCalculationId: uuid('commission_calculation_id').references(() => commissionCalculations.id, { onDelete: 'restrict' }),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('commerce_transactions_agreement_unique').on(table.agreementId),
  index('commerce_transactions_buyer_status_idx').on(table.buyerOrganizationId, table.status),
  index('commerce_transactions_provider_status_idx').on(table.providerOrganizationId, table.status),
  check('commerce_transactions_status_check', sql`${table.status} in (${commerceTransactionStatusSql})`),
  check('commerce_transactions_currency_check', sql`${table.currency} ~ '^[A-Z]{3}$'`),
  check('commerce_transactions_amount_check', sql`${table.agreedAmount} ~ '^[0-9]+(\\.[0-9]{2})?$'`)
]);

export const transactionMilestones = pgTable('transaction_milestones', {
  id: uuid('id').primaryKey().defaultRandom(),
  commerceTransactionId: uuid('commerce_transaction_id').notNull().references(() => commerceTransactions.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 160 }).notNull(),
  description: varchar('description', { length: 2000 }).notNull().default(''),
  amount: varchar('amount', { length: 32 }).notNull(),
  dueDate: timestamp('due_date', { withTimezone: true }),
  completionCriteria: varchar('completion_criteria', { length: 1000 }).notNull().default(''),
  status: varchar('status', { length: 32 }).notNull().default('pending'),
  sortOrder: integer('sort_order').notNull().default(100),
  submittedByUserId: text('submitted_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
  approvedByUserId: text('approved_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
  paymentIntentId: uuid('payment_intent_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('transaction_milestones_tx_idx').on(table.commerceTransactionId, table.sortOrder),
  check('transaction_milestones_status_check', sql`${table.status} in (${milestoneStatusSql})`),
  check('transaction_milestones_amount_check', sql`${table.amount} ~ '^[0-9]+(\\.[0-9]{2})?$'`)
]);

export const transactionEvents = pgTable('transaction_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  commerceTransactionId: uuid('commerce_transaction_id').notNull().references(() => commerceTransactions.id, { onDelete: 'cascade' }),
  actorUserId: text('actor_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  previousStatus: varchar('previous_status', { length: 40 }),
  newStatus: varchar('new_status', { length: 40 }).notNull(),
  reason: varchar('reason', { length: 1000 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('transaction_events_tx_created_idx').on(table.commerceTransactionId, table.createdAt)
]);

export const platformPricingRules = pgTable('platform_pricing_rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 80 }).notNull(),
  purpose: varchar('purpose', { length: 64 }).notNull(),
  method: varchar('method', { length: 40 }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull(),
  fixedAmount: varchar('fixed_amount', { length: 32 }),
  percentageRate: varchar('percentage_rate', { length: 32 }),
  minimumFee: varchar('minimum_fee', { length: 32 }),
  maximumFee: varchar('maximum_fee', { length: 32 }),
  description: varchar('description', { length: 500 }).notNull().default(''),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull().defaultNow(),
  effectiveTo: timestamp('effective_to', { withTimezone: true }),
  createdByUserId: text('created_by_user_id').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('platform_pricing_rules_code_version_unique').on(table.code, table.version),
  index('platform_pricing_rules_purpose_active_idx').on(table.purpose, table.active),
  check('platform_pricing_rules_purpose_check', sql`${table.purpose} in (${platformPaymentPurposeSql})`),
  check('platform_pricing_rules_method_check', sql`${table.method} in (${platformPricingMethodSql})`)
]);

export const platformInvoices = pgTable('platform_invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceNumber: varchar('invoice_number', { length: 40 }).notNull(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'restrict' }),
  payerUserId: text('payer_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  purpose: varchar('purpose', { length: 64 }).notNull(),
  status: varchar('status', { length: 32 }).notNull().default('draft'),
  currency: varchar('currency', { length: 3 }).notNull(),
  subtotal: varchar('subtotal', { length: 32 }).notNull(),
  taxTotal: varchar('tax_total', { length: 32 }).notNull().default('0.00'),
  total: varchar('total', { length: 32 }).notNull(),
  referenceAmount: varchar('reference_amount', { length: 32 }),
  pricingRuleId: uuid('pricing_rule_id').references(() => platformPricingRules.id, { onDelete: 'set null' }),
  pricingSnapshotJson: text('pricing_snapshot_json').notNull(),
  description: varchar('description', { length: 1000 }).notNull().default(''),
  dueAt: timestamp('due_at', { withTimezone: true }),
  issuedAt: timestamp('issued_at', { withTimezone: true }),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('platform_invoices_number_unique').on(table.invoiceNumber),
  index('platform_invoices_org_status_idx').on(table.organizationId, table.status),
  index('platform_invoices_project_idx').on(table.projectId),
  check('platform_invoices_purpose_check', sql`${table.purpose} in (${platformPaymentPurposeSql})`),
  check('platform_invoices_status_check', sql`${table.status} in ('draft', 'issued', 'paid', 'void', 'refunded', 'partially_refunded')`)
]);

export const platformInvoiceLines = pgTable('platform_invoice_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').notNull().references(() => platformInvoices.id, { onDelete: 'cascade' }),
  description: varchar('description', { length: 500 }).notNull(),
  quantity: integer('quantity').notNull().default(1),
  unitAmount: varchar('unit_amount', { length: 32 }).notNull(),
  lineTotal: varchar('line_total', { length: 32 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('platform_invoice_lines_invoice_idx').on(table.invoiceId)
]);

export const paymentIntents = pgTable('payment_intents', {
  id: uuid('id').primaryKey().defaultRandom(),
  commerceTransactionId: uuid('commerce_transaction_id').references(() => commerceTransactions.id, { onDelete: 'restrict' }),
  milestoneId: uuid('milestone_id').references(() => transactionMilestones.id, { onDelete: 'restrict' }),
  platformInvoiceId: uuid('platform_invoice_id').references(() => platformInvoices.id, { onDelete: 'restrict' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  payerOrganizationId: text('payer_organization_id').notNull().references(() => organization.id, { onDelete: 'restrict' }),
  purpose: varchar('purpose', { length: 64 }),
  publicReference: varchar('public_reference', { length: 40 }),
  providerId: varchar('provider_id', { length: 32 }).notNull().default('sandbox'),
  providerReference: varchar('provider_reference', { length: 120 }),
  checkoutSessionId: varchar('checkout_session_id', { length: 160 }),
  amount: varchar('amount', { length: 32 }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull(),
  method: varchar('method', { length: 40 }).notNull(),
  status: varchar('status', { length: 40 }).notNull().default('CREATED'),
  pricingSnapshotJson: text('pricing_snapshot_json'),
  failureReason: varchar('failure_reason', { length: 500 }),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('payment_intents_tx_status_idx').on(table.commerceTransactionId, table.status),
  index('payment_intents_invoice_idx').on(table.platformInvoiceId),
  index('payment_intents_project_idx').on(table.projectId),
  index('payment_intents_checkout_session_idx').on(table.checkoutSessionId),
  unique('payment_intents_public_reference_unique').on(table.publicReference),
  check('payment_intents_status_check', sql`${table.status} in (${paymentStatusSql})`),
  check('payment_intents_provider_check', sql`${table.providerId} in (${paymentProviderIdSql})`),
  check('payment_intents_amount_check', sql`${table.amount} ~ '^[0-9]+(\\.[0-9]{2})?$'`)
]);

export const paymentWebhookEvents = pgTable('payment_webhook_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  providerId: varchar('provider_id', { length: 32 }).notNull(),
  idempotencyKey: varchar('idempotency_key', { length: 160 }).notNull(),
  paymentIntentId: uuid('payment_intent_id').references(() => paymentIntents.id, { onDelete: 'restrict' }),
  eventType: varchar('event_type', { length: 80 }).notNull(),
  payloadJson: text('payload_json').notNull(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('payment_webhook_events_provider_idempotency_unique').on(table.providerId, table.idempotencyKey),
  index('payment_webhook_events_payment_idx').on(table.paymentIntentId)
]);

export const refunds = pgTable('refunds', {
  id: uuid('id').primaryKey().defaultRandom(),
  paymentIntentId: uuid('payment_intent_id').notNull().references(() => paymentIntents.id, { onDelete: 'restrict' }),
  amount: varchar('amount', { length: 32 }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull(),
  status: varchar('status', { length: 32 }).notNull().default('requested'),
  reason: varchar('reason', { length: 1000 }).notNull(),
  providerReference: varchar('provider_reference', { length: 120 }),
  requestedByUserId: text('requested_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  approvedByUserId: text('approved_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('refunds_payment_idx').on(table.paymentIntentId),
  check('refunds_status_check', sql`${table.status} in (${refundStatusSql})`)
]);

export const payouts = pgTable('payouts', {
  id: uuid('id').primaryKey().defaultRandom(),
  providerOrganizationId: text('provider_organization_id').notNull().references(() => organization.id, { onDelete: 'restrict' }),
  commerceTransactionId: uuid('commerce_transaction_id').references(() => commerceTransactions.id, { onDelete: 'restrict' }),
  grossAmount: varchar('gross_amount', { length: 32 }).notNull(),
  commissionAmount: varchar('commission_amount', { length: 32 }).notNull(),
  netAmount: varchar('net_amount', { length: 32 }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull(),
  status: varchar('status', { length: 32 }).notNull().default('PENDING'),
  evidenceReference: varchar('evidence_reference', { length: 200 }),
  failureReason: varchar('failure_reason', { length: 500 }),
  approvedByUserId: text('approved_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('payouts_provider_status_idx').on(table.providerOrganizationId, table.status),
  check('payouts_status_check', sql`${table.status} in (${payoutStatusSql})`)
]);

export const payoutEvents = pgTable('payout_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  payoutId: uuid('payout_id').notNull().references(() => payouts.id, { onDelete: 'cascade' }),
  actorUserId: text('actor_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  previousStatus: varchar('previous_status', { length: 32 }),
  newStatus: varchar('new_status', { length: 32 }).notNull(),
  reason: varchar('reason', { length: 1000 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('payout_events_payout_created_idx').on(table.payoutId, table.createdAt)
]);

export const disputes = pgTable('disputes', {
  id: uuid('id').primaryKey().defaultRandom(),
  supportTicketId: uuid('support_ticket_id').references(() => supportTickets.id, { onDelete: 'restrict' }),
  conversationId: uuid('conversation_id').references(() => conversations.id, { onDelete: 'restrict' }),
  commerceTransactionId: uuid('commerce_transaction_id').references(() => commerceTransactions.id, { onDelete: 'restrict' }),
  category: varchar('category', { length: 40 }).notNull(),
  status: varchar('status', { length: 40 }).notNull().default('OPEN'),
  description: varchar('description', { length: 4000 }).notNull(),
  requestedResolution: varchar('requested_resolution', { length: 2000 }).notNull().default(''),
  resolution: varchar('resolution', { length: 2000 }),
  financialImpactAmount: varchar('financial_impact_amount', { length: 32 }),
  assignedReviewerUserId: text('assigned_reviewer_user_id').references(() => user.id, { onDelete: 'restrict' }),
  openedByUserId: text('opened_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  buyerOrganizationId: text('buyer_organization_id').references(() => organization.id, { onDelete: 'restrict' }),
  providerOrganizationId: text('provider_organization_id').references(() => organization.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('disputes_status_idx').on(table.status),
  check('disputes_category_check', sql`${table.category} in (${disputeCategorySql})`),
  check('disputes_status_check', sql`${table.status} in (${disputeStatusSql})`)
]);

export const chatUnlockPolicies = pgTable('chat_unlock_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  version: varchar('version', { length: 40 }).notNull(),
  name: varchar('name', { length: 120 }).notNull(),
  requireProviderSelected: boolean('require_provider_selected').notNull().default(true),
  requireProposalAccepted: boolean('require_proposal_accepted').notNull().default(false),
  requireAgreementRecorded: boolean('require_agreement_recorded').notNull().default(true),
  requireInitialPayment: boolean('require_initial_payment').notNull().default(false),
  requireOpsApproval: boolean('require_ops_approval').notNull().default(true),
  allowShortlistClarification: boolean('allow_shortlist_clarification').notNull().default(true),
  completedReadOnly: boolean('completed_read_only').notNull().default(true),
  active: boolean('active').notNull().default(true),
  createdByUserId: text('created_by_user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const slaTargets = pgTable('sla_targets', {
  id: uuid('id').primaryKey().defaultRandom(),
  priority: varchar('priority', { length: 16 }).notNull().unique(),
  firstResponseHours: integer('first_response_hours').notNull(),
  resolutionHours: integer('resolution_hours').notNull(),
  active: boolean('active').notNull().default(true),
  updatedByUserId: text('updated_by_user_id').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const commercialAuditEvents = pgTable('commercial_audit_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventKind: varchar('event_kind', { length: 60 }).notNull(),
  conversationId: uuid('conversation_id').references(() => conversations.id, { onDelete: 'set null' }),
  agreementId: uuid('agreement_id').references(() => agreements.id, { onDelete: 'set null' }),
  commerceTransactionId: uuid('commerce_transaction_id').references(() => commerceTransactions.id, { onDelete: 'set null' }),
  proposalId: uuid('proposal_id').references(() => proposals.id, { onDelete: 'set null' }),
  actorUserId: text('actor_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  summary: varchar('summary', { length: 500 }).notNull(),
  payloadJson: text('payload_json').notNull().default('{}'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('commercial_audit_events_created_idx').on(table.createdAt)
]);

export const messageReports = pgTable('message_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  messageId: uuid('message_id').notNull().references(() => conversationMessages.id, { onDelete: 'cascade' }),
  reporterUserId: text('reporter_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  reason: varchar('reason', { length: 1000 }).notNull(),
  status: varchar('status', { length: 32 }).notNull().default('open'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const feeTermAcceptances = pgTable('fee_term_acceptances', {
  id: uuid('id').primaryKey().defaultRandom(),
  agreementId: uuid('agreement_id').notNull().references(() => agreements.id, { onDelete: 'restrict' }),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'restrict' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  feeSummary: varchar('fee_summary', { length: 2000 }).notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }).notNull().defaultNow()
});

export const notificationPreferences = pgTable('notification_preferences', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  inAppEnabled: boolean('in_app_enabled').notNull().default(true),
  emailEnabled: boolean('email_enabled').notNull().default(false),
  matrixJson: text('matrix_json'),
  quietHoursEnabled: boolean('quiet_hours_enabled').notNull().default(false),
  quietHoursStart: varchar('quiet_hours_start', { length: 5 }).notNull().default('22:00'),
  quietHoursEnd: varchar('quiet_hours_end', { length: 5 }).notNull().default('08:00'),
  soundEnabled: boolean('sound_enabled').notNull().default(true),
  browserPushEnabled: boolean('browser_push_enabled').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const reconciliationRecords = pgTable('reconciliation_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  source: varchar('source', { length: 40 }).notNull(),
  externalReference: varchar('external_reference', { length: 160 }).notNull(),
  internalPaymentIntentId: uuid('internal_payment_intent_id').references(() => paymentIntents.id, { onDelete: 'set null' }),
  amount: varchar('amount', { length: 32 }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull(),
  status: varchar('status', { length: 32 }).notNull().default('unmatched'),
  notes: varchar('notes', { length: 1000 }).notNull().default(''),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const paymentMethods = pgTable('payment_methods', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  label: varchar('label', { length: 120 }).notNull(),
  methodType: varchar('method_type', { length: 40 }).notNull(),
  detailsMasked: varchar('details_masked', { length: 200 }).notNull().default(''),
  isDefault: boolean('is_default').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('payment_methods_org_idx').on(table.organizationId, table.active)
]);

export const buyerProfiles = pgTable('buyer_profiles', {
  organizationId: text('organization_id').primaryKey().references(() => organization.id, { onDelete: 'cascade' }),
  displayName: varchar('display_name', { length: 160 }).notNull().default(''),
  industry: varchar('industry', { length: 120 }).notNull().default(''),
  location: varchar('location', { length: 160 }).notNull().default(''),
  businessDescription: varchar('business_description', { length: 2000 }).notNull().default(''),
  imageUrl: varchar('image_url', { length: 500 }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const authSchema = {
  user,
  session,
  account,
  verification,
  organization,
  member,
  invitation
};

export * from './provider-ecosystem-schema';
