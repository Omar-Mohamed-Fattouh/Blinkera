import 'server-only';
import { headers } from 'next/headers';
import { z } from 'zod';
import { readMarketplaceApiBaseUrl } from '@blinkera/config/env';
import { isNetworkFetchFailure, logServerError, logServerFallback } from '@/lib/server/logger';
import { isConnectionNotEstablished } from '@/lib/connection-failure';

/** Nest downtime is expected in local BFF-only mode — do not surface as console.error. */
function logMarketplaceUnreachable(event: string, requestId: string, error: unknown): void {
  if (isNetworkFetchFailure(error)) {
    logServerFallback(event, requestId, error);
    return;
  }
  logServerError(event, requestId, error);
}

const projectRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  objective: z.string(),
  budget: z.string().optional().default(''),
  deadline: z.string().optional().default(''),
  status: z.string(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional()
});

const projectsListSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  organizationId: z.string(),
  rows: z.array(projectRowSchema)
});

export type MarketplaceProjectRow = z.infer<typeof projectRowSchema>;

export type MarketplaceProjectsResult =
  | { status: 'ok'; source: 'nest'; organizationId: string; rows: MarketplaceProjectRow[] }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'disabled' };

/**
 * Prefers Nest `GET /v1/projects` (CIP-5). Returns `disabled` when API base URL is opted out,
 * `unavailable` when Nest is down, and `forbidden` for 401/403.
 */
const opportunityRowSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  publicBrief: z.string(),
  categorySlug: z.string().nullable(),
  status: z.string(),
  publishedAt: z.string().nullable(),
  matchStatus: z.string(),
  eligibilityReason: z.string()
});

const opportunitiesListSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  organizationId: z.string(),
  rows: z.array(opportunityRowSchema)
});

export type MarketplaceOpportunityRow = z.infer<typeof opportunityRowSchema>;

export type MarketplaceOpportunitiesResult =
  | { status: 'ok'; source: 'nest'; organizationId: string; rows: MarketplaceOpportunityRow[] }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'disabled' };

export async function listProjectsViaMarketplaceApi(input?: {
  limit?: number;
}): Promise<MarketplaceProjectsResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const limit = Math.min(Math.max(input?.limit ?? 50, 1), 100);
    const response = await fetch(`${baseUrl}/v1/projects?limit=${limit}`, {
      method: 'GET',
      headers: cookie ? { cookie } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000)
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.projects_http_error',
        'projects',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = projectsListSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.projects_invalid_payload',
        'projects',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return {
      status: 'ok',
      source: 'nest',
      organizationId: parsed.data.organizationId,
      rows: parsed.data.rows
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.projects_unreachable', 'projects', error);
    return { status: 'unavailable' };
  }
}

const projectDetailSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  organizationId: z.string(),
  project: z.object({
    id: z.string().uuid(),
    organizationId: z.string(),
    createdByUserId: z.string(),
    name: z.string(),
    objective: z.string(),
    budget: z.string(),
    deadline: z.string(),
    status: z.string(),
    buyerServiceFeeStatus: z.string().optional().default('required'),
    buyerServiceFeePaidAt: z.string().nullable().optional().default(null),
    buyerServiceFeeInvoiceId: z.string().uuid().nullable().optional().default(null),
    createdAt: z.string(),
    updatedAt: z.string()
  }),
  drafts: z.array(z.object({
    id: z.string().uuid(),
    customerObjective: z.string(),
    status: z.string()
  })),
  unassignedDrafts: z.array(z.object({
    id: z.string().uuid(),
    customerObjective: z.string()
  })),
  latestAnalysis: z.nullable(z.object({
    analysis: z.object({
      id: z.string().uuid(),
      projectId: z.string().uuid(),
      adapter: z.string(),
      summary: z.string(),
      suggestedCategorySlug: z.string().nullable(),
      completenessScore: z.number().int(),
      createdByUserId: z.string(),
      createdAt: z.string()
    }),
    items: z.array(z.object({
      id: z.string().uuid(),
      analysisId: z.string().uuid(),
      kind: z.string(),
      content: z.string(),
      decision: z.string(),
      decidedByUserId: z.string().nullable(),
      decidedAt: z.string().nullable(),
      createdAt: z.string()
    }))
  })),
  requirements: z.array(z.object({
    id: z.string().uuid(),
    title: z.string(),
    description: z.string(),
    categorySlug: z.string().nullable(),
    priority: z.string(),
    origin: z.string(),
    confidence: z.number().int(),
    reason: z.string(),
    status: z.string(),
    requiredness: z.string().optional().default('required'),
    missingInformation: z.string().optional().default(''),
    buyerDecision: z.string().optional().default('pending'),
    clarificationQuestion: z.string().nullable(),
    clarificationAnswer: z.string().nullable(),
    opportunityId: z.string().uuid().nullable(),
    opportunityStatus: z.string().nullable()
  }))
});

export type MarketplaceProjectDetail = {
  status: 'ok';
  source: 'nest';
  organizationId: string;
  project: {
    id: string;
    organizationId: string;
    createdByUserId: string;
    name: string;
    objective: string;
    budget: string;
    deadline: string;
    status: string;
    buyerServiceFeeStatus: string;
    buyerServiceFeePaidAt: Date | null;
    buyerServiceFeeInvoiceId: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
  drafts: Array<{ id: string; customerObjective: string; status: string }>;
  unassignedDrafts: Array<{ id: string; customerObjective: string }>;
  latestAnalysis: {
    analysis: {
      id: string;
      projectId: string;
      adapter: string;
      summary: string;
      suggestedCategorySlug: string | null;
      completenessScore: number;
      createdByUserId: string;
      createdAt: Date;
    };
    items: Array<{
      id: string;
      analysisId: string;
      kind: string;
      content: string;
      decision: string;
      decidedByUserId: string | null;
      decidedAt: Date | null;
      createdAt: Date;
    }>;
  } | null;
  requirements: Array<{
    id: string;
    title: string;
    description: string;
    categorySlug: string | null;
    priority: string;
    origin: string;
    confidence: number;
    reason: string;
    status: string;
    requiredness?: string;
    missingInformation?: string;
    buyerDecision?: string;
    clarificationQuestion: string | null;
    clarificationAnswer: string | null;
    opportunityId: string | null;
    opportunityStatus: string | null;
  }>;
};

export type MarketplaceProjectDetailResult =
  | MarketplaceProjectDetail
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'not_found' }
  | { status: 'disabled' };

/**
 * Prefers Nest `GET /v1/projects/:id`. Revives ISO timestamps for page compatibility.
 */
