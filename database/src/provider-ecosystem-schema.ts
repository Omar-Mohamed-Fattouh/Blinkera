import { sql } from 'drizzle-orm';
import { boolean, customType, date, integer, jsonb, numeric, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer }>({
  dataType() {
    return 'bytea';
  }
});

// Foreign keys, indexes, and checks are defined in migration 0042.
export const providerEcosystemState = pgTable('provider_ecosystem_state', {
  organizationId: text("organization_id").primaryKey(),
  onboardingStep: text("onboarding_step").notNull().default("identity"),
  onboardingCompletedAt: timestamp("onboarding_completed_at", { withTimezone: true }),
  completedSteps: jsonb("completed_steps").notNull().default(sql`'[]'::jsonb`),
  accountStatus: text("account_status").notNull().default("active"),
  accountReason: text("account_reason").notNull().default(""),
  verificationStatus: text("verification_status").notNull().default("not_submitted"),
  verificationSubmittedAt: timestamp("verification_submitted_at", { withTimezone: true }),
  verificationReviewedBy: text("verification_reviewed_by"),
  verificationReviewedAt: timestamp("verification_reviewed_at", { withTimezone: true }),
  verificationReason: text("verification_reason").notNull().default(""),
  revision: integer("revision").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerBusinessIdentity = pgTable('provider_business_identity', {
  organizationId: text("organization_id").primaryKey(),
  entityKind: text("entity_kind"),
  displayName: text("display_name"),
  providerTypeSlug: text("provider_type_slug"),
  secondaryTypes: jsonb("secondary_types"),
  customBusinessType: text("custom_business_type"),
  legalName: text("legal_name"),
  valueProposition: text("value_proposition"),
  legalEntityType: text("legal_entity_type"),
  yearEstablished: numeric("year_established", { precision: 18, scale: 3 }),
  yearsExperience: numeric("years_experience", { precision: 18, scale: 3 }),
  registrationStatus: text("registration_status"),
  registrationNumberEncrypted: text("registration_number_encrypted"),
  taxInformationEncrypted: text("tax_information_encrypted"),
  websiteUrl: text("website_url"),
  businessEmail: text("business_email"),
  businessPhone: text("business_phone"),
  socialLinks: jsonb("social_links"),
  hqCountry: text("hq_country"),
  hqCity: text("hq_city"),
  serviceArea: text("service_area"),
  operatingCountries: jsonb("operating_countries"),
  languages: jsonb("languages"),
  employeeBand: text("employee_band"),
  contactRole: text("contact_role"),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerProfessionalOverview = pgTable('provider_professional_overview', {
  organizationId: text("organization_id").primaryKey(),
  summary: text("summary"),
  description: text("description"),
  specializations: jsonb("specializations"),
  problemsSolved: text("problems_solved"),
  industries: jsonb("industries"),
  customers: jsonb("customers"),
  strengths: text("strengths"),
  differentiators: text("differentiators"),
  typicalProjectSize: text("typical_project_size"),
  idealCustomer: text("ideal_customer"),
  engagementModel: text("engagement_model"),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerSpecializations = pgTable('provider_specializations', {
  organizationId: text("organization_id").primaryKey(),
  primaryCategories: jsonb("primary_categories"),
  secondaryCategories: jsonb("secondary_categories"),
  subcategories: jsonb("subcategories"),
  industryExpertise: jsonb("industry_expertise"),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerLocations = pgTable('provider_locations', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  title: text("title"),
  kind: text("kind"),
  country: text("country"),
  city: text("city"),
  region: text("region"),
  address: text("address"),
  visibility: text("visibility"),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  verificationStatus: text("verification_status").notNull().default("provider_reported"),
  verifiedBy: text("verified_by"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  verificationNote: text("verification_note").notNull().default(""),
  flagged: boolean("flagged").notNull().default(false),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerOfferings = pgTable('provider_offerings', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  kind: text("kind"),
  title: text("title"),
  category: text("category"),
  description: text("description"),
  specifications: text("specifications"),
  technicalAttributes: jsonb("technical_attributes"),
  variants: jsonb("variants"),
  customization: text("customization"),
  materials: jsonb("materials"),
  qualityStandards: jsonb("quality_standards"),
  models: jsonb("models"),
  pricingModel: text("pricing_model"),
  priceMin: numeric("price_min", { precision: 18, scale: 2 }),
  priceMax: numeric("price_max", { precision: 18, scale: 2 }),
  currency: text("currency"),
  moq: numeric("moq", { precision: 18, scale: 3 }),
  unit: text("unit"),
  minimumEngagement: text("minimum_engagement"),
  serviceDeliverables: jsonb("service_deliverables"),
  leadTimeDays: numeric("lead_time_days", { precision: 18, scale: 3 }),
  deliveryTimeDays: numeric("delivery_time_days", { precision: 18, scale: 3 }),
  availability: text("availability"),
  geographicAvailability: jsonb("geographic_availability"),
  warranty: text("warranty"),
  support: text("support"),
  customOrders: text("custom_orders"),
  relatedOfferings: jsonb("related_offerings"),
  videoLinks: jsonb("video_links"),
  visibility: text("visibility"),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  attributes: jsonb("attributes").notNull().default(sql`'{}'::jsonb`),
  verificationStatus: text("verification_status").notNull().default("provider_reported"),
  verifiedBy: text("verified_by"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  verificationNote: text("verification_note").notNull().default(""),
  flagged: boolean("flagged").notNull().default(false),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerCapabilityDetails = pgTable('provider_capability_details', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  title: text("title"),
  category: text("category"),
  kind: text("kind"),
  description: text("description"),
  relatedCapabilities: jsonb("related_capabilities"),
  visibility: text("visibility"),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  verificationStatus: text("verification_status").notNull().default("provider_reported"),
  verifiedBy: text("verified_by"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  verificationNote: text("verification_note").notNull().default(""),
  flagged: boolean("flagged").notNull().default(false),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerCapacity = pgTable('provider_capacity', {
  organizationId: text("organization_id").primaryKey(),
  capacityAmount: numeric("capacity_amount", { precision: 18, scale: 3 }),
  capacityPeriod: text("capacity_period"),
  capacityUnit: text("capacity_unit"),
  utilization: numeric("utilization", { precision: 18, scale: 3 }),
  moq: numeric("moq", { precision: 18, scale: 3 }),
  maxOrder: numeric("max_order", { precision: 18, scale: 3 }),
  leadTimeDays: numeric("lead_time_days", { precision: 18, scale: 3 }),
  deliveryTerms: jsonb("delivery_terms"),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  attributes: jsonb("attributes").notNull().default(sql`'{}'::jsonb`),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerAvailability = pgTable('provider_availability', {
  organizationId: text("organization_id").primaryKey(),
  status: text("status"),
  urgent: boolean("urgent"),
  nextAvailable: date("next_available", { mode: 'string' }),
  productionSchedule: text("production_schedule"),
  currentCapacity: numeric("current_capacity", { precision: 18, scale: 3 }),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerCommercialPreferences = pgTable('provider_commercial_preferences', {
  organizationId: text("organization_id").primaryKey(),
  preferredProjectSize: text("preferred_project_size"),
  minimumValue: numeric("minimum_value", { precision: 18, scale: 2 }),
  maximumValue: numeric("maximum_value", { precision: 18, scale: 2 }),
  indicativePrices: text("indicative_prices"),
  pricingMethod: text("pricing_method"),
  currencies: jsonb("currencies"),
  paymentTerms: jsonb("payment_terms"),
  advancePayment: numeric("advance_payment", { precision: 18, scale: 3 }),
  creditTerms: text("credit_terms"),
  moq: numeric("moq", { precision: 18, scale: 3 }),
  deliveryTerms: text("delivery_terms"),
  warrantyTerms: text("warranty_terms"),
  contractPreferences: text("contract_preferences"),
  geographicRestrictions: jsonb("geographic_restrictions"),
  industries: jsonb("industries"),
  customerTypes: jsonb("customer_types"),
  leadTimeDays: numeric("lead_time_days", { precision: 18, scale: 3 }),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerExperienceDetails = pgTable('provider_experience_details', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  title: text("title"),
  projectType: text("project_type"),
  category: text("category"),
  clientIndustry: text("client_industry"),
  description: text("description"),
  scope: text("scope"),
  delivered: jsonb("delivered"),
  responsibilities: text("responsibilities"),
  technologies: jsonb("technologies"),
  scale: text("scale"),
  quantity: numeric("quantity", { precision: 18, scale: 3 }),
  budgetRange: text("budget_range"),
  location: text("location"),
  startDate: date("start_date", { mode: 'string' }),
  completionDate: date("completion_date", { mode: 'string' }),
  teamSize: numeric("team_size", { precision: 18, scale: 3 }),
  challenges: text("challenges"),
  outcomes: text("outcomes"),
  measurableResults: text("measurable_results"),
  videoLinks: jsonb("video_links"),
  relatedOfferings: jsonb("related_offerings"),
  clientNameEncrypted: text("client_name_encrypted"),
  clientReferenceEncrypted: text("client_reference_encrypted"),
  confidentiality: text("confidentiality"),
  publicSummary: text("public_summary"),
  visibility: text("visibility"),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  verificationStatus: text("verification_status").notNull().default("provider_reported"),
  verifiedBy: text("verified_by"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  verificationNote: text("verification_note").notNull().default(""),
  flagged: boolean("flagged").notNull().default(false),
  sourceAgreementId: uuid("source_agreement_id"),
  providerConfirmedBy: text("provider_confirmed_by"),
  providerConfirmedAt: timestamp("provider_confirmed_at", { withTimezone: true }),
  clientConfirmedBy: text("client_confirmed_by"),
  clientConfirmedAt: timestamp("client_confirmed_at", { withTimezone: true }),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerPortfolioDetails = pgTable('provider_portfolio_details', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  title: text("title"),
  kind: text("kind"),
  category: text("category"),
  industry: text("industry"),
  description: text("description"),
  caseStudy: text("case_study"),
  outcomes: text("outcomes"),
  capabilities: jsonb("capabilities"),
  relatedOfferings: jsonb("related_offerings"),
  videoLinks: jsonb("video_links"),
  externalUrl: text("external_url"),
  visibility: text("visibility"),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  verificationStatus: text("verification_status").notNull().default("provider_reported"),
  verifiedBy: text("verified_by"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  verificationNote: text("verification_note").notNull().default(""),
  flagged: boolean("flagged").notNull().default(false),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerTestimonials = pgTable('provider_testimonials', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  kind: text("kind"),
  title: text("title"),
  description: text("description"),
  attribution: text("attribution"),
  visibility: text("visibility"),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  verificationStatus: text("verification_status").notNull().default("provider_reported"),
  verifiedBy: text("verified_by"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  verificationNote: text("verification_note").notNull().default(""),
  flagged: boolean("flagged").notNull().default(false),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerDocumentDetails = pgTable('provider_document_details', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  title: text("title"),
  documentKind: text("document_kind"),
  issuingAuthority: text("issuing_authority"),
  documentNumberEncrypted: text("document_number_encrypted"),
  issueDate: date("issue_date", { mode: 'string' }),
  expirationDate: date("expiration_date", { mode: 'string' }),
  notes: text("notes"),
  showCredential: boolean("show_credential"),
  publicFields: jsonb("public_fields").notNull().default(sql`'[]'::jsonb`),
  verificationStatus: text("verification_status").notNull().default("provider_reported"),
  verifiedBy: text("verified_by"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  verificationNote: text("verification_note").notNull().default(""),
  flagged: boolean("flagged").notNull().default(false),
  renewalStatus: text("renewal_status").notNull().default("none"),
  renewsDocumentId: uuid("renews_document_id"),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerCategoryCapabilities = pgTable('provider_category_capabilities', {
  id: uuid("id").primaryKey().defaultRandom(),
  categorySlug: varchar("category_slug", { length: 80 }).notNull(),
  capability: text("capability").notNull(),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerFiles = pgTable('provider_files', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  purpose: text("purpose").notNull(),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  sha256: text("sha256").notNull(),
  visibility: text("visibility").notNull().default("private"),
  sharedOrganizationIds: jsonb("shared_organization_ids").notNull().default(sql`'[]'::jsonb`),
  uploadedBy: text("uploaded_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true })
});

export const providerFileContents = pgTable('provider_file_contents', {
  fileId: uuid("file_id").primaryKey(),
  content: bytea("content").notNull()
});

export const providerFieldProvenance = pgTable('provider_field_provenance', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  field: text("field").notNull(),
  source: text("source").notNull(),
  sourceRef: text("source_ref").notNull().default(""),
  confidence: integer("confidence"),
  actorUserId: text("actor_user_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerEcosystemAudit = pgTable('provider_ecosystem_audit', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  actorUserId: text("actor_user_id"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull().default(""),
  entityId: text("entity_id").notNull().default(""),
  reason: text("reason").notNull().default(""),
  details: jsonb("details").notNull().default(sql`'{}'::jsonb`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerClarificationRequests = pgTable('provider_clarification_requests', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  requestedBy: text("requested_by"),
  question: text("question").notNull(),
  response: text("response").notNull().default(""),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  respondedAt: timestamp("responded_at", { withTimezone: true })
});

export const providerOpportunityRequirements = pgTable('provider_opportunity_requirements', {
  opportunityId: uuid("opportunity_id").primaryKey(),
  buyerIndustry: text("buyer_industry").notNull().default(""),
  requiredProducts: jsonb("required_products").notNull().default(sql`'[]'::jsonb`),
  requiredCapabilities: jsonb("required_capabilities").notNull().default(sql`'[]'::jsonb`),
  specifications: jsonb("specifications").notNull().default(sql`'[]'::jsonb`),
  quantity: numeric("quantity", { precision: 18, scale: 3 }),
  quantityUnit: text("quantity_unit").notNull().default(""),
  scope: text("scope").notNull().default(""),
  location: text("location").notNull().default(""),
  country: text("country").notNull().default(""),
  remote: boolean("remote").notNull().default(false),
  timeline: text("timeline").notNull().default(""),
  maxLeadTimeDays: integer("max_lead_time_days"),
  requiredCertifications: jsonb("required_certifications").notNull().default(sql`'[]'::jsonb`),
  deliveryRequirements: jsonb("delivery_requirements").notNull().default(sql`'[]'::jsonb`),
  mandatoryConstraints: jsonb("mandatory_constraints").notNull().default(sql`'[]'::jsonb`),
  budgetMin: numeric("budget_min", { precision: 18, scale: 2 }),
  budgetMax: numeric("budget_max", { precision: 18, scale: 2 }),
  currency: text("currency").notNull().default(""),
  budgetVisible: boolean("budget_visible").notNull().default(false),
  proposalDeadline: timestamp("proposal_deadline", { withTimezone: true }),
  constraints: jsonb("constraints").notNull().default(sql`'[]'::jsonb`),
  responseInformation: text("response_information").notNull().default(""),
  urgent: boolean("urgent").notNull().default(false),
  publicSummary: text("public_summary").notNull().default(""),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerOpportunityStates = pgTable('provider_opportunity_states', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  opportunityId: uuid("opportunity_id").notNull(),
  saved: boolean("saved").notNull().default(false),
  dismissed: boolean("dismissed").notNull().default(false),
  dismissReason: text("dismiss_reason").notNull().default(""),
  firstViewedAt: timestamp("first_viewed_at", { withTimezone: true }),
  lastViewedAt: timestamp("last_viewed_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerMatchHistory = pgTable('provider_match_history', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  opportunityId: uuid("opportunity_id").notNull(),
  eligibility: text("eligibility").notNull(),
  score: integer("score").notNull(),
  algorithmVersion: text("algorithm_version").notNull(),
  evidence: jsonb("evidence").notNull(),
  fingerprint: text("fingerprint").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerProposalDetails = pgTable('provider_proposal_details', {
  proposalVersionId: uuid("proposal_version_id").primaryKey(),
  proposalId: uuid("proposal_id").notNull(),
  details: jsonb("details").notNull(),
  subtotal: numeric("subtotal", { precision: 18, scale: 2 }).notNull(),
  deliveryCost: numeric("delivery_cost", { precision: 18, scale: 2 }).notNull(),
  taxAmount: numeric("tax_amount", { precision: 18, scale: 2 }).notNull(),
  total: numeric("total", { precision: 18, scale: 2 }).notNull(),
  currency: text("currency").notNull(),
  validUntil: timestamp("valid_until", { withTimezone: true }),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerProposalLineItems = pgTable('provider_proposal_line_items', {
  id: uuid("id").primaryKey().defaultRandom(),
  proposalVersionId: uuid("proposal_version_id").notNull(),
  offeringId: uuid("offering_id"),
  description: text("description").notNull(),
  quantity: numeric("quantity", { precision: 18, scale: 3 }).notNull(),
  unit: text("unit").notNull().default(""),
  unitPrice: numeric("unit_price", { precision: 18, scale: 2 }).notNull(),
  lineTotal: numeric("line_total", { precision: 18, scale: 2 }).notNull(),
  sortOrder: integer("sort_order").notNull().default(0)
});

export const providerOpportunityQuestions = pgTable('provider_opportunity_questions', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  opportunityId: uuid("opportunity_id").notNull(),
  proposalId: uuid("proposal_id"),
  authorUserId: text("author_user_id"),
  authorKind: text("author_kind").notNull(),
  kind: text("kind").notNull().default("clarification"),
  body: text("body").notNull(),
  fileIds: jsonb("file_ids").notNull().default(sql`'[]'::jsonb`),
  parentId: uuid("parent_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  readAt: timestamp("read_at", { withTimezone: true })
});

export const providerAgreementLifecycle = pgTable('provider_agreement_lifecycle', {
  agreementId: uuid("agreement_id").primaryKey(),
  proposalId: uuid("proposal_id").notNull(),
  proposalVersion: integer("proposal_version").notNull(),
  buyerAcceptedBy: text("buyer_accepted_by"),
  buyerAcceptedAt: timestamp("buyer_accepted_at", { withTimezone: true }),
  providerAcceptedBy: text("provider_accepted_by"),
  providerAcceptedAt: timestamp("provider_accepted_at", { withTimezone: true }),
  rejectedBy: text("rejected_by"),
  rejectedAt: timestamp("rejected_at", { withTimezone: true }),
  rejectionReason: text("rejection_reason").notNull().default(""),
  providerCompletedBy: text("provider_completed_by"),
  providerCompletedAt: timestamp("provider_completed_at", { withTimezone: true }),
  buyerCompletedBy: text("buyer_completed_by"),
  buyerCompletedAt: timestamp("buyer_completed_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  expectedCompletion: date("expected_completion", { mode: 'string' }),
  onTime: boolean("on_time"),
  cancellationReason: text("cancellation_reason").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerEngagementSupport = pgTable('provider_engagement_support', {
  id: uuid("id").primaryKey().defaultRandom(),
  agreementId: uuid("agreement_id").notNull(),
  ticketId: uuid("ticket_id"),
  disputeId: uuid("dispute_id"),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerReviewDetails = pgTable('provider_review_details', {
  reviewId: uuid("review_id").primaryKey(),
  proposalId: uuid("proposal_id").notNull(),
  responsivenessRating: integer("responsiveness_rating").notNull(),
  specificationRating: integer("specification_rating").notNull(),
  moderationStatus: text("moderation_status").notNull().default("published"),
  responseAt: timestamp("response_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerReviewReports = pgTable('provider_review_reports', {
  id: uuid("id").primaryKey().defaultRandom(),
  reviewId: uuid("review_id").notNull(),
  reportedBy: text("reported_by"),
  reason: text("reason").notNull(),
  status: text("status").notNull().default("open"),
  resolvedBy: text("resolved_by"),
  resolution: text("resolution").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true })
});

export const providerAiSuggestions = pgTable('provider_ai_suggestions', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  createdBy: text("created_by"),
  task: text("task").notNull(),
  promptVersion: text("prompt_version").notNull(),
  model: text("model").notNull(),
  output: jsonb("output").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  decidedAt: timestamp("decided_at", { withTimezone: true })
});

export const providerActivity = pgTable('provider_activity', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  actorUserId: text("actor_user_id"),
  viewerOrganizationId: text("viewer_organization_id"),
  kind: text("kind").notNull(),
  opportunityId: uuid("opportunity_id"),
  dedupeKey: text("dedupe_key").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerFeePlans = pgTable('provider_fee_plans', {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  model: text("model").notNull(),
  amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
  currency: text("currency").notNull(),
  billingPeriod: text("billing_period").notNull().default(""),
  components: jsonb("components").notNull().default(sql`'[]'::jsonb`),
  categorySlug: varchar("category_slug", { length: 80 }),
  active: boolean("active").notNull().default(false),
  approvedBy: text("approved_by"),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const providerFeeCharges = pgTable('provider_fee_charges', {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").notNull(),
  planId: uuid("plan_id").notNull(),
  opportunityId: uuid("opportunity_id"),
  invoiceId: uuid("invoice_id").notNull(),
  amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
  currency: text("currency").notNull(),
  dedupeKey: text("dedupe_key").notNull(),
  confirmedBy: text("confirmed_by"),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true })
});

export const providerNotificationPreferences = pgTable('provider_notification_preferences', {
  userId: text("user_id").primaryKey(),
  opportunities: boolean("opportunities").notNull().default(true),
  commercial: boolean("commercial").notNull().default(true),
  verification: boolean("verification").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});
