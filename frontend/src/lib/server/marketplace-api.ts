import 'server-only';
import { headers } from 'next/headers';
import { z } from 'zod';
import { readMarketplaceApiBaseUrl } from '@blinkera/config/env';
import { logServerError } from '@/lib/server/logger';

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
      cache: 'no-store'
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
    logServerError('marketplace_api.projects_unreachable', 'projects', error);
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
      cache: 'no-store'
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
    logServerError('marketplace_api.opportunities_unreachable', 'opportunities', error);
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
      cache: 'no-store'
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
    logServerError('marketplace_api.ops_opportunities_unreachable', 'admin', error);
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
      cache: 'no-store'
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
    logServerError('marketplace_api.ops_proposals_unreachable', 'admin', error);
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
      cache: 'no-store'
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
    logServerError('marketplace_api.proposals_unreachable', 'proposals', error);
    return { status: 'unavailable' };
  }
}