export async function getProjectViaMarketplaceApi(input: {
  projectId: string;
}): Promise<MarketplaceProjectDetailResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const projectId = input.projectId.trim();
  if (!projectId) {
    return { status: 'not_found' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/projects/${encodeURIComponent(projectId)}`,
      {
        method: 'GET',
        headers: cookie ? { cookie } : undefined,
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000)
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.project_detail_http_error',
        'projects',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = projectDetailSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.project_detail_invalid_payload',
        'projects',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    const data = parsed.data;
    return {
      status: 'ok',
      source: 'nest',
      organizationId: data.organizationId,
      project: {
        ...data.project,
        buyerServiceFeeStatus: data.project.buyerServiceFeeStatus ?? 'required',
        buyerServiceFeePaidAt: data.project.buyerServiceFeePaidAt
          ? new Date(data.project.buyerServiceFeePaidAt)
          : null,
        buyerServiceFeeInvoiceId: data.project.buyerServiceFeeInvoiceId ?? null,
        createdAt: new Date(data.project.createdAt),
        updatedAt: new Date(data.project.updatedAt)
      },
      drafts: data.drafts,
      unassignedDrafts: data.unassignedDrafts,
      latestAnalysis: data.latestAnalysis
        ? {
            analysis: {
              ...data.latestAnalysis.analysis,
              createdAt: new Date(data.latestAnalysis.analysis.createdAt)
            },
            items: data.latestAnalysis.items.map((item) => ({
              ...item,
              decidedAt: item.decidedAt ? new Date(item.decidedAt) : null,
              createdAt: new Date(item.createdAt)
            }))
          }
        : null,
      requirements: data.requirements
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.project_detail_unreachable', 'projects', error);
    return { status: 'unavailable' };
  }
}

/**
 * Prefers Nest `GET /v1/opportunities` for provider matched inbox. Falls back to BFF when Nest is down.
 */
const proposalRowSchema = z.object({
  id: z.string().uuid(),
  status: z.string(),
  currentVersion: z.number().int(),
  opportunityId: z.string().uuid(),
  opportunityTitle: z.string(),
  updatedAt: z.string().optional()
});

const proposalsListSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  organizationId: z.string(),
  rows: z.array(proposalRowSchema)
});

export type MarketplaceProposalRow = z.infer<typeof proposalRowSchema>;

export type MarketplaceProposalsResult =
  | { status: 'ok'; source: 'nest'; organizationId: string; rows: MarketplaceProposalRow[] }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'disabled' };

const recommendationRowSchema = z.object({
  proposalId: z.string().uuid(),
  projectId: z.string().uuid(),
  projectName: z.string(),
  opportunityId: z.string().uuid(),
  opportunityTitle: z.string(),
  categorySlug: z.string().nullable(),
  requirementId: z.string().uuid().nullable(),
  requirementTitle: z.string().nullable(),
  providerName: z.string(),
  priceAmount: z.string(),
  currency: z.string(),
  deliveryTimeline: z.string(),
  commercialTerms: z.string(),
  summary: z.string(),
  shortlistReason: z.string(),
  shortlistedAt: z.string(),
  evaluationAdapter: z.string().nullable(),
  evaluationScore: z.number().nullable(),
  evaluationSummary: z.string().nullable(),
  evaluationRisksJson: z.string().nullable()
});

const recommendationsListSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  organizationId: z.string(),
  rows: z.array(recommendationRowSchema)
});

export type MarketplaceRecommendationRow = z.infer<typeof recommendationRowSchema>;

export type MarketplaceRecommendationsResult =
  | {
    status: 'ok';
    source: 'nest';
    organizationId: string;
    rows: MarketplaceRecommendationRow[];
  }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'disabled' };

/**
 * Prefers Nest `GET /v1/recommendations` for buyer shortlist recommendations.
 */
export async function listRecommendationsViaMarketplaceApi(input?: {
  limit?: number;
  projectId?: string | null;
}): Promise<MarketplaceRecommendationsResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const limit = Math.min(Math.max(input?.limit ?? 80, 1), 100);
    const params = new URLSearchParams({ limit: String(limit) });
    if (input?.projectId?.trim()) {
      params.set('projectId', input.projectId.trim());
    }
    const response = await fetch(`${baseUrl}/v1/recommendations?${params.toString()}`, {
      method: 'GET',
      headers: cookie ? { cookie } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000)
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.recommendations_http_error',
        'customer',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = recommendationsListSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.recommendations_invalid_payload',
        'customer',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return {
      status: 'ok',
      source: 'nest',
      organizationId: parsed.data.organizationId,
      rows: parsed.data.rows
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.recommendations_unreachable', 'customer', error);
    return { status: 'unavailable' };
  }
}

export async function listOpportunitiesViaMarketplaceApi(input?: {
  limit?: number;
}): Promise<MarketplaceOpportunitiesResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const limit = Math.min(Math.max(input?.limit ?? 50, 1), 100);
    const response = await fetch(`${baseUrl}/v1/opportunities?limit=${limit}`, {
      method: 'GET',
      headers: cookie ? { cookie } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000)
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.opportunities_http_error',
        'opportunities',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = opportunitiesListSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.opportunities_invalid_payload',
        'opportunities',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return {
      status: 'ok',
      source: 'nest',
      organizationId: parsed.data.organizationId,
      rows: parsed.data.rows
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.opportunities_unreachable', 'opportunities', error);
    return { status: 'unavailable' };
  }
}

const matchedOpportunityDetailSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  organizationId: z.string(),
  opportunity: z.object({
    id: z.string().uuid(),
    title: z.string(),
    publicBrief: z.string(),
    categorySlug: z.string().nullable(),
    status: z.string(),
    publishedAt: z.string().nullable(),
    matchStatus: z.string(),
    eligibilityReason: z.string(),
    customerOrganizationId: z.string()
  })
});

export type MarketplaceMatchedOpportunityDetail =
  | {
      status: 'ok';
      source: 'nest';
      organizationId: string;
      opportunity: {
        id: string;
        title: string;
        publicBrief: string;
        categorySlug: string | null;
        status: string;
        publishedAt: Date | null;
        matchStatus: string;
        eligibilityReason: string;
        customerOrganizationId: string;
      };
    }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'not_found' }
  | { status: 'disabled' };

/**
 * Prefers Nest `GET /v1/opportunities/:id` for provider matched detail.
 */
export async function getMatchedOpportunityViaMarketplaceApi(input: {
  opportunityId: string;
}): Promise<MarketplaceMatchedOpportunityDetail> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const opportunityId = input.opportunityId.trim();
  if (!opportunityId) {
    return { status: 'not_found' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/opportunities/${encodeURIComponent(opportunityId)}`,
      {
        method: 'GET',
        headers: cookie ? { cookie } : undefined,
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000)
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.opportunity_detail_http_error',
        'opportunities',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = matchedOpportunityDetailSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.opportunity_detail_invalid_payload',
        'opportunities',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    const opportunity = parsed.data.opportunity;
    return {
      status: 'ok',
      source: 'nest',
      organizationId: parsed.data.organizationId,
      opportunity: {
        ...opportunity,
        publishedAt: opportunity.publishedAt ? new Date(opportunity.publishedAt) : null
      }
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.opportunity_detail_unreachable', 'opportunities', error);
    return { status: 'unavailable' };
  }
}

const opsOpportunityRowSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  status: z.string(),
  categorySlug: z.string().nullable(),
  projectId: z.string().uuid(),
  projectName: z.string(),
  customerOrganizationName: z.string(),
  publishedAt: z.string().nullable().optional(),
  createdAt: z.string().optional()
});

const opsOpportunitiesListSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
  rows: z.array(opsOpportunityRowSchema)
});

export type MarketplaceOpsOpportunityRow = z.infer<typeof opsOpportunityRowSchema>;

export type MarketplaceOpsOpportunitiesResult =
  | {
    status: 'ok';
    source: 'nest';
    total: number;
    limit: number;
    offset: number;
    rows: MarketplaceOpsOpportunityRow[];
  }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'disabled' };

const opsOpportunityDetailSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  opportunity: z.object({
    id: z.string().uuid(),
    title: z.string(),
    publicBrief: z.string(),
    status: z.string(),
    categorySlug: z.string().nullable(),
    projectId: z.string().uuid(),
    publishedAt: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string()
  }),
  projectName: z.string(),
  projectStatus: z.string(),
  customerOrganizationId: z.string().min(1),
  customerOrganizationName: z.string(),
  matches: z.array(z.object({
    id: z.string().uuid(),
    providerOrganizationId: z.string().min(1),
    providerName: z.string(),
    eligibilityReason: z.string(),
    status: z.string(),
    createdAt: z.string()
  })),
  analysis: z.object({
    summary: z.string(),
    adapter: z.string(),
    completenessScore: z.number(),
    suggestedCategorySlug: z.string().nullable(),
    items: z.array(z.object({
      id: z.string().uuid(),
      kind: z.string(),
      content: z.string(),
      decision: z.string()
    }))
  }).nullable()
});

export type MarketplaceOpsOpportunityDetail = z.infer<typeof opsOpportunityDetailSchema>;

export type MarketplaceOpsOpportunityDetailResult =
  | MarketplaceOpsOpportunityDetail
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'not_found' }
  | { status: 'disabled' };

const opsOverviewSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  proposalInboxCount: z.number().int().nonnegative(),
  readyProjects: z.array(z.object({
    id: z.string().uuid(),
    name: z.string(),
    organizationName: z.string(),
    objective: z.string(),
    budget: z.string(),
    deadline: z.string(),
    discoverySessionId: z.string().uuid().nullable().optional().default(null),
    analysisSummary: z.string().nullable(),
    completenessScore: z.number().nullable(),
    suggestedCategorySlug: z.string().nullable(),
    analysisAdapter: z.string().nullable(),
    requirements: z.array(z.object({
      id: z.string().uuid(),
      title: z.string(),
      description: z.string(),
      categorySlug: z.string().nullable(),
      priority: z.string(),
      origin: z.string(),
      confidence: z.number(),
      reason: z.string(),
      status: z.string(),
      clarificationQuestion: z.string().nullable(),
      clarificationAnswer: z.string().nullable(),
      clarificationAskedAt: z.string().nullable(),
      clarificationAnsweredAt: z.string().nullable(),
      opportunityId: z.string().uuid().nullable(),
      dependsOn: z.array(z.object({
        id: z.string().uuid(),
        title: z.string(),
        status: z.string()
      })).optional().default([]),
      clarificationMessages: z.array(z.object({
        id: z.string().uuid(),
        authorKind: z.string(),
        body: z.string(),
        createdAt: z.string()
      })).optional().default([])
    }))
  })),
  recentOpportunities: z.array(z.object({
    id: z.string().uuid(),
    title: z.string(),
    status: z.string(),
    categorySlug: z.string().nullable(),
    customerOrganizationName: z.string(),
    projectName: z.string()
  }))
});

export type MarketplaceOpsOverview = z.infer<typeof opsOverviewSchema>;

export type MarketplaceOpsOverviewResult =
  | MarketplaceOpsOverview
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'disabled' };

/**
 * Prefers Nest `GET /v1/ops/overview` for the admin desk aggregates.
 */
