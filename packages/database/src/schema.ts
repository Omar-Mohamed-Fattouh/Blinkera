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
import {
  commissionPolicyKinds,
  ledgerEntryKinds
} from '@blinkera/domain/commerce';
import { providerProfileStatuses } from '@blinkera/domain/providers';
import { requestStatuses } from '@blinkera/domain/requirements';

const requestStatusSql = sql.raw(requestStatuses.map((status) => `'${status}'`).join(', '));
const projectStatusSql = sql.raw(projectStatuses.map((status) => `'${status}'`).join(', '));
const providerProfileStatusSql = sql.raw(providerProfileStatuses.map((status) => `'${status}'`).join(', '));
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
const ledgerEntryKindSql = sql.raw(ledgerEntryKinds.map((kind) => `'${kind}'`).join(', '));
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
  check('member_role_check', sql`${table.role} ~ '^(owner|admin|member)(,(owner|admin|member))*$'`)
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
  check('invitation_role_check', sql`${table.role} is null or ${table.role} ~ '^(owner|admin|member)(,(owner|admin|member))*$'`)
]);

export const emailMessages = pgTable('email_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  recipient: varchar('recipient', { length: 254 }).notNull(),
  purpose: varchar('purpose', { length: 40 }).notNull(),
  link: text('link').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('email_messages_created_at_idx').on(table.createdAt),
  check('email_messages_purpose_check', sql`${table.purpose} in ('verify_email', 'reset_password', 'organization_invitation')`)
]);

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  members: many(member),
  invitations: many(invitation)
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
  objective: varchar('objective', { length: 500 }).notNull(),
  budget: varchar('budget', { length: 80 }).notNull().default(''),
  deadline: varchar('deadline', { length: 80 }).notNull().default(''),
  status: varchar('status', { length: 32 }).notNull().default('draft'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('projects_organization_created_idx').on(table.organizationId, table.createdAt),
  check('projects_status_check', sql`${table.status} in (${projectStatusSql})`)
]);

export const projectEvents = pgTable('project_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  actorUserId: text('actor_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  eventType: varchar('event_type', { length: 40 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('project_events_project_created_idx').on(table.projectId, table.createdAt),
  check('project_events_type_check', sql`${table.eventType} in ('created', 'status_changed', 'draft_attached', 'submitted', 'analysis_created', 'analysis_decision')`)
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
  content: varchar('content', { length: 500 }).notNull(),
  decision: varchar('decision', { length: 32 }).notNull().default('pending'),
  decidedByUserId: text('decided_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('project_analysis_items_analysis_idx').on(table.analysisId),
  check('project_analysis_items_kind_check', sql`${table.kind} in (${analysisItemKindSql})`),
  check('project_analysis_items_decision_check', sql`${table.decision} in (${analysisItemDecisionSql})`)
]);

export const opportunities = pgTable('opportunities', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'restrict' }),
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
  unique('opportunities_project_unique').on(table.projectId),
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
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  unique('proposals_opportunity_provider_unique').on(table.opportunityId, table.providerOrganizationId),
  index('proposals_provider_created_idx').on(table.providerOrganizationId, table.createdAt),
  index('proposals_opportunity_status_idx').on(table.opportunityId, table.status),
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
  actorUserId: text('actor_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  eventType: varchar('event_type', { length: 40 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('proposal_events_proposal_created_idx').on(table.proposalId, table.createdAt),
  check('proposal_events_type_check', sql`${table.eventType} in ('created', 'revised', 'submitted', 'withdrawn', 'status_changed', 'evaluated', 'shortlisted')`)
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
  check('proposal_evaluations_score_check', sql`${table.totalScore} >= 0 and ${table.totalScore} <= 100`),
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
  check('commission_policies_kind_check', sql`${table.kind} in (${commissionPolicyKindSql})`),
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

export const providerProfiles = pgTable('provider_profiles', {
  organizationId: text('organization_id').primaryKey().references(() => organization.id, { onDelete: 'restrict' }),
  summary: varchar('summary', { length: 800 }).notNull().default(''),
  serviceArea: varchar('service_area', { length: 160 }).notNull().default(''),
  status: varchar('status', { length: 32 }).notNull().default('draft'),
  updatedByUserId: text('updated_by_user_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('provider_profiles_status_idx').on(table.status),
  check('provider_profiles_status_check', sql`${table.status} in (${providerProfileStatusSql})`)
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

export const authSchema = {
  user,
  session,
  account,
  verification,
  organization,
  member,
  invitation
};
