import { NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { attachmentContentMatches, resolveDiscoveryUploadMime } from '@blinkera/domain/attachment-storage';
import { aiDiscoveryDocuments } from '@blinkera/database/schema';
import { readBoundedUploadRequest, removeStoredAttachment, UploadRequestTooLargeError } from '@/lib/server/upload-request';
import { extractDocumentText } from '@blinkera/ai/multimodal';
import { runAiWorkflow } from '@blinkera/ai/orchestrator';
import type { AiUsageRecord } from '@blinkera/ai/usage';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import type { AiUsageRecordInput } from '@blinkera/database/analysis';
import {
  appendConversationalDiscoveryTurn,
  getConversationalDiscoverySession,
  replaceLatestDiscoveryTurn
} from '@blinkera/database/ai-discovery';
import { listAiMemoryItems, uploadDiscoveryDocument } from '@blinkera/database/ai-platform';
import { checkDiscoveryRateLimit } from '@/lib/server/discovery-rate-limit';
import { createLocalAttachmentStore } from '@/lib/server/local-attachment-store';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { isBuyerDiscoveryAllowed } from '@/lib/server/workspace-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_DISCOVERY_REQUEST_BYTES = MAX_ATTACHMENT_BYTES + 1024 * 1024;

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

export async function POST(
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
    key: `chat:${access.userId}`,
    maxRequests: 25,
    windowMs: 60_000
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many messages sent in a short time. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const loaded = await getConversationalDiscoverySession(db, {
    sessionId,
    userId: access.userId
  });
  if (loaded.status !== 'ok') {
    return NextResponse.json({ error: 'Discovery session not found.' }, { status: 404 });
  }

  let messageText = '';
  let uploadedFile: File | null = null;

  try {
    const contentType = request.headers.get('content-type') || '';
    const bounded = await readBoundedUploadRequest(request, MAX_DISCOVERY_REQUEST_BYTES);
    if (contentType.includes('multipart/form-data')) {
      const formData = await bounded.formData();
      const rawMessage = formData.get('message');
      messageText = typeof rawMessage === 'string' ? rawMessage.trim() : '';
      const rawFile = formData.get('file');
      if (rawFile instanceof File && rawFile.size > 0) {
        uploadedFile = rawFile;
      }
    } else {
      const body = (await bounded.json()) as { message?: unknown };
      messageText = typeof body.message === 'string' ? body.message.trim() : '';
    }
  } catch (error) {
    if (error instanceof UploadRequestTooLargeError) {
      return NextResponse.json({ error: 'The request is too large.' }, { status: 413 });
    }
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  if (!messageText && !uploadedFile) {
    return NextResponse.json({ error: 'Write a message or attach a file.' }, { status: 400 });
  }
  if (messageText.length > 100_000) {
    return NextResponse.json({ error: 'Message exceeds maximum payload size.' }, { status: 400 });
  }

  let attachmentContext: { attachmentId: string; fileName: string; extractedText: string } | null = null;
  let savedAttachmentId: string | null = null;

  if (uploadedFile) {
    if (uploadedFile.size > MAX_ATTACHMENT_BYTES) {
      return NextResponse.json({ error: 'Attachment exceeds the 10 MB limit.' }, { status: 400 });
    }
    const mimeType = resolveDiscoveryUploadMime(uploadedFile.name, uploadedFile.type);
    if (!mimeType) {
      return NextResponse.json({ error: 'Unsupported attachment file type.' }, { status: 400 });
    }
    const bytes = new Uint8Array(await uploadedFile.arrayBuffer());
    if (!attachmentContentMatches(bytes, mimeType)) {
      return NextResponse.json(
        { error: 'Attachment content does not match its file type.' },
        { status: 400 }
      );
    }

    const store = createLocalAttachmentStore();
    const safeName = uploadedFile.name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 120) || 'attachment';
    const storageKey = `discovery-docs/${sessionId}/${crypto.randomUUID()}-${safeName}`;
    let fileStored = false;
    let documentStored = false;
    try {
      const extraction = extractDocumentText({
        fileName: uploadedFile.name,
        mimeType,
        content: bytes
      });
      const put = await store.put({
        storageKey,
        bytes,
        mimeType,
        fileName: safeName
      });
      if (put.status !== 'ok') {
        return NextResponse.json({ error: 'Attachment could not be stored. Try again.' }, { status: 503 });
      }
      fileStored = true;

      const storedDoc = await uploadDiscoveryDocument(db, {
        userId: access.userId,
        sessionId,
        fileName: uploadedFile.name.slice(0, 260),
        mimeType,
        storageRef: storageKey,
        extraction: {
          adapter: extraction.adapter,
          extractedText: extraction.extractedText,
          reviewStatus: extraction.reviewStatus
        }
      });
      if (storedDoc.status !== 'ok') {
        await removeStoredAttachment(store, storageKey);
        fileStored = false;
        return NextResponse.json({ error: 'Attachment could not be saved for this session.' }, { status: 403 });
      }
      documentStored = true;
      savedAttachmentId = storedDoc.documentId;
      attachmentContext = {
        attachmentId: storedDoc.documentId,
        fileName: uploadedFile.name.slice(0, 260),
        extractedText: extraction.extractedText
      };
    } catch (error) {
      logServerError('discovery.attachment_upload_failed', 'customer', error);
      if (fileStored && !documentStored) {
        try {
          const [existing] = await db
            .select({ id: aiDiscoveryDocuments.id })
            .from(aiDiscoveryDocuments)
            .where(eq(aiDiscoveryDocuments.storageRef, storageKey))
            .limit(1);
          if (!existing) await removeStoredAttachment(store, storageKey);
        } catch (checkError) {
          logServerError('discovery.attachment_check_failed', 'customer', checkError);
        }
      }
      return NextResponse.json({ error: 'Attachment could not be processed. Try again.' }, { status: 500 });
    }
  }

  const effectiveUserMessage =
    messageText
    || (uploadedFile ? `Uploaded supporting document: ${uploadedFile.name}` : '');

  try {
    const memory = await listAiMemoryItems(db, {
      scopeKind: 'discovery_session',
      scopeId: sessionId
    });
    const researchMemory = memory.items.find((item) => item.key === 'last_research_summary');

    const usageEntries: AiUsageRecord[] = [];
    const result = await runAiWorkflow(
      'business_discovery_chat',
      {
        locale: loaded.session.locale || 'en',
        currentBrief: loaded.brief,
        messages: loaded.messages.map((m) => ({ role: m.role, content: m.content })),
        latestUserMessage: effectiveUserMessage,
        attachmentContext,
        researchContext: researchMemory?.valueJson ?? null
      },
      {
        organizationId: loaded.session.organizationId,
        usage: {
          async record(entry) {
            usageEntries.push(entry);
          }
        }
      }
    );

    const saved = await appendConversationalDiscoveryTurn(db, {
      sessionId,
      userId: access.userId,
      userMessage: {
        content: effectiveUserMessage,
        attachmentId: savedAttachmentId,
        metadata: uploadedFile
          ? { attachmentName: uploadedFile.name, attachmentType: uploadedFile.type || 'file' }
          : {}
      },
      assistantMessage: {
        content: result.reply,
        metadata: {
          followUpChips: result.followUpChips,
          questionContext: result.questionContext,
          changedFields: result.changedFields,
          recommendedAction: result.recommendedAction,
          fallbackReason: result.fallbackReason,
          aiError: result.aiError,
          documentInjectionDetected: result.documentInjectionDetected ?? false
        },
        adapter: result.adapter,
        promptVersion: result.promptVersion
      },
      brief: result.brief,
      usageRecords: toUsageInputs(usageEntries),
      expectedUpdatedAt: loaded.session.updatedAt
    });

    if (saved.status === 'conflict') {
      return NextResponse.json(
        { error: 'Another message updated this session at the same time. Please retry.' },
        { status: 409 }
      );
    }

    if (saved.status !== 'ok') {
      return NextResponse.json({ error: 'Session could not be updated.' }, { status: 404 });
    }

    const refreshed = await getConversationalDiscoverySession(db, {
      sessionId,
      userId: access.userId
    });

    return NextResponse.json({
      ok: true,
      adapter: result.adapter,
      fallbackReason: result.fallbackReason,
      aiError: result.aiError,
      brief: saved.brief,
      metrics: refreshed.status === 'ok' ? refreshed.metrics : saved.metrics,
      insights: result.insights,
      questionContext: result.questionContext,
      documentInjectionDetected: result.documentInjectionDetected ?? false,
      followUpChips: result.followUpChips,
      recommendedAction: result.recommendedAction,
      messages: refreshed.status === 'ok' ? refreshed.messages : [],
      documents: refreshed.status === 'ok' ? refreshed.documents : []
    });
  } catch (error) {
    logServerError('discovery.chat_turn_failed', 'customer', error);
    return NextResponse.json(
      { error: 'The discovery engine failed to process your message. Your previous progress is saved — please retry.' },
      { status: 500 }
    );
  }
}

const editLastMessageSchema = z.object({
  messageId: z.string().uuid(),
  content: z.string().min(1).max(100_000)
});

/**
 * Safe editing of the buyer's most recent message — regenerates the assistant turn
 * while preserving earlier persisted conversation history and structured facts.
 */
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
    key: `chat:${access.userId}`,
    maxRequests: 25,
    windowMs: 60_000
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  let body: z.infer<typeof editLastMessageSchema>;
  try {
    const parsed = editLastMessageSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid message edit payload.' }, { status: 400 });
    }
    body = parsed.data;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const loaded = await getConversationalDiscoverySession(db, {
    sessionId,
    userId: access.userId
  });
  if (loaded.status !== 'ok') {
    return NextResponse.json({ error: 'Discovery session not found.' }, { status: 404 });
  }

  const trimmed = body.content.trim();
  if (!trimmed) {
    return NextResponse.json({ error: 'Edited message cannot be empty.' }, { status: 400 });
  }

  try {
    const priorHistory = loaded.messages
      .filter((m) => m.id !== body.messageId)
      .slice(0, -1)
      .map((m) => ({ role: m.role, content: m.content }));

    const usageEntries: AiUsageRecord[] = [];
    const result = await runAiWorkflow(
      'business_discovery_chat',
      {
        locale: loaded.session.locale || 'en',
        currentBrief: loaded.brief,
        messages: priorHistory,
        latestUserMessage: trimmed
      },
      {
        organizationId: loaded.session.organizationId,
        usage: {
          async record(entry) {
            usageEntries.push(entry);
          }
        }
      }
    );

    const replaced = await replaceLatestDiscoveryTurn(db, {
      sessionId,
      userId: access.userId,
      targetUserMessageId: body.messageId,
      updatedUserContent: trimmed,
      assistantMessage: {
        content: result.reply,
        metadata: {
          followUpChips: result.followUpChips,
          questionContext: result.questionContext,
          changedFields: result.changedFields,
          recommendedAction: result.recommendedAction,
          fallbackReason: result.fallbackReason,
          aiError: result.aiError
        },
        adapter: result.adapter,
        promptVersion: result.promptVersion
      },
      brief: result.brief,
      usageRecords: toUsageInputs(usageEntries)
    });

    if (replaced.status !== 'ok') {
      return NextResponse.json(
        { error: replaced.status === 'invalid' ? replaced.reason : 'Session could not be updated.' },
        { status: replaced.status === 'invalid' ? 400 : 404 }
      );
    }

    const refreshed = await getConversationalDiscoverySession(db, {
      sessionId,
      userId: access.userId
    });

    return NextResponse.json({
      ok: true,
      adapter: result.adapter,
      fallbackReason: result.fallbackReason,
      aiError: result.aiError,
      brief: replaced.brief,
      metrics: refreshed.status === 'ok' ? refreshed.metrics : replaced.metrics,
      insights: result.insights,
      questionContext: result.questionContext,
      followUpChips: result.followUpChips,
      recommendedAction: result.recommendedAction,
      messages: refreshed.status === 'ok' ? refreshed.messages : [],
      documents: refreshed.status === 'ok' ? refreshed.documents : []
    });
  } catch (error) {
    logServerError('discovery.chat_edit_failed', 'customer', error);
    return NextResponse.json({ error: 'Could not edit message. Please try again.' }, { status: 500 });
  }
}
