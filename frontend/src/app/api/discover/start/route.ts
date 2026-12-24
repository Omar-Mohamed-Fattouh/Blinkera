import { NextResponse } from 'next/server';
import { z } from 'zod';
import { buildWelcomeDiscoveryMessage } from '@blinkera/ai/conversational-discovery';
import { runAiWorkflow } from '@blinkera/ai/orchestrator';
import type { AiUsageRecord } from '@blinkera/ai/usage';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import type { AiUsageRecordInput } from '@blinkera/database/analysis';
import {
  createConversationalDiscoverySession,
  getConversationalDiscoverySession
} from '@blinkera/database/ai-discovery';
import { createEmptyLiveBusinessBrief } from '@blinkera/domain/conversational-discovery';
import { checkDiscoveryRateLimit } from '@/lib/server/discovery-rate-limit';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { isBuyerDiscoveryAllowed } from '@/lib/server/workspace-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const startBodySchema = z.object({
  message: z.string().trim().min(1).max(100_000),
  locale: z.enum(['en', 'ar']).default('en')
});

function toUsageInputs(entries: AiUsageRecord[]): AiUsageRecordInput[] {
  return entries.map((entry) => ({
    provider: entry.provider,
    model: entry.model,
    promptVersion: entry.promptVersion,
    requestType: entry.requestType,
    inputTokens: entry.inputTokens,
    outputTokens: entry.outputTokens,
    estimatedCostUsd: entry.estimatedCostUsd,
    durationMs: entry.durationMs,
    success: entry.success,
    errorCode: entry.errorCode,
    organizationId: entry.organizationId,
    projectId: entry.projectId,
    createdAt: entry.createdAt
  }));
}

export async function POST(request: Request) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!(await isBuyerDiscoveryAllowed(access.userId))) {
    return NextResponse.json({ error: 'Buyer workspace required.' }, { status: 403 });
  }

  const limit = checkDiscoveryRateLimit({
    key: `discover-start:${access.userId}`,
    maxRequests: 15,
    windowMs: 60_000
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  let parsedBody: z.infer<typeof startBodySchema>;
  try {
    const raw = await request.json();
    const res = startBodySchema.safeParse(raw);
    if (!res.success) {
      return NextResponse.json({ error: 'Please enter a message to start.' }, { status: 400 });
    }
    parsedBody = res.data;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  try {
    const { message: idea, locale } = parsedBody;
    const activeOrg = await readActiveOrganization();
    const organizationId = activeOrg.status === 'ready' ? activeOrg.organizationId : null;
    const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);

    const welcomeContent = buildWelcomeDiscoveryMessage(locale);
    const emptyBrief = createEmptyLiveBusinessBrief(idea.slice(0, 120));
    const usageEntries: AiUsageRecord[] = [];
    const usage = {
      async record(entry: AiUsageRecord) {
        usageEntries.push(entry);
      }
    };

    const turn = await runAiWorkflow(
      'business_discovery_chat',
      {
        locale,
        currentBrief: emptyBrief,
        messages: [{ role: 'assistant' as const, content: welcomeContent }],
        latestUserMessage: idea
      },
      { organizationId, usage }
    );

    const created = await createConversationalDiscoverySession(db, {
      userId: access.userId,
      organizationId,
      locale,
      ideaText: idea,
      initialBrief: turn.brief,
      initialMessages: [
        {
          role: 'assistant',
          content: welcomeContent,
          metadata: { kind: 'welcome' },
          adapter: 'deterministic_dev',
          promptVersion: turn.promptVersion
        },
        {
          role: 'user',
          content: idea
        },
        {
          role: 'assistant',
          content: turn.reply,
          metadata: {
            followUpChips: turn.followUpChips,
            questionContext: turn.questionContext,
            changedFields: turn.changedFields,
            recommendedAction: turn.recommendedAction,
            fallbackReason: turn.fallbackReason,
            aiError: turn.aiError
          },
          adapter: turn.adapter,
          promptVersion: turn.promptVersion
        }
      ],
      adapter: turn.adapter,
      promptVersion: turn.promptVersion,
      usageRecords: toUsageInputs(usageEntries)
    });

    const loaded = await getConversationalDiscoverySession(db, {
      sessionId: created.session.id,
      userId: access.userId
    });

    return NextResponse.json({
      ok: true,
      sessionId: created.session.id,
      title: turn.brief.title || idea.slice(0, 80),
      adapter: turn.adapter,
      reply: turn.reply,
      brief: turn.brief,
      metrics: turn.metrics,
      messages: loaded.status === 'ok' ? loaded.messages : []
    });
  } catch (error) {
    logServerError('discovery.api_start_failed', 'customer', error);
    return NextResponse.json(
      { error: 'Could not start discovery conversation. Please try again.' },
      { status: 500 }
    );
  }
}
