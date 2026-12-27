import { randomUUID } from 'node:crypto';
import { and, count, desc, eq, gt, inArray } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { requestDraftListResponseSchema, savedRequestDraftSchema } from '@blinkera/contracts/requests';
import { getDatabase } from '@blinkera/database';
import { createOrganizationDraft, listOrganizationDrafts } from '@blinkera/database/access';
import { categories, requestDraftCapabilities, requestDraftEvents, requestDrafts } from '@blinkera/database/schema';
import { categoryCatalog, getCategorySlug } from '@blinkera/domain/categories';
import { buildRequirementDraft, requirementDraftSchema } from '@blinkera/domain/requirements';
import { getAuth } from '@/lib/server/auth';
import {
  draftSessionCookieName,
  getDraftSession,
  getOrCreateDraftSession
} from '@/lib/server/draft-session';
import { logServerError } from '@/lib/server/logger';

export const runtime = 'nodejs';
const maxRequestBytes = 8_192;
const maxDraftsPerPage = 50;

type Database = ReturnType<typeof getDatabase>;

function attachSessionCookie(response: NextResponse, token: string): NextResponse {
  response.cookies.set(draftSessionCookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 30 * 24 * 60 * 60
  });
  return response;
}

function databaseUnavailable(requestId: string, error: unknown): NextResponse {
  logServerError('request_drafts.database_unavailable', requestId, error);
  return NextResponse.json(
    { error: 'Your drafts are temporarily unavailable. Please try again in a moment.', requestId },
    { status: 503 }
  );
}

function authMisconfigured(requestId: string): NextResponse {
  return NextResponse.json(
    { error: 'Account access is temporarily unavailable. Please try again later.', requestId },
    { status: 503 }
  );
}

async function resolveDraftActor(request: NextRequest, requestId: string) {
  const authEnvironment = readAuthEnvironment(process.env);
  if (authEnvironment.status === 'invalid') {
    return { kind: 'response' as const, response: authMisconfigured(requestId) };
  }
  if (authEnvironment.status === 'disabled') {
    return { kind: 'anonymous' as const };
  }

  try {
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session) {
      return { kind: 'anonymous' as const };
    }
    if (!session.user.emailVerified) {
      return {
        kind: 'response' as const,
        response: NextResponse.json(
          { error: 'Verify your email before using organization drafts.', requestId },
          { status: 403 }
        )
      };
    }
    if (!session.session.activeOrganizationId) {
      return {
        kind: 'response' as const,
        response: NextResponse.json(
          { error: 'Create or select an organization before saving a request draft.', requestId },
          { status: 409 }
        )
      };
    }

    return {
      kind: 'organization' as const,
      userId: session.user.id,
      organizationId: session.session.activeOrganizationId
    };
  } catch (error) {
    return { kind: 'response' as const, response: databaseUnavailable(requestId, error) };
  }
}

async function capabilityMap(db: Database, requestIds: string[]) {
  const capabilityRows = requestIds.length > 0
    ? await db
      .select({
        requestDraftId: requestDraftCapabilities.requestDraftId,
        capability: requestDraftCapabilities.capability
      })
      .from(requestDraftCapabilities)
      .where(inArray(requestDraftCapabilities.requestDraftId, requestIds))
    : [];
  const capabilitiesByRequest = new Map<string, string[]>();

  for (const row of capabilityRows) {
    const current = capabilitiesByRequest.get(row.requestDraftId) ?? [];
    current.push(row.capability);
    capabilitiesByRequest.set(row.requestDraftId, current);
  }

  return capabilitiesByRequest;
}