export async function getOpsOverviewViaMarketplaceApi(input?: {
  readyLimit?: number;
  opportunityLimit?: number;
}): Promise<MarketplaceOpsOverviewResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const readyLimit = Math.min(Math.max(input?.readyLimit ?? 50, 1), 100);
    const opportunityLimit = Math.min(Math.max(input?.opportunityLimit ?? 20, 1), 100);
    const params = new URLSearchParams({
      readyLimit: String(readyLimit),
      opportunityLimit: String(opportunityLimit)
    });
    const response = await fetch(`${baseUrl}/v1/ops/overview?${params.toString()}`, {
      method: 'GET',
      headers: cookie ? { cookie } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000)
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_overview_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = opsOverviewSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.ops_overview_invalid_payload',
        'admin',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return parsed.data;
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_overview_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

/**
 * Prefers Nest `GET /v1/ops/opportunities/:id` for ops opportunity detail.
 */
export async function getOpsOpportunityViaMarketplaceApi(
  opportunityId: string
): Promise<MarketplaceOpsOpportunityDetailResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/ops/opportunities/${encodeURIComponent(opportunityId)}`,
      {
        method: 'GET',
        headers: cookie ? { cookie } : undefined,
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000)
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_opportunity_detail_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = opsOpportunityDetailSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.ops_opportunity_detail_invalid_payload',
        'admin',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return parsed.data;
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_opportunity_detail_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

/**
 * Prefers Nest `GET /v1/ops/opportunities` for ops desks. Falls back to BFF when Nest is down.
 */
export async function listOpsOpportunitiesViaMarketplaceApi(input?: {
  limit?: number;
  offset?: number;
  status?: string | null;
}): Promise<MarketplaceOpsOpportunitiesResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const limit = Math.min(Math.max(input?.limit ?? 25, 1), 200);
    const offset = Math.max(input?.offset ?? 0, 0);
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset)
    });
    if (input?.status) {
      params.set('status', input.status);
    }
    const response = await fetch(`${baseUrl}/v1/ops/opportunities?${params.toString()}`, {
      method: 'GET',
      headers: cookie ? { cookie } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000)
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_opportunities_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = opsOpportunitiesListSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.ops_opportunities_invalid_payload',
        'admin',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return {
      status: 'ok',
      source: 'nest',
      total: parsed.data.total,
      limit: parsed.data.limit,
      offset: parsed.data.offset,
      rows: parsed.data.rows
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_opportunities_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

const opsProposalRowSchema = z.object({
  id: z.string().uuid(),
  status: z.string(),
  currentVersion: z.number().int(),
  opportunityId: z.string().uuid(),
  opportunityTitle: z.string(),
  categorySlug: z.string().nullable(),
  projectId: z.string().uuid(),
  projectName: z.string(),
  providerName: z.string()
});

const opsProposalsListSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
  rows: z.array(opsProposalRowSchema)
});

export type MarketplaceOpsProposalRow = z.infer<typeof opsProposalRowSchema>;

export type MarketplaceOpsProposalsResult =
  | {
    status: 'ok';
    source: 'nest';
    total: number;
    limit: number;
    offset: number;
    rows: MarketplaceOpsProposalRow[];
  }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'disabled' };

const opsProposalDetailSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  proposal: z.object({
    id: z.string().uuid(),
    status: z.string(),
    currentVersion: z.number().int(),
    opportunityId: z.string().uuid(),
    opportunityTitle: z.string(),
    opportunityCategorySlug: z.string().nullable(),
    // Better Auth / seed org ids are opaque strings (e.g. org_…), not UUIDs.
    providerOrganizationId: z.string().min(1),
    providerName: z.string(),
    createdAt: z.string(),
    updatedAt: z.string()
  }),
  currentVersion: z.object({
    versionNumber: z.number().int(),
    title: z.string(),
    summary: z.string(),
    priceAmount: z.string(),
    currency: z.string(),
    deliveryTimeline: z.string(),
    commercialTerms: z.string()
  }).nullable(),
  latestEvaluation: z.object({
    id: z.string().uuid(),
    totalScore: z.number(),
    adapter: z.string(),
    summary: z.string().nullable(),
    criteriaJson: z.string(),
    risksJson: z.string(),
    createdAt: z.string()
  }).nullable(),
  shortlist: z.object({
    reason: z.string(),
    decidedAt: z.string()
  }).nullable()
});

export type MarketplaceOpsProposalDetail = z.infer<typeof opsProposalDetailSchema>;

export type MarketplaceOpsProposalDetailResult =
  | MarketplaceOpsProposalDetail
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'not_found' }
  | { status: 'disabled' };

const opsProposalNegotiationSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  proposalId: z.string().uuid(),
  thread: z.object({
    id: z.string().uuid(),
    status: z.string(),
    createdAt: z.string(),
    updatedAt: z.string()
  }).nullable(),
  messages: z.array(z.object({
    id: z.string().uuid(),
    authorKind: z.string(),
    body: z.string(),
    createdAt: z.string()
  })),
  agreements: z.array(z.object({
    id: z.string().uuid(),
    title: z.string(),
    versionNumber: z.number().int(),
    status: z.string(),
    customerPartyName: z.string(),
    providerPartyName: z.string(),
    intermediaryDisclosure: z.string(),
    scopeSummary: z.string(),
    commercialTerms: z.string(),
    createdAt: z.string()
  }))
});

export type MarketplaceOpsProposalNegotiation = z.infer<typeof opsProposalNegotiationSchema>;

export type MarketplaceOpsProposalNegotiationResult =
  | MarketplaceOpsProposalNegotiation
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'not_found' }
  | { status: 'disabled' };

/**
 * Prefers Nest `GET /v1/ops/proposals/:id` for ops proposal detail.
 */
export async function getOpsProposalViaMarketplaceApi(
  proposalId: string
): Promise<MarketplaceOpsProposalDetailResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(`${baseUrl}/v1/ops/proposals/${encodeURIComponent(proposalId)}`, {
      method: 'GET',
      headers: cookie ? { cookie } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000)
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_proposal_detail_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = opsProposalDetailSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.ops_proposal_detail_invalid_payload',
        'admin',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return parsed.data;
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_proposal_detail_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

/**
 * Prefers Nest `GET /v1/ops/proposals/:id/negotiation` for ops negotiation detail.
 */
export async function getOpsProposalNegotiationViaMarketplaceApi(
  proposalId: string
): Promise<MarketplaceOpsProposalNegotiationResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/ops/proposals/${encodeURIComponent(proposalId)}/negotiation`,
      {
        method: 'GET',
        headers: cookie ? { cookie } : undefined,
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000)
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_proposal_negotiation_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = opsProposalNegotiationSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.ops_proposal_negotiation_invalid_payload',
        'admin',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return parsed.data;
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_proposal_negotiation_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

/**
 * Prefers Nest `GET /v1/ops/proposals` for ops desks. Falls back to BFF when Nest is down.
 */
export async function listOpsProposalsViaMarketplaceApi(input?: {
  limit?: number;
  offset?: number;
  status?: string | null;
}): Promise<MarketplaceOpsProposalsResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const limit = Math.min(Math.max(input?.limit ?? 25, 1), 200);
    const offset = Math.max(input?.offset ?? 0, 0);
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset)
    });
    if (input?.status) {
      params.set('status', input.status);
    }
    const response = await fetch(`${baseUrl}/v1/ops/proposals?${params.toString()}`, {
      method: 'GET',
      headers: cookie ? { cookie } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000)
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_proposals_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = opsProposalsListSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.ops_proposals_invalid_payload',
        'admin',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return {
      status: 'ok',
      source: 'nest',
      total: parsed.data.total,
      limit: parsed.data.limit,
      offset: parsed.data.offset,
      rows: parsed.data.rows
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_proposals_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

/**
 * Prefers Nest `GET /v1/proposals` for provider proposal inbox. Falls back to BFF when Nest is down.
 */
export async function listProposalsViaMarketplaceApi(input?: {
  limit?: number;
}): Promise<MarketplaceProposalsResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const limit = Math.min(Math.max(input?.limit ?? 50, 1), 100);
    const response = await fetch(`${baseUrl}/v1/proposals?limit=${limit}`, {
      method: 'GET',
      headers: cookie ? { cookie } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000)
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.proposals_http_error',
        'proposals',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = proposalsListSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.proposals_invalid_payload',
        'proposals',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return {
      status: 'ok',
      source: 'nest',
      organizationId: parsed.data.organizationId,
      rows: parsed.data.rows
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.proposals_unreachable', 'proposals', error);
    return { status: 'unavailable' };
  }
}

export type MarketplaceOpsWriteResult =
  | { status: 'ok'; source: 'nest' }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'invalid' }
  | { status: 'not_found' }
  | { status: 'disabled' };

/**
 * Prefers Nest `POST /v1/ops/proposals/:id/evaluate` (deterministic labeled adapter).
 */
export async function evaluateOpsProposalViaMarketplaceApi(input: {
  proposalId: string;
}): Promise<MarketplaceOpsWriteResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const proposalId = input.proposalId.trim();
  if (!proposalId) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(`${baseUrl}/v1/ops/proposals/${encodeURIComponent(proposalId)}/evaluate`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {})
      },
      body: '{}',
      cache: 'no-store'
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_proposal_evaluate_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    return { status: 'ok', source: 'nest' };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_proposal_evaluate_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

/**
 * Prefers Nest `POST /v1/ops/proposals/:id/negotiation/open`.
 */
