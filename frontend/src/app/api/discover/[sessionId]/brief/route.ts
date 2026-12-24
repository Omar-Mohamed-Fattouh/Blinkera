import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  getConversationalDiscoverySession,
  mutateDiscoveryBrief
} from '@blinkera/database/ai-discovery';
import {
  isValidBriefFieldPath,
  type BriefMutationAction
} from '@blinkera/domain/conversational-discovery';
import {
  buildQuestionContext,
  generateBusinessInsights
} from '@blinkera/domain/discovery-intelligence';
import { checkDiscoveryRateLimit } from '@/lib/server/discovery-rate-limit';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { isBuyerDiscoveryAllowed } from '@/lib/server/workspace-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const briefMutationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('edit'),
    section: z.string().min(2).max(40),
    field: z.string().min(2).max(40),
    value: z.string().min(1).max(20_000)
  }),
  z.object({
    action: z.literal('confirm'),
    section: z.string().min(2).max(40),
    field: z.string().min(2).max(40),
    value: z.string().max(20_000).optional()
  }),
  z.object({
    action: z.literal('reject'),
    section: z.string().min(2).max(40),
    field: z.string().min(2).max(40),
    reason: z.string().max(400).optional()
  }),
  z.object({
    action: z.literal('resolve_contradiction'),
    contradictionId: z.string().min(2).max(80),
    resolution: z.enum(['keep_previous', 'accept_incoming', 'custom']),
    customValue: z.string().max(20_000).optional()
  }),
  z.object({
    action: z.literal('edit_dynamic'),
    attributeKey: z.string().min(2).max(64),
    value: z.string().min(1).max(4000)
  }),
  z.object({
    action: z.literal('confirm_dynamic'),
    attributeKey: z.string().min(2).max(64)
  }),
  z.object({
    action: z.literal('reject_dynamic'),
    attributeKey: z.string().min(2).max(64)
  })
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await context.params;
  if (!z.uuid().safeParse(sessionId).success) {
    return NextResponse.json({ error: 'Invalid discovery session id.' }, { status: 400 });
  }

  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!(await isBuyerDiscoveryAllowed(access.userId))) {
    return NextResponse.json({ error: 'Buyer workspace required.' }, { status: 403 });
  }

  const limit = checkDiscoveryRateLimit({
    key: `brief:${access.userId}`,
    maxRequests: 60,
    windowMs: 60_000
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many brief updates. Please pause a moment and retry.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  let body: z.infer<typeof briefMutationSchema>;
  let expectedUpdatedAt: string | undefined;
  try {
    const raw = await request.json() as Record<string, unknown>;
    if (typeof raw.expectedUpdatedAt === 'string' && !Number.isNaN(Date.parse(raw.expectedUpdatedAt))) {
      expectedUpdatedAt = raw.expectedUpdatedAt;
    }
    const normalized = { action: 'edit', ...raw };
    const checked = briefMutationSchema.safeParse(normalized);
    if (!checked.success) {
      return NextResponse.json({ error: 'Invalid brief update payload.' }, { status: 400 });
    }
    body = checked.data;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  let mutation: BriefMutationAction;
  if (body.action === 'edit' || body.action === 'confirm' || body.action === 'reject') {
    if (!isValidBriefFieldPath(body.section, body.field)) {
      return NextResponse.json({ error: 'Unknown brief field.' }, { status: 400 });
    }
    if (body.action === 'edit') {
      mutation = { action: 'edit', section: body.section, field: body.field, value: body.value };
    } else if (body.action === 'confirm') {
      mutation = body.value?.trim()
        ? { action: 'edit', section: body.section, field: body.field, value: body.value }
        : { action: 'confirm', section: body.section, field: body.field };
    } else {
      mutation = { action: 'reject', section: body.section, field: body.field, reason: body.reason };
    }
  } else if (body.action === 'resolve_contradiction') {
    mutation = {
      action: 'resolve_contradiction',
      contradictionId: body.contradictionId,
      resolution: body.resolution,
      customValue: body.customValue
    };
  } else if (body.action === 'edit_dynamic') {
    mutation = { action: 'edit_dynamic', attributeKey: body.attributeKey, value: body.value };
  } else if (body.action === 'confirm_dynamic') {
    mutation = { action: 'confirm_dynamic', attributeKey: body.attributeKey };
  } else {
    mutation = { action: 'reject_dynamic', attributeKey: body.attributeKey };
  }

  try {
    const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const updated = await mutateDiscoveryBrief(db, {
      sessionId,
      userId: access.userId,
      mutation,
      expectedUpdatedAt
    });

    if (updated.status === 'not_found') {
      return NextResponse.json({ error: 'Discovery session not found.' }, { status: 404 });
    }
    if (updated.status === 'conflict') {
      return NextResponse.json(
        { error: 'Another update modified this session at the same time. Please retry.' },
        { status: 409 }
      );
    }
    if (updated.status === 'invalid') {
      return NextResponse.json({ error: updated.reason }, { status: 400 });
    }

    const refreshed = await getConversationalDiscoverySession(db, {
      sessionId,
      userId: access.userId
    });
    const locale = refreshed.status === 'ok' ? (refreshed.session.locale || 'en') : 'en';
    const insights = generateBusinessInsights(updated.brief, updated.metrics, locale);
    const questionContext = buildQuestionContext(updated.brief, updated.metrics, locale);

    return NextResponse.json({
      ok: true,
      brief: updated.brief,
      metrics: updated.metrics,
      insights,
      questionContext,
      messages: refreshed.status === 'ok' ? refreshed.messages : []
    });
  } catch (error) {
    logServerError('discovery.brief_patch_failed', 'customer', error);
    return NextResponse.json({ error: 'Could not update business brief.' }, { status: 500 });
  }
}