export async function GET(request: NextRequest) {
  const requestId = randomUUID();
  let db: Database;

  try {
    db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  } catch (error) {
    return databaseUnavailable(requestId, error);
  }

  try {
    const actor = await resolveDraftActor(request, requestId);
    if (actor.kind === 'response') {
      return actor.response;
    }

    if (actor.kind === 'organization') {
      const listed = await listOrganizationDrafts(db, {
        userId: actor.userId,
        organizationId: actor.organizationId,
        limit: maxDraftsPerPage
      });
      if (listed.status === 'forbidden') {
        return NextResponse.json(
          { error: 'You do not have access to drafts for the active organization.', requestId },
          { status: 403 }
        );
      }

      const capabilitiesByRequest = await capabilityMap(db, listed.rows.map((row) => row.id));
      return NextResponse.json(requestDraftListResponseSchema.parse({
        drafts: listed.rows.map((row) => ({
          id: row.id,
          category: row.category,
          customerObjective: row.customerObjective,
          businessContext: row.businessContext,
          budgetRange: row.budgetRange,
          timeline: row.timeline,
          requiredCapabilities: capabilitiesByRequest.get(row.id) ?? [],
          status: row.status,
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString()
        })),
        hasMore: listed.rows.length === maxDraftsPerPage,
        scope: 'organization'
      }));
    }

    const session = await getDraftSession(
      db,
      request.cookies.get(draftSessionCookieName)?.value
    );
    if (!session) {
      return NextResponse.json(requestDraftListResponseSchema.parse({
        drafts: [],
        hasMore: false,
        scope: 'browser'
      }));
    }

    const rows = await db
      .select({
        id: requestDrafts.id,
        category: categories.label,
        customerObjective: requestDrafts.customerObjective,
        businessContext: requestDrafts.businessContext,
        budgetRange: requestDrafts.budgetRange,
        timeline: requestDrafts.timeline,
        status: requestDrafts.status,
        createdAt: requestDrafts.createdAt,
        updatedAt: requestDrafts.updatedAt
      })
      .from(requestDrafts)
      .innerJoin(categories, eq(categories.slug, requestDrafts.categorySlug))
      .where(eq(requestDrafts.ownerSessionId, session.id))
      .orderBy(desc(requestDrafts.createdAt))
      .limit(maxDraftsPerPage);
    const capabilitiesByRequest = await capabilityMap(db, rows.map((row) => row.id));
    const body = requestDraftListResponseSchema.parse({
      drafts: rows.map((row) => ({
        id: row.id,
        category: row.category,
        customerObjective: row.customerObjective,
        businessContext: row.businessContext,
        budgetRange: row.budgetRange,
        timeline: row.timeline,
        requiredCapabilities: capabilitiesByRequest.get(row.id) ?? [],
        status: row.status,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString()
      })),
      hasMore: rows.length === maxDraftsPerPage,
      scope: 'browser'
    });
    const response = NextResponse.json(body);

    if (session.isNew) {
      attachSessionCookie(response, session.token);
    }
    return response;
  } catch (error) {
    logServerError('request_drafts.list_failed', requestId, error);
    return NextResponse.json(
      { error: 'Your request drafts could not be loaded. Please try again.', requestId },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const requestId = randomUUID();
  const contentLength = Number(request.headers.get('content-length') ?? '0');

  if (contentLength > maxRequestBytes) {
    return NextResponse.json({ error: 'The request is too large.' }, { status: 413 });
  }
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return NextResponse.json({ error: 'Content-Type must be application/json.' }, { status: 415 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'The request body must be valid JSON.' }, { status: 400 });
  }

  const parsedInput = requirementDraftSchema.safeParse(body);
  if (!parsedInput.success) {
    return NextResponse.json({
      error: 'Check the request details and try again.',
      issues: parsedInput.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    }, { status: 422 });
  }

  let db: Database;
  try {
    db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  } catch (error) {
    return databaseUnavailable(requestId, error);
  }

  try {
    const actor = await resolveDraftActor(request, requestId);
    if (actor.kind === 'response') {
      return actor.response;
    }

    const draft = buildRequirementDraft(parsedInput.data);
    const categorySlug = getCategorySlug(draft.category);
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);

    if (actor.kind === 'organization') {
      const [recentDraftCount] = await db
        .select({ value: count() })
        .from(requestDrafts)
        .where(and(
          eq(requestDrafts.organizationId, actor.organizationId),
          eq(requestDrafts.createdByUserId, actor.userId),
          gt(requestDrafts.createdAt, tenMinutesAgo)
        ));
      if (recentDraftCount.value >= 20) {
        return NextResponse.json(
          { error: 'Too many drafts were created recently. Please wait a few minutes.' },
          { status: 429, headers: { 'Retry-After': '600' } }
        );
      }

      const created = await createOrganizationDraft(db, {
        userId: actor.userId,
        organizationId: actor.organizationId,
        categorySlug,
        customerObjective: draft.customerObjective,
        businessContext: draft.businessContext,
        budgetRange: draft.budgetRange,
        timeline: draft.timeline,
        capabilities: draft.requiredCapabilities
      });
      if (created.status === 'forbidden') {
        return NextResponse.json(
          { error: 'You do not have access to create drafts for the active organization.', requestId },
          { status: 403 }
        );
      }

      return NextResponse.json({
        draft: savedRequestDraftSchema.parse({
          id: created.draft.id,
          category: categoryCatalog.find((item) => item.slug === categorySlug)?.label ?? draft.category,
          customerObjective: created.draft.customerObjective,
          businessContext: created.draft.businessContext,
          budgetRange: created.draft.budgetRange,
          timeline: created.draft.timeline,
          requiredCapabilities: draft.requiredCapabilities,
          status: created.draft.status,
          createdAt: created.draft.createdAt.toISOString(),
          updatedAt: created.draft.updatedAt.toISOString(),
          openQuestions: draft.openQuestions
        })
      }, { status: 201 });
    }

    const session = await getOrCreateDraftSession(
      db,
      request.cookies.get(draftSessionCookieName)?.value
    );
    const [recentDraftCount] = await db
      .select({ value: count() })
      .from(requestDrafts)
      .where(and(
        eq(requestDrafts.ownerSessionId, session.id),
        gt(requestDrafts.createdAt, tenMinutesAgo)
      ));

    if (recentDraftCount.value >= 20) {
      return NextResponse.json(
        { error: 'Too many drafts were created recently. Please wait a few minutes.' },
        { status: 429, headers: { 'Retry-After': '600' } }
      );
    }

    const savedDraft = await db.transaction(async (transaction) => {
      const [created] = await transaction
        .insert(requestDrafts)
        .values({
          ownerSessionId: session.id,
          categorySlug,
          customerObjective: draft.customerObjective,
          businessContext: draft.businessContext,
          budgetRange: draft.budgetRange,
          timeline: draft.timeline
        })
        .returning();

      if (draft.requiredCapabilities.length > 0) {
        await transaction
          .insert(requestDraftCapabilities)
          .values(draft.requiredCapabilities.map((capability) => ({
            requestDraftId: created.id,
            capability
          })));
      }

      await transaction.insert(requestDraftEvents).values({
        requestDraftId: created.id,
        actorSessionId: session.id,
        eventType: 'created'
      });

      return created;
    });

    const responseBody = savedRequestDraftSchema.parse({
      id: savedDraft.id,
      category: categoryCatalog.find((item) => item.slug === categorySlug)?.label ?? draft.category,
      customerObjective: savedDraft.customerObjective,
      businessContext: savedDraft.businessContext,
      budgetRange: savedDraft.budgetRange,
      timeline: savedDraft.timeline,
      requiredCapabilities: draft.requiredCapabilities,
      status: savedDraft.status,
      createdAt: savedDraft.createdAt.toISOString(),
      updatedAt: savedDraft.updatedAt.toISOString(),
      openQuestions: draft.openQuestions
    });
    const response = NextResponse.json({ draft: responseBody }, { status: 201 });

    if (session.isNew) {
      attachSessionCookie(response, session.token);
    }
    return response;
  } catch (error) {
    logServerError('request_drafts.create_failed', requestId, error);
    return NextResponse.json(
      { error: 'The draft could not be saved. Please try again.', requestId },
      { status: 500 }
    );
  }
}