export async function openOpsNegotiationViaMarketplaceApi(input: {
  proposalId: string;
  openingMessage: string;
}): Promise<MarketplaceOpsWriteResult | { status: 'conflict' }> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const proposalId = input.proposalId.trim();
  const openingMessage = input.openingMessage.trim();
  if (!proposalId || openingMessage.length < 1) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/ops/proposals/${encodeURIComponent(proposalId)}/negotiation/open`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {})
        },
        body: JSON.stringify({ openingMessage }),
        cache: 'no-store'
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 409) {
      return { status: 'conflict' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_negotiation_open_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    return { status: 'ok', source: 'nest' };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_negotiation_open_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

/**
 * Prefers Nest `POST /v1/ops/proposals/:id/negotiation/messages`.
 */
export async function postOpsNegotiationMessageViaMarketplaceApi(input: {
  proposalId: string;
  threadId: string;
  body: string;
}): Promise<MarketplaceOpsWriteResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const proposalId = input.proposalId.trim();
  const threadId = input.threadId.trim();
  const body = input.body.trim();
  if (!proposalId || !threadId || body.length < 1) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/ops/proposals/${encodeURIComponent(proposalId)}/negotiation/messages`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {})
        },
        body: JSON.stringify({ threadId, body }),
        cache: 'no-store'
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_negotiation_post_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    return { status: 'ok', source: 'nest' };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_negotiation_post_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

/**
 * Prefers Nest `POST /v1/ops/proposals/:id/negotiation/close`.
 */
export async function closeOpsNegotiationViaMarketplaceApi(input: {
  proposalId: string;
  threadId: string;
}): Promise<MarketplaceOpsWriteResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const proposalId = input.proposalId.trim();
  const threadId = input.threadId.trim();
  if (!proposalId || !threadId) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/ops/proposals/${encodeURIComponent(proposalId)}/negotiation/close`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {})
        },
        body: JSON.stringify({ threadId }),
        cache: 'no-store'
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_negotiation_close_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    return { status: 'ok', source: 'nest' };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_negotiation_close_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

/**
 * Prefers Nest `POST /v1/ops/proposals/:id/agreements`.
 */
export async function createOpsAgreementDraftViaMarketplaceApi(input: {
  proposalId: string;
  title: string;
  scopeSummary: string;
  commercialTerms: string;
}): Promise<MarketplaceOpsWriteResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const proposalId = input.proposalId.trim();
  const title = input.title.trim();
  const scopeSummary = input.scopeSummary.trim();
  const commercialTerms = input.commercialTerms.trim();
  if (!proposalId || title.length < 3 || scopeSummary.length < 8 || commercialTerms.length < 8) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/ops/proposals/${encodeURIComponent(proposalId)}/agreements`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {})
        },
        body: JSON.stringify({ title, scopeSummary, commercialTerms }),
        cache: 'no-store'
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_agreement_draft_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    return { status: 'ok', source: 'nest' };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_agreement_draft_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

/**
 * Prefers Nest `POST /v1/ops/proposals/:proposalId/agreements/:agreementId/record`.
 */
export async function recordOpsAgreementViaMarketplaceApi(input: {
  proposalId: string;
  agreementId: string;
}): Promise<MarketplaceOpsWriteResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const proposalId = input.proposalId.trim();
  const agreementId = input.agreementId.trim();
  if (!proposalId || !agreementId) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/ops/proposals/${encodeURIComponent(proposalId)}/agreements/${encodeURIComponent(agreementId)}/record`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {})
        },
        body: '{}',
        cache: 'no-store'
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_agreement_record_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    return { status: 'ok', source: 'nest' };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_agreement_record_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

/**
 * Prefers Nest `POST /v1/ops/proposals/:id/shortlist`.
 */
export async function shortlistOpsProposalViaMarketplaceApi(input: {
  proposalId: string;
  reason: string;
}): Promise<MarketplaceOpsWriteResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const proposalId = input.proposalId.trim();
  const reason = input.reason.trim();
  if (!proposalId || reason.length < 8) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(`${baseUrl}/v1/ops/proposals/${encodeURIComponent(proposalId)}/shortlist`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {})
      },
      body: JSON.stringify({ reason }),
      cache: 'no-store'
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_proposal_shortlist_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    return { status: 'ok', source: 'nest' };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_proposal_shortlist_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

const prepareOpportunityResponseSchema = z.object({
  status: z.literal('created'),
  source: z.literal('nest'),
  opportunity: z.object({
    id: z.string().uuid(),
    title: z.string(),
    status: z.string(),
    projectId: z.string().uuid(),
    categorySlug: z.string().nullable().optional()
  })
});

export type MarketplacePrepareOpportunityResult =
  | { status: 'created'; source: 'nest'; opportunityId: string }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'invalid' }
  | { status: 'conflict' }
  | { status: 'disabled' };

/**
 * Prefers Nest `POST /v1/ops/opportunities/prepare`.
 */
export async function prepareOpportunityViaMarketplaceApi(input: {
  projectId: string;
  requirementId?: string;
  title?: string;
  publicBrief?: string;
  categorySlug?: string;
}): Promise<MarketplacePrepareOpportunityResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const projectId = input.projectId.trim();
  if (!projectId) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(`${baseUrl}/v1/ops/opportunities/prepare`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {})
      },
      body: JSON.stringify({
        projectId,
        requirementId: input.requirementId,
        title: input.title,
        publicBrief: input.publicBrief,
        categorySlug: input.categorySlug
      }),
      cache: 'no-store'
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 400) {
      const payload: unknown = await response.json().catch(() => null);
      const message =
        typeof payload === 'object' && payload !== null && 'message' in payload
          ? String((payload as { message: unknown }).message)
          : '';
      if (message.toLowerCase().includes('already exists')) {
        return { status: 'conflict' };
      }
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_opportunity_prepare_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = prepareOpportunityResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.ops_opportunity_prepare_invalid_payload',
        'admin',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return {
      status: 'created',
      source: 'nest',
      opportunityId: parsed.data.opportunity.id
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_opportunity_prepare_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

const publishOpportunityResponseSchema = z.object({
  status: z.literal('published'),
  source: z.literal('nest'),
  matchCount: z.number().int().nonnegative(),
  opportunity: z.object({
    id: z.string().uuid(),
    title: z.string(),
    status: z.string(),
    publishedAt: z.string().nullable()
  })
});

export type MarketplacePublishOpportunityResult =
  | { status: 'published'; source: 'nest'; matchCount: number; opportunityId: string }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'invalid' }
  | { status: 'missing_category' }
  | { status: 'not_found' }
  | { status: 'disabled' };

/**
 * Prefers Nest `POST /v1/ops/opportunities/:id/publish`.
 */
export async function publishOpportunityViaMarketplaceApi(input: {
  opportunityId: string;
}): Promise<MarketplacePublishOpportunityResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const opportunityId = input.opportunityId.trim();
  if (!opportunityId) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/ops/opportunities/${encodeURIComponent(opportunityId)}/publish`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {})
        },
        body: '{}',
        cache: 'no-store'
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 400) {
      const payload: unknown = await response.json().catch(() => null);
      const message =
        typeof payload === 'object' && payload !== null && 'message' in payload
          ? String((payload as { message: unknown }).message)
          : '';
      if (message.toLowerCase().includes('category')) {
        return { status: 'missing_category' };
      }
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.ops_opportunity_publish_http_error',
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = publishOpportunityResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.ops_opportunity_publish_invalid_payload',
        'admin',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return {
      status: 'published',
      source: 'nest',
      matchCount: parsed.data.matchCount,
      opportunityId: parsed.data.opportunity.id
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.ops_opportunity_publish_unreachable', 'admin', error);
    return { status: 'unavailable' };
  }
}

