CREATE TABLE IF NOT EXISTS "provider_ecosystem_state" (
  "organization_id" text PRIMARY KEY REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "onboarding_step" text NOT NULL DEFAULT 'identity',
  "onboarding_completed_at" timestamptz,
  "completed_steps" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "account_status" text NOT NULL DEFAULT 'active',
  "account_reason" text NOT NULL DEFAULT '',
  "verification_status" text NOT NULL DEFAULT 'not_submitted',
  "verification_submitted_at" timestamptz,
  "verification_reviewed_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "verification_reviewed_at" timestamptz,
  "verification_reason" text NOT NULL DEFAULT '',
  "revision" integer NOT NULL DEFAULT 1,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_ecosystem_state_ck_1" CHECK (account_status in ('active','restricted','suspended')),
  CONSTRAINT "provider_ecosystem_state_ck_2" CHECK (verification_status in ('not_submitted','submitted','under_review','verified','rejected','expired','requires_renewal'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_business_identity" (
  "organization_id" text PRIMARY KEY REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "entity_kind" text,
  "display_name" text,
  "provider_type_slug" text,
  "secondary_types" jsonb,
  "custom_business_type" text,
  "legal_name" text,
  "value_proposition" text,
  "legal_entity_type" text,
  "year_established" numeric(18,3),
  "years_experience" numeric(18,3),
  "registration_status" text,
  "registration_number_encrypted" text,
  "tax_information_encrypted" text,
  "website_url" text,
  "business_email" text,
  "business_phone" text,
  "social_links" jsonb,
  "hq_country" text,
  "hq_city" text,
  "service_area" text,
  "operating_countries" jsonb,
  "languages" jsonb,
  "employee_band" text,
  "contact_role" text,
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_professional_overview" (
  "organization_id" text PRIMARY KEY REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "summary" text,
  "description" text,
  "specializations" jsonb,
  "problems_solved" text,
  "industries" jsonb,
  "customers" jsonb,
  "strengths" text,
  "differentiators" text,
  "typical_project_size" text,
  "ideal_customer" text,
  "engagement_model" text,
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_specializations" (
  "organization_id" text PRIMARY KEY REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "primary_categories" jsonb,
  "secondary_categories" jsonb,
  "subcategories" jsonb,
  "industry_expertise" jsonb,
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_locations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "title" text,
  "kind" text,
  "country" text,
  "city" text,
  "region" text,
  "address" text,
  "visibility" text,
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "verification_status" text NOT NULL DEFAULT 'provider_reported',
  "verified_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "verified_at" timestamptz,
  "verification_note" text NOT NULL DEFAULT '',
  "flagged" boolean NOT NULL DEFAULT false,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_locations_ck_2" CHECK (visibility in ('public','private'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_locations_idx_1" ON "provider_locations" (organization_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_offerings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "kind" text,
  "title" text,
  "category" text,
  "description" text,
  "specifications" text,
  "technical_attributes" jsonb,
  "variants" jsonb,
  "customization" text,
  "materials" jsonb,
  "quality_standards" jsonb,
  "models" jsonb,
  "pricing_model" text,
  "price_min" numeric(18,2),
  "price_max" numeric(18,2),
  "currency" text,
  "moq" numeric(18,3),
  "unit" text,
  "minimum_engagement" text,
  "service_deliverables" jsonb,
  "lead_time_days" numeric(18,3),
  "delivery_time_days" numeric(18,3),
  "availability" text,
  "geographic_availability" jsonb,
  "warranty" text,
  "support" text,
  "custom_orders" text,
  "related_offerings" jsonb,
  "video_links" jsonb,
  "visibility" text,
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "attributes" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "verification_status" text NOT NULL DEFAULT 'provider_reported',
  "verified_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "verified_at" timestamptz,
  "verification_note" text NOT NULL DEFAULT '',
  "flagged" boolean NOT NULL DEFAULT false,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_offerings_ck_2" CHECK (visibility in ('public','private')),
  CONSTRAINT "provider_offerings_ck_4" CHECK (kind in ('product','service')),
  CONSTRAINT "provider_offerings_ck_5" CHECK (price_min is null or price_max is null or price_min <= price_max)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_offerings_idx_1" ON "provider_offerings" (organization_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_offerings_idx_3" ON "provider_offerings" (category);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_capability_details" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "title" text,
  "category" text,
  "kind" text,
  "description" text,
  "related_capabilities" jsonb,
  "visibility" text,
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "verification_status" text NOT NULL DEFAULT 'provider_reported',
  "verified_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "verified_at" timestamptz,
  "verification_note" text NOT NULL DEFAULT '',
  "flagged" boolean NOT NULL DEFAULT false,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_capability_details_ck_2" CHECK (visibility in ('public','private')),
  CONSTRAINT "provider_capability_details_uq_3" UNIQUE (organization_id, title)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_capability_details_idx_1" ON "provider_capability_details" (organization_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_capacity" (
  "organization_id" text PRIMARY KEY REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "capacity_amount" numeric(18,3),
  "capacity_period" text,
  "capacity_unit" text,
  "utilization" numeric(18,3),
  "moq" numeric(18,3),
  "max_order" numeric(18,3),
  "lead_time_days" numeric(18,3),
  "delivery_terms" jsonb,
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "attributes" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_availability" (
  "organization_id" text PRIMARY KEY REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "status" text,
  "urgent" boolean,
  "next_available" date,
  "production_schedule" text,
  "current_capacity" numeric(18,3),
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_commercial_preferences" (
  "organization_id" text PRIMARY KEY REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "preferred_project_size" text,
  "minimum_value" numeric(18,2),
  "maximum_value" numeric(18,2),
  "indicative_prices" text,
  "pricing_method" text,
  "currencies" jsonb,
  "payment_terms" jsonb,
  "advance_payment" numeric(18,3),
  "credit_terms" text,
  "moq" numeric(18,3),
  "delivery_terms" text,
  "warranty_terms" text,
  "contract_preferences" text,
  "geographic_restrictions" jsonb,
  "industries" jsonb,
  "customer_types" jsonb,
  "lead_time_days" numeric(18,3),
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_experience_details" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "title" text,
  "project_type" text,
  "category" text,
  "client_industry" text,
  "description" text,
  "scope" text,
  "delivered" jsonb,
  "responsibilities" text,
  "technologies" jsonb,
  "scale" text,
  "quantity" numeric(18,3),
  "budget_range" text,
  "location" text,
  "start_date" date,
  "completion_date" date,
  "team_size" numeric(18,3),
  "challenges" text,
  "outcomes" text,
  "measurable_results" text,
  "video_links" jsonb,
  "related_offerings" jsonb,
  "client_name_encrypted" text,
  "client_reference_encrypted" text,
  "confidentiality" text,
  "public_summary" text,
  "visibility" text,
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "verification_status" text NOT NULL DEFAULT 'provider_reported',
  "verified_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "verified_at" timestamptz,
  "verification_note" text NOT NULL DEFAULT '',
  "flagged" boolean NOT NULL DEFAULT false,
  "source_agreement_id" uuid REFERENCES "agreements"("id") ON DELETE SET NULL,
  "provider_confirmed_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "provider_confirmed_at" timestamptz,
  "client_confirmed_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "client_confirmed_at" timestamptz,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_experience_details_ck_2" CHECK (visibility in ('public','private')),
  CONSTRAINT "provider_experience_details_uq_3" UNIQUE (source_agreement_id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_experience_details_idx_1" ON "provider_experience_details" (organization_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_portfolio_details" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "title" text,
  "kind" text,
  "category" text,
  "industry" text,
  "description" text,
  "case_study" text,
  "outcomes" text,
  "capabilities" jsonb,
  "related_offerings" jsonb,
  "video_links" jsonb,
  "external_url" text,
  "visibility" text,
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "verification_status" text NOT NULL DEFAULT 'provider_reported',
  "verified_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "verified_at" timestamptz,
  "verification_note" text NOT NULL DEFAULT '',
  "flagged" boolean NOT NULL DEFAULT false,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_portfolio_details_ck_2" CHECK (visibility in ('public','private'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_portfolio_details_idx_1" ON "provider_portfolio_details" (organization_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_testimonials" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "kind" text,
  "title" text,
  "description" text,
  "attribution" text,
  "visibility" text,
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "verification_status" text NOT NULL DEFAULT 'provider_reported',
  "verified_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "verified_at" timestamptz,
  "verification_note" text NOT NULL DEFAULT '',
  "flagged" boolean NOT NULL DEFAULT false,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_testimonials_ck_2" CHECK (visibility in ('public','private'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_testimonials_idx_1" ON "provider_testimonials" (organization_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_document_details" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "title" text,
  "document_kind" text,
  "issuing_authority" text,
  "document_number_encrypted" text,
  "issue_date" date,
  "expiration_date" date,
  "notes" text,
  "show_credential" boolean,
  "public_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "verification_status" text NOT NULL DEFAULT 'provider_reported',
  "verified_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "verified_at" timestamptz,
  "verification_note" text NOT NULL DEFAULT '',
  "flagged" boolean NOT NULL DEFAULT false,
  "renewal_status" text NOT NULL DEFAULT 'none',
  "renews_document_id" uuid,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_document_details_idx_1" ON "provider_document_details" (organization_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_category_capabilities" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "category_slug" varchar(80) NOT NULL REFERENCES "categories"("slug") ON DELETE CASCADE,
  "capability" text NOT NULL,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_category_capabilities_uq_1" UNIQUE (category_slug, capability)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_category_capabilities_idx_2" ON "provider_category_capabilities" (category_slug);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_files" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "entity_type" text NOT NULL,
  "entity_id" text NOT NULL,
  "purpose" text NOT NULL,
  "file_name" text NOT NULL,
  "mime_type" text NOT NULL,
  "size_bytes" integer NOT NULL,
  "sha256" text NOT NULL,
  "visibility" text NOT NULL DEFAULT 'private',
  "shared_organization_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "uploaded_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "deleted_at" timestamptz,
  CONSTRAINT "provider_files_ck_2" CHECK (visibility in ('public','private','shared')),
  CONSTRAINT "provider_files_ck_3" CHECK (size_bytes > 0 and size_bytes <= 4194304)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_files_idx_1" ON "provider_files" (organization_id, entity_type, entity_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_file_contents" (
  "file_id" uuid PRIMARY KEY REFERENCES "provider_files"("id") ON DELETE CASCADE,
  "content" bytea NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_field_provenance" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "entity_type" text NOT NULL,
  "entity_id" text NOT NULL,
  "field" text NOT NULL,
  "source" text NOT NULL,
  "source_ref" text NOT NULL DEFAULT '',
  "confidence" integer,
  "actor_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_field_provenance_ck_2" CHECK (confidence is null or confidence between 0 and 100)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_field_provenance_idx_1" ON "provider_field_provenance" (organization_id, entity_type, entity_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_ecosystem_audit" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE RESTRICT,
  "actor_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "action" text NOT NULL,
  "entity_type" text NOT NULL DEFAULT '',
  "entity_id" text NOT NULL DEFAULT '',
  "reason" text NOT NULL DEFAULT '',
  "details" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_ecosystem_audit_idx_1" ON "provider_ecosystem_audit" (organization_id, created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_clarification_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "requested_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "question" text NOT NULL,
  "response" text NOT NULL DEFAULT '',
  "status" text NOT NULL DEFAULT 'open',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "responded_at" timestamptz,
  CONSTRAINT "provider_clarification_requests_ck_2" CHECK (status in ('open','answered','closed'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_clarification_requests_idx_1" ON "provider_clarification_requests" (organization_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_opportunity_requirements" (
  "opportunity_id" uuid PRIMARY KEY REFERENCES "opportunities"("id") ON DELETE CASCADE,
  "buyer_industry" text NOT NULL DEFAULT '',
  "required_products" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "required_capabilities" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "specifications" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "quantity" numeric(18,3),
  "quantity_unit" text NOT NULL DEFAULT '',
  "scope" text NOT NULL DEFAULT '',
  "location" text NOT NULL DEFAULT '',
  "country" text NOT NULL DEFAULT '',
  "remote" boolean NOT NULL DEFAULT false,
  "timeline" text NOT NULL DEFAULT '',
  "max_lead_time_days" integer,
  "required_certifications" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "delivery_requirements" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "mandatory_constraints" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "budget_min" numeric(18,2),
  "budget_max" numeric(18,2),
  "currency" text NOT NULL DEFAULT '',
  "budget_visible" boolean NOT NULL DEFAULT false,
  "proposal_deadline" timestamptz,
  "constraints" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "response_information" text NOT NULL DEFAULT '',
  "urgent" boolean NOT NULL DEFAULT false,
  "public_summary" text NOT NULL DEFAULT '',
  "updated_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_opportunity_states" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "opportunity_id" uuid NOT NULL REFERENCES "opportunities"("id") ON DELETE CASCADE,
  "saved" boolean NOT NULL DEFAULT false,
  "dismissed" boolean NOT NULL DEFAULT false,
  "dismiss_reason" text NOT NULL DEFAULT '',
  "first_viewed_at" timestamptz,
  "last_viewed_at" timestamptz,
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_opportunity_states_uq_1" UNIQUE (organization_id, opportunity_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_match_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "opportunity_id" uuid NOT NULL REFERENCES "opportunities"("id") ON DELETE CASCADE,
  "eligibility" text NOT NULL,
  "score" integer NOT NULL,
  "algorithm_version" text NOT NULL,
  "evidence" jsonb NOT NULL,
  "fingerprint" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_match_history_ck_3" CHECK (eligibility in ('eligible','potential','ineligible')),
  CONSTRAINT "provider_match_history_ck_4" CHECK (score between 0 and 100)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_match_history_idx_1" ON "provider_match_history" (opportunity_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_match_history_idx_2" ON "provider_match_history" (organization_id, opportunity_id, created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_proposal_details" (
  "proposal_version_id" uuid PRIMARY KEY REFERENCES "proposal_versions"("id") ON DELETE CASCADE,
  "proposal_id" uuid NOT NULL REFERENCES "proposals"("id") ON DELETE CASCADE,
  "details" jsonb NOT NULL,
  "subtotal" numeric(18,2) NOT NULL,
  "delivery_cost" numeric(18,2) NOT NULL,
  "tax_amount" numeric(18,2) NOT NULL,
  "total" numeric(18,2) NOT NULL,
  "currency" text NOT NULL,
  "valid_until" timestamptz NOT NULL,
  "submitted_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_proposal_details_idx_1" ON "provider_proposal_details" (proposal_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_proposal_line_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "proposal_version_id" uuid NOT NULL REFERENCES "proposal_versions"("id") ON DELETE CASCADE,
  "offering_id" uuid REFERENCES "provider_offerings"("id") ON DELETE SET NULL,
  "description" text NOT NULL,
  "quantity" numeric(18,3) NOT NULL,
  "unit" text NOT NULL DEFAULT '',
  "unit_price" numeric(18,2) NOT NULL,
  "line_total" numeric(18,2) NOT NULL,
  "sort_order" integer NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_proposal_line_items_idx_1" ON "provider_proposal_line_items" (proposal_version_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_opportunity_questions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "opportunity_id" uuid NOT NULL REFERENCES "opportunities"("id") ON DELETE CASCADE,
  "proposal_id" uuid REFERENCES "proposals"("id") ON DELETE SET NULL,
  "author_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "author_kind" text NOT NULL,
  "kind" text NOT NULL DEFAULT 'clarification',
  "body" text NOT NULL,
  "file_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "parent_id" uuid REFERENCES "provider_opportunity_questions"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "read_at" timestamptz
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_opportunity_questions_idx_1" ON "provider_opportunity_questions" (organization_id, opportunity_id, created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_agreement_lifecycle" (
  "agreement_id" uuid PRIMARY KEY REFERENCES "agreements"("id") ON DELETE RESTRICT,
  "proposal_id" uuid NOT NULL REFERENCES "proposals"("id") ON DELETE CASCADE,
  "proposal_version" integer NOT NULL,
  "buyer_accepted_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "buyer_accepted_at" timestamptz,
  "provider_accepted_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "provider_accepted_at" timestamptz,
  "rejected_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "rejected_at" timestamptz,
  "rejection_reason" text NOT NULL DEFAULT '',
  "provider_completed_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "provider_completed_at" timestamptz,
  "buyer_completed_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "buyer_completed_at" timestamptz,
  "completed_at" timestamptz,
  "expected_completion" date,
  "on_time" boolean,
  "cancellation_reason" text NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_agreement_lifecycle_idx_1" ON "provider_agreement_lifecycle" (proposal_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_engagement_support" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "agreement_id" uuid NOT NULL REFERENCES "agreements"("id") ON DELETE RESTRICT,
  "ticket_id" uuid REFERENCES "support_tickets"("id") ON DELETE SET NULL,
  "dispute_id" uuid REFERENCES "disputes"("id") ON DELETE SET NULL,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_engagement_support_idx_1" ON "provider_engagement_support" (agreement_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_review_details" (
  "review_id" uuid PRIMARY KEY REFERENCES "provider_reviews"("id") ON DELETE CASCADE,
  "proposal_id" uuid NOT NULL REFERENCES "proposals"("id") ON DELETE CASCADE,
  "responsiveness_rating" integer NOT NULL,
  "specification_rating" integer NOT NULL,
  "moderation_status" text NOT NULL DEFAULT 'published',
  "response_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_review_details_uq_1" UNIQUE (proposal_id),
  CONSTRAINT "provider_review_details_ck_2" CHECK (responsiveness_rating between 1 and 5),
  CONSTRAINT "provider_review_details_ck_3" CHECK (specification_rating between 1 and 5),
  CONSTRAINT "provider_review_details_ck_4" CHECK (moderation_status in ('published','hidden','removed'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_review_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "review_id" uuid NOT NULL REFERENCES "provider_reviews"("id") ON DELETE CASCADE,
  "reported_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "reason" text NOT NULL,
  "status" text NOT NULL DEFAULT 'open',
  "resolved_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "resolution" text NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "resolved_at" timestamptz,
  CONSTRAINT "provider_review_reports_uq_1" UNIQUE (review_id, reported_by),
  CONSTRAINT "provider_review_reports_ck_2" CHECK (status in ('open','resolved'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_ai_suggestions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "task" text NOT NULL,
  "prompt_version" text NOT NULL,
  "model" text NOT NULL,
  "output" jsonb NOT NULL,
  "status" text NOT NULL DEFAULT 'pending',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "decided_at" timestamptz,
  CONSTRAINT "provider_ai_suggestions_ck_2" CHECK (status in ('pending','applied','dismissed'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_ai_suggestions_idx_1" ON "provider_ai_suggestions" (organization_id, created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_activity" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "actor_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "viewer_organization_id" text REFERENCES "organization"("id") ON DELETE SET NULL,
  "kind" text NOT NULL,
  "opportunity_id" uuid REFERENCES "opportunities"("id") ON DELETE SET NULL,
  "dedupe_key" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_activity_uq_1" UNIQUE (dedupe_key)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_activity_idx_2" ON "provider_activity" (organization_id, kind, created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_fee_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" text NOT NULL,
  "model" text NOT NULL,
  "amount" numeric(18,2) NOT NULL,
  "currency" text NOT NULL,
  "billing_period" text NOT NULL DEFAULT '',
  "components" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "category_slug" varchar(80) REFERENCES "categories"("slug") ON DELETE SET NULL,
  "active" boolean NOT NULL DEFAULT false,
  "approved_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "approved_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "provider_fee_plans_ck_1" CHECK (model in ('subscription','qualified_access','connection','other','hybrid')),
  CONSTRAINT "provider_fee_plans_ck_2" CHECK (amount >= 0),
  CONSTRAINT "provider_fee_plans_ck_3" CHECK (currency ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_fee_charges" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" text NOT NULL REFERENCES "provider_profiles"("organization_id") ON DELETE CASCADE,
  "plan_id" uuid NOT NULL REFERENCES "provider_fee_plans"("id") ON DELETE RESTRICT,
  "opportunity_id" uuid REFERENCES "opportunities"("id") ON DELETE SET NULL,
  "invoice_id" uuid NOT NULL REFERENCES "platform_invoices"("id") ON DELETE RESTRICT,
  "amount" numeric(18,2) NOT NULL,
  "currency" text NOT NULL,
  "dedupe_key" text NOT NULL,
  "confirmed_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "confirmed_at" timestamptz NOT NULL DEFAULT now(),
  "expires_at" timestamptz,
  CONSTRAINT "provider_fee_charges_uq_1" UNIQUE (dedupe_key)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_fee_charges_idx_2" ON "provider_fee_charges" (organization_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_notification_preferences" (
  "user_id" text PRIMARY KEY REFERENCES "user"("id") ON DELETE SET NULL,
  "opportunities" boolean NOT NULL DEFAULT true,
  "commercial" boolean NOT NULL DEFAULT true,
  "verification" boolean NOT NULL DEFAULT true,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('individual-professional', 'Individual Professional', 'Independent specialist providing professional business services.', '["professional-services"]', 120) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('freelancer', 'Freelancer', 'Independent professional delivering projects or ongoing services.', '["professional-services","technology"]', 130) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('consultant', 'Consultant', 'Business, technical, or industry consulting.', '["consulting"]', 140) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('wholesaler', 'Wholesaler', 'Bulk supply to businesses and resellers.', '["suppliers"]', 150) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('trading-company', 'Trading Company', 'Domestic and international trade in goods.', '["suppliers","raw-materials"]', 160) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('service-company', 'Service Company', 'Business or operational services delivered by a team.', '["professional-services"]', 170) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('technology-company', 'Technology Company', 'Technology products, systems integration, and IT services.', '["technology"]', 180) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('contractor', 'Contractor', 'Project contracting and on-site execution.', '["construction","engineering"]', 190) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('equipment-vendor', 'Equipment Vendor', 'Sale or rental of business and industrial equipment.', '["equipment"]', 200) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('multi-service', 'Multi-service Business', 'Combines several business activities.', '[]', 210) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Contract manufacturing' FROM categories WHERE slug = 'manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Assembly' FROM categories WHERE slug = 'manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Private labeling' FROM categories WHERE slug = 'manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Prototyping' FROM categories WHERE slug = 'manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Apparel manufacturing' FROM categories WHERE slug = 'apparel-manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Cut and sew' FROM categories WHERE slug = 'apparel-manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Garment printing' FROM categories WHERE slug = 'apparel-manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Private labeling' FROM categories WHERE slug = 'apparel-manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Food processing' FROM categories WHERE slug = 'food-processing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Food packaging' FROM categories WHERE slug = 'food-processing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Private labeling' FROM categories WHERE slug = 'food-processing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Material sourcing' FROM categories WHERE slug = 'raw-materials' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Bulk supply' FROM categories WHERE slug = 'raw-materials' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Fabric sourcing' FROM categories WHERE slug = 'raw-materials' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Wholesale' FROM categories WHERE slug = 'suppliers' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Distribution' FROM categories WHERE slug = 'suppliers' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Import and export' FROM categories WHERE slug = 'suppliers' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Freight transport' FROM categories WHERE slug = 'logistics' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Warehousing' FROM categories WHERE slug = 'logistics' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Customs clearance' FROM categories WHERE slug = 'logistics' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Last-mile delivery' FROM categories WHERE slug = 'logistics' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Refrigerated transport' FROM categories WHERE slug = 'cold-chain-logistics' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Cold storage' FROM categories WHERE slug = 'cold-chain-logistics' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Systems integration' FROM categories WHERE slug = 'technology' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'IoT' FROM categories WHERE slug = 'technology' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'IT infrastructure' FROM categories WHERE slug = 'technology' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Web development' FROM categories WHERE slug = 'software-development' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Mobile development' FROM categories WHERE slug = 'software-development' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'API integration' FROM categories WHERE slug = 'software-development' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Software maintenance' FROM categories WHERE slug = 'software-development' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'UI design' FROM categories WHERE slug = 'ui-ux-design' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'UX research' FROM categories WHERE slug = 'ui-ux-design' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Brand design' FROM categories WHERE slug = 'ui-ux-design' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Brand strategy' FROM categories WHERE slug = 'digital-marketing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Content production' FROM categories WHERE slug = 'digital-marketing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Performance marketing' FROM categories WHERE slug = 'digital-marketing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Custom packaging' FROM categories WHERE slug = 'packaging-and-printing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Printing' FROM categories WHERE slug = 'packaging-and-printing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Civil works' FROM categories WHERE slug = 'construction' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Fit-out' FROM categories WHERE slug = 'construction' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'MEP' FROM categories WHERE slug = 'construction' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Hospitality fit-out' FROM categories WHERE slug = 'hospitality-fit-out' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Interior installation' FROM categories WHERE slug = 'hospitality-fit-out' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Engineering design' FROM categories WHERE slug = 'engineering' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Technical consulting' FROM categories WHERE slug = 'engineering' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Bookkeeping' FROM categories WHERE slug = 'accounting' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Tax advisory' FROM categories WHERE slug = 'accounting' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Audit' FROM categories WHERE slug = 'accounting' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Legal advisory' FROM categories WHERE slug = 'legal-services' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Contract drafting' FROM categories WHERE slug = 'legal-services' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Business strategy' FROM categories WHERE slug = 'consulting' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Operations consulting' FROM categories WHERE slug = 'consulting' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Market research' FROM categories WHERE slug = 'consulting' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Recruitment' FROM categories WHERE slug = 'recruitment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Staffing' FROM categories WHERE slug = 'recruitment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Industrial equipment supply' FROM categories WHERE slug = 'equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Equipment installation' FROM categories WHERE slug = 'equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Equipment rental' FROM categories WHERE slug = 'equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Kitchen equipment supply' FROM categories WHERE slug = 'commercial-kitchen-equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Kitchen installation' FROM categories WHERE slug = 'commercial-kitchen-equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Medical equipment supply' FROM categories WHERE slug = 'medical-equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Biomedical maintenance' FROM categories WHERE slug = 'medical-equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Preventive maintenance' FROM categories WHERE slug = 'maintenance' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Repair' FROM categories WHERE slug = 'maintenance' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Business process outsourcing' FROM categories WHERE slug = 'professional-services' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Training' FROM categories WHERE slug = 'professional-services' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Agricultural inputs' FROM categories WHERE slug = 'agriculture-supply' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Agricultural equipment' FROM categories WHERE slug = 'agriculture-supply' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Solar installation' FROM categories WHERE slug = 'renewable-energy' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Energy consulting' FROM categories WHERE slug = 'renewable-energy' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Waste collection' FROM categories WHERE slug = 'waste-and-recycling' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Recycling' FROM categories WHERE slug = 'waste-and-recycling' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Event planning' FROM categories WHERE slug = 'event-production' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Audio-visual production' FROM categories WHERE slug = 'event-production' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Pattern making' FROM categories WHERE slug = 'fashion-product-development' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Fashion sampling' FROM categories WHERE slug = 'fashion-product-development' ON CONFLICT DO NOTHING;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION blinkera_provider_audit_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Provider audit history is immutable';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER provider_ecosystem_audit_immutable BEFORE UPDATE OR DELETE ON provider_ecosystem_audit FOR EACH ROW EXECUTE FUNCTION blinkera_provider_audit_immutable();