const createProjectResponseSchema = z.object({
  status: z.literal('created'),
  source: z.literal('nest'),
  organizationId: z.string(),
  project: z.object({
    id: z.string().uuid(),
    name: z.string(),
    objective: z.string(),
    budget: z.string().optional(),
    deadline: z.string().optional(),
    status: z.string(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional()
  })
});

export type MarketplaceCreateProjectResult =
  | { status: 'created'; source: 'nest'; projectId: string }
  | { status: 'unavailable' }
  | { status: 'uncertain' }
  | { status: 'forbidden' }
  | { status: 'invalid' }
  | { status: 'disabled' };

/**
 * Prefers Nest `POST /v1/projects`.
 */
export async function createProjectViaMarketplaceApi(input: {
  name: string;
  objective: string;
  budget?: string;
  deadline?: string;
}): Promise<MarketplaceCreateProjectResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const name = input.name.trim();
  const objective = input.objective.trim();
  if (name.length < 2 || objective.length < 12) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(`${baseUrl}/v1/projects`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {})
      },
      body: JSON.stringify({
        name,
        objective,
        budget: input.budget,
        deadline: input.deadline
      }),
      cache: 'no-store'
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.project_create_http_error',
        'projects',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'uncertain' };
    }

    const parsed = createProjectResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.project_create_invalid_payload',
        'projects',
        parsed.error
      );
      return { status: 'uncertain' };
    }

    return {
      status: 'created',
      source: 'nest',
      projectId: parsed.data.project.id
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.project_create_unreachable', 'projects', error);
    // A direct write is safe only if the API never received the request.
    return { status: isConnectionNotEstablished(error) ? 'unavailable' : 'uncertain' };
  }
}

const upsertProposalDraftResponseSchema = z.object({
  status: z.literal('saved'),
  source: z.literal('nest'),
  organizationId: z.string(),
  proposalId: z.string().uuid(),
  versionNumber: z.number().int().positive().optional()
});

export type MarketplaceUpsertProposalDraftResult =
  | { status: 'saved'; source: 'nest'; proposalId: string }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'invalid' }
  | { status: 'disabled' };

/**
 * Prefers Nest `POST /v1/proposals`.
 */
export async function upsertProposalDraftViaMarketplaceApi(input: {
  opportunityId: string;
  title: string;
  summary: string;
  priceAmount: string;
  currency: string;
  deliveryTimeline: string;
  commercialTerms: string;
}): Promise<MarketplaceUpsertProposalDraftResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const opportunityId = input.opportunityId.trim();
  if (!opportunityId) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(`${baseUrl}/v1/proposals`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {})
      },
      body: JSON.stringify(input),
      cache: 'no-store'
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.proposal_upsert_http_error',
        'proposals',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = upsertProposalDraftResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError(
        'marketplace_api.proposal_upsert_invalid_payload',
        'proposals',
        parsed.error
      );
      return { status: 'unavailable' };
    }

    return {
      status: 'saved',
      source: 'nest',
      proposalId: parsed.data.proposalId
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.proposal_upsert_unreachable', 'proposals', error);
    return { status: 'unavailable' };
  }
}

export type MarketplaceSubmitProposalResult =
  | { status: 'submitted'; source: 'nest'; proposalId: string }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'invalid' }
  | { status: 'not_found' }
  | { status: 'disabled' };

/**
 * Prefers Nest `POST /v1/proposals/:id/submit`.
 */
export async function submitProposalViaMarketplaceApi(input: {
  proposalId: string;
}): Promise<MarketplaceSubmitProposalResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const proposalId = input.proposalId.trim();
  if (!proposalId) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/proposals/${encodeURIComponent(proposalId)}/submit`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {})
        },
        body: '{}',
        cache: 'no-store'
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.proposal_submit_http_error',
        'proposals',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    return { status: 'submitted', source: 'nest', proposalId };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.proposal_submit_unreachable', 'proposals', error);
    return { status: 'unavailable' };
  }
}

export type MarketplaceWithdrawProposalResult =
  | { status: 'withdrawn'; source: 'nest'; proposalId: string }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'invalid' }
  | { status: 'not_found' }
  | { status: 'disabled' };

/**
 * Prefers Nest `POST /v1/proposals/:id/withdraw`.
 */
export async function withdrawProposalViaMarketplaceApi(input: {
  proposalId: string;
}): Promise<MarketplaceWithdrawProposalResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const proposalId = input.proposalId.trim();
  if (!proposalId) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/proposals/${encodeURIComponent(proposalId)}/withdraw`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {})
        },
        body: '{}',
        cache: 'no-store'
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.proposal_withdraw_http_error',
        'proposals',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    return { status: 'withdrawn', source: 'nest', proposalId };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.proposal_withdraw_unreachable', 'proposals', error);
    return { status: 'unavailable' };
  }
}

export type MarketplaceRequirementWriteResult =
  | { status: 'created'; source: 'nest'; requirementId: string }
  | { status: 'updated'; source: 'nest'; requirementId: string }
  | { status: 'rejected'; source: 'nest'; requirementId: string }
  | { status: 'cancelled'; source: 'nest'; requirementId: string }
  | { status: 'requested'; source: 'nest'; requirementId: string }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'invalid' }
  | { status: 'not_found' }
  | { status: 'conflict' }
  | { status: 'disabled' };

async function postOpsRequirementMutation(
  path: string,
  body: Record<string, unknown> | undefined,
  successStatuses: Array<MarketplaceRequirementWriteResult['status']>,
  logKey: string
): Promise<MarketplaceRequirementWriteResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {})
      },
      body: JSON.stringify(body ?? {}),
      cache: 'no-store'
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 409) {
      return { status: 'conflict' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        `marketplace_api.${logKey}_http_error`,
        'admin',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const payload = await response.json() as {
      status?: string;
      requirementId?: string;
      source?: string;
    };
    if (
      !payload.status
      || !successStatuses.includes(payload.status as MarketplaceRequirementWriteResult['status'])
      || typeof payload.requirementId !== 'string'
      || payload.source !== 'nest'
    ) {
      logServerError(
        `marketplace_api.${logKey}_invalid_payload`,
        'admin',
        new Error('Unexpected requirement mutation payload')
      );
      return { status: 'unavailable' };
    }

    return {
      status: payload.status,
      source: 'nest',
      requirementId: payload.requirementId
    } as MarketplaceRequirementWriteResult;
  } catch (error) {
    logMarketplaceUnreachable(`marketplace_api.${logKey}_unreachable`, 'admin', error);
    return { status: 'unavailable' };
  }
}

/** Prefers Nest `POST /v1/ops/requirements`. */
export async function createRequirementViaMarketplaceApi(input: {
  projectId: string;
  title: string;
  description?: string;
  categorySlug?: string | null;
  priority?: string;
  reason: string;
}): Promise<MarketplaceRequirementWriteResult> {
  const projectId = input.projectId.trim();
  if (!projectId) {
    return { status: 'invalid' };
  }
  return postOpsRequirementMutation(
    '/v1/ops/requirements',
    {
      projectId,
      title: input.title,
      description: input.description,
      categorySlug: input.categorySlug,
      priority: input.priority,
      reason: input.reason
    },
    ['created'],
    'ops_requirement_create'
  );
}

/** Prefers Nest `POST /v1/ops/requirements/:id/update`. */
export async function updateRequirementViaMarketplaceApi(input: {
  requirementId: string;
  title: string;
  description?: string;
  categorySlug?: string | null;
  priority?: string;
  reason: string;
}): Promise<MarketplaceRequirementWriteResult> {
  const requirementId = input.requirementId.trim();
  if (!requirementId) {
    return { status: 'invalid' };
  }
  return postOpsRequirementMutation(
    `/v1/ops/requirements/${encodeURIComponent(requirementId)}/update`,
    {
      title: input.title,
      description: input.description,
      categorySlug: input.categorySlug,
      priority: input.priority,
      reason: input.reason
    },
    ['updated'],
    'ops_requirement_update'
  );
}

/** Prefers Nest `POST /v1/ops/requirements/:id/reject`. */
export async function rejectRequirementViaMarketplaceApi(input: {
  requirementId: string;
}): Promise<MarketplaceRequirementWriteResult> {
  const requirementId = input.requirementId.trim();
  if (!requirementId) {
    return { status: 'invalid' };
  }
  return postOpsRequirementMutation(
    `/v1/ops/requirements/${encodeURIComponent(requirementId)}/reject`,
    {},
    ['rejected'],
    'ops_requirement_reject'
  );
}

/** Prefers Nest `POST /v1/ops/requirements/:id/cancel`. */
export async function cancelRequirementViaMarketplaceApi(input: {
  requirementId: string;
}): Promise<MarketplaceRequirementWriteResult> {
  const requirementId = input.requirementId.trim();
  if (!requirementId) {
    return { status: 'invalid' };
  }
  return postOpsRequirementMutation(
    `/v1/ops/requirements/${encodeURIComponent(requirementId)}/cancel`,
    {},
    ['cancelled'],
    'ops_requirement_cancel'
  );
}

/** Prefers Nest `POST /v1/ops/requirements/:id/clarify`. */
export async function clarifyRequirementViaMarketplaceApi(input: {
  requirementId: string;
  question: string;
}): Promise<MarketplaceRequirementWriteResult> {
  const requirementId = input.requirementId.trim();
  if (!requirementId) {
    return { status: 'invalid' };
  }
  return postOpsRequirementMutation(
    `/v1/ops/requirements/${encodeURIComponent(requirementId)}/clarify`,
    { question: input.question },
    ['requested'],
    'ops_requirement_clarify'
  );
}

export type MarketplaceProviderNegotiationPostResult =
  | { status: 'posted'; source: 'nest'; proposalId: string; threadId: string; messageId: string }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'invalid' }
  | { status: 'not_found' }
  | { status: 'disabled' };

/** Prefers Nest `POST /v1/proposals/:id/negotiation/messages`. */
export async function postProviderNegotiationViaMarketplaceApi(input: {
  proposalId: string;
  threadId: string;
  body: string;
}): Promise<MarketplaceProviderNegotiationPostResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const proposalId = input.proposalId.trim();
  const threadId = input.threadId.trim();
  const body = input.body.trim();
  if (!proposalId || !threadId || body.length < 1) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/proposals/${encodeURIComponent(proposalId)}/negotiation/messages`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {})
        },
        body: JSON.stringify({ threadId, body }),
        cache: 'no-store'
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.provider_negotiation_post_http_error',
        'proposals',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const payload = await response.json() as {
      status?: string;
      source?: string;
      proposalId?: string;
      threadId?: string;
      messageId?: string;
    };
    if (
      payload.status !== 'posted'
      || payload.source !== 'nest'
      || typeof payload.proposalId !== 'string'
      || typeof payload.threadId !== 'string'
      || typeof payload.messageId !== 'string'
    ) {
      return { status: 'unavailable' };
    }

    return {
      status: 'posted',
      source: 'nest',
      proposalId: payload.proposalId,
      threadId: payload.threadId,
      messageId: payload.messageId
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.provider_negotiation_post_unreachable', 'proposals', error);
    return { status: 'unavailable' };
  }
}

const customerNegotiationRowSchema = z.object({
  threadId: z.string().uuid(),
  status: z.string(),
  proposalId: z.string().uuid(),
  projectName: z.string(),
  providerName: z.string(),
  updatedAt: z.string()
});

const customerNegotiationsListSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  organizationId: z.string(),
  rows: z.array(customerNegotiationRowSchema)
});

export type MarketplaceCustomerNegotiationsResult =
  | {
    status: 'ok';
    source: 'nest';
    organizationId: string;
    rows: z.infer<typeof customerNegotiationRowSchema>[];
  }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'disabled' };

/** Prefers Nest `GET /v1/negotiations`. */
export async function listCustomerNegotiationsViaMarketplaceApi(input?: {
  limit?: number;
}): Promise<MarketplaceCustomerNegotiationsResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const limit = Math.min(Math.max(input?.limit ?? 50, 1), 100);
    const response = await fetch(`${baseUrl}/v1/negotiations?limit=${limit}`, {
      method: 'GET',
      headers: cookie ? { cookie } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000)
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.negotiations_http_error',
        'customer',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = customerNegotiationsListSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError('marketplace_api.negotiations_invalid_payload', 'customer', parsed.error);
      return { status: 'unavailable' };
    }

    return {
      status: 'ok',
      source: 'nest',
      organizationId: parsed.data.organizationId,
      rows: parsed.data.rows
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.negotiations_unreachable', 'customer', error);
    return { status: 'unavailable' };
  }
}

const customerAgreementRowSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  status: z.string(),
  versionNumber: z.number().int(),
  providerPartyName: z.string(),
  customerPartyName: z.string(),
  intermediaryDisclosure: z.string(),
  commercialTerms: z.string(),
  scopeSummary: z.string(),
  recordedAt: z.string().nullable(),
  projectName: z.string(),
  proposalId: z.string().uuid()
});

const customerAgreementsListSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  organizationId: z.string(),
  rows: z.array(customerAgreementRowSchema)
});

export type MarketplaceCustomerAgreementsResult =
  | {
    status: 'ok';
    source: 'nest';
    organizationId: string;
    rows: z.infer<typeof customerAgreementRowSchema>[];
  }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'disabled' };

const customerNegotiationDetailSchema = z.object({
  status: z.literal('ok'),
  source: z.literal('nest'),
  organizationId: z.string(),
  thread: z.object({
    id: z.string().uuid(),
    status: z.string(),
    proposalId: z.string().uuid(),
    projectName: z.string(),
    providerName: z.string(),
    updatedAt: z.string()
  }),
  messages: z.array(z.object({
    id: z.string().uuid(),
    authorKind: z.string(),
    body: z.string(),
    createdAt: z.string()
  }))
});

export type MarketplaceCustomerNegotiationDetailResult =
  | z.infer<typeof customerNegotiationDetailSchema>
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'not_found' }
  | { status: 'disabled' };

export type MarketplaceCustomerNegotiationPostResult =
  | { status: 'posted'; source: 'nest'; threadId: string; messageId: string }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'invalid' }
  | { status: 'not_found' }
  | { status: 'disabled' };

/** Prefers Nest `POST /v1/negotiations/:threadId/messages`. */
export async function postCustomerNegotiationViaMarketplaceApi(input: {
  threadId: string;
  body: string;
}): Promise<MarketplaceCustomerNegotiationPostResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const threadId = input.threadId.trim();
  const body = input.body.trim();
  if (!threadId || body.length < 1) {
    return { status: 'invalid' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(
      `${baseUrl}/v1/negotiations/${encodeURIComponent(threadId)}/messages`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {})
        },
        body: JSON.stringify({ body }),
        cache: 'no-store'
      }
    );

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.customer_negotiation_post_http_error',
        'customer',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const payload = await response.json() as {
      status?: string;
      source?: string;
      threadId?: string;
      messageId?: string;
    };
    if (
      payload.status !== 'posted'
      || payload.source !== 'nest'
      || typeof payload.threadId !== 'string'
      || typeof payload.messageId !== 'string'
    ) {
      return { status: 'unavailable' };
    }

    return {
      status: 'posted',
      source: 'nest',
      threadId: payload.threadId,
      messageId: payload.messageId
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.customer_negotiation_post_unreachable', 'customer', error);
    return { status: 'unavailable' };
  }
}

/** Prefers Nest `GET /v1/negotiations/:threadId`. */
export async function getCustomerNegotiationViaMarketplaceApi(
  threadId: string
): Promise<MarketplaceCustomerNegotiationDetailResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  const id = threadId.trim();
  if (!id) {
    return { status: 'not_found' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(`${baseUrl}/v1/negotiations/${encodeURIComponent(id)}`, {
      method: 'GET',
      headers: cookie ? { cookie } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000)
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.negotiation_detail_http_error',
        'customer',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = customerNegotiationDetailSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError('marketplace_api.negotiation_detail_invalid_payload', 'customer', parsed.error);
      return { status: 'unavailable' };
    }

    return parsed.data;
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.negotiation_detail_unreachable', 'customer', error);
    return { status: 'unavailable' };
  }
}

/** Prefers Nest `GET /v1/agreements`. */
export async function listCustomerAgreementsViaMarketplaceApi(input?: {
  limit?: number;
}): Promise<MarketplaceCustomerAgreementsResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const limit = Math.min(Math.max(input?.limit ?? 50, 1), 100);
    const response = await fetch(`${baseUrl}/v1/agreements?limit=${limit}`, {
      method: 'GET',
      headers: cookie ? { cookie } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000)
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.agreements_http_error',
        'customer',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const parsed = customerAgreementsListSchema.safeParse(await response.json());
    if (!parsed.success) {
      logServerError('marketplace_api.agreements_invalid_payload', 'customer', parsed.error);
      return { status: 'unavailable' };
    }

    return {
      status: 'ok',
      source: 'nest',
      organizationId: parsed.data.organizationId,
      rows: parsed.data.rows
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.agreements_unreachable', 'customer', error);
    return { status: 'unavailable' };
  }
}

export type MarketplaceProviderProfileSaveResult =
  | { status: 'saved'; source: 'nest'; profileCompleteness?: number }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'invalid' }
  | { status: 'disabled' };

/**
 * Prefers Nest `POST /v1/provider/profile`.
 */
export async function saveProviderProfileViaMarketplaceApi(input: {
  summary: string;
  serviceArea: string;
  categorySlugs: string[];
  capabilities: string[];
  providerTypeSlug?: string;
  legalName?: string;
  websiteUrl?: string;
  hqCountry?: string;
  hqCity?: string;
  yearEstablished?: number | null;
  employeeBand?: string;
}): Promise<MarketplaceProviderProfileSaveResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(`${baseUrl}/v1/provider/profile`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {})
      },
      body: JSON.stringify(input),
      cache: 'no-store'
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 400) {
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.provider_profile_save_http_error',
        'provider',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const payload = await response.json() as { profileCompleteness?: number };
    return {
      status: 'saved',
      source: 'nest',
      profileCompleteness: payload.profileCompleteness
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.provider_profile_save_unreachable', 'provider', error);
    return { status: 'unavailable' };
  }
}

export type MarketplaceProviderProfileTransitionResult =
  | {
      status: 'updated';
      source: 'nest';
      nextStatus: string;
      matchCount: number;
      withdrawnProposalCount: number;
      withdrawnMatchCount: number;
    }
  | { status: 'unavailable' }
  | { status: 'forbidden' }
  | { status: 'invalid' }
  | { status: 'not_found' }
  | { status: 'incomplete' }
  | { status: 'disabled' };

/**
 * Prefers Nest `POST /v1/provider/profile/transition`.
 */
export async function transitionProviderProfileViaMarketplaceApi(input: {
  status: string;
}): Promise<MarketplaceProviderProfileTransitionResult> {
  const baseUrl = readMarketplaceApiBaseUrl(process.env);
  if (!baseUrl) {
    return { status: 'disabled' };
  }

  try {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const response = await fetch(`${baseUrl}/v1/provider/profile/transition`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {})
      },
      body: JSON.stringify({ status: input.status }),
      cache: 'no-store'
    });

    if (response.status === 401 || response.status === 403) {
      return { status: 'forbidden' };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 400) {
      const bodyText = await response.text();
      if (/complete profile/i.test(bodyText)) {
        return { status: 'incomplete' };
      }
      return { status: 'invalid' };
    }
    if (!response.ok) {
      logServerError(
        'marketplace_api.provider_profile_transition_http_error',
        'provider',
        new Error(`HTTP ${response.status}`)
      );
      return { status: 'unavailable' };
    }

    const payload = await response.json() as {
      nextStatus?: string;
      matchCount?: number;
      withdrawnProposalCount?: number;
      withdrawnMatchCount?: number;
    };
    return {
      status: 'updated',
      source: 'nest',
      nextStatus: payload.nextStatus ?? input.status,
      matchCount: payload.matchCount ?? 0,
      withdrawnProposalCount: payload.withdrawnProposalCount ?? 0,
      withdrawnMatchCount: payload.withdrawnMatchCount ?? 0
    };
  } catch (error) {
    logMarketplaceUnreachable('marketplace_api.provider_profile_transition_unreachable', 'provider', error);
    return { status: 'unavailable' };
  }
}
