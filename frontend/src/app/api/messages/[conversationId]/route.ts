import { NextResponse } from 'next/server';
import { z } from 'zod';
import { buildLocalAttachmentStorageKey } from '@blinkera/domain/attachment-storage';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  addMessageAttachment,
  getMessagingThread,
  postConversationMessage
} from '@blinkera/database/conversations';
import { createLocalAttachmentStore } from '@/lib/server/local-attachment-store';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { emitRealtimeEvent } from '@/lib/server/realtime-bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_FILES_PER_MESSAGE = 6;

const postJsonSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  visibility: z.enum(['customer_visible', 'internal']).default('customer_visible'),
  replyToMessageId: z.uuid().nullable().optional(),
  durationMs: z.number().int().positive().max(3_600_000).nullable().optional()
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ conversationId: string }> }
) {
  const { conversationId } = await context.params;
  if (!z.uuid().safeParse(conversationId).success) {
    return NextResponse.json({ error: 'Invalid conversation id.' }, { status: 400 });
  }

  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  const active = await readActiveOrganization();
  const orgId = active.status === 'ready' ? active.organizationId : null;

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const result = await getMessagingThread(db, {
    userId: access.userId,
    conversationId,
    organizationId: orgId
  });

  if (result.status === 'locked') {
    return NextResponse.json(
      { status: 'locked', reason: result.reason ?? 'This conversation is locked.' },
      { status: 423 }
    );
  }
  if (result.status === 'not_found') {
    return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
  }
  if (result.status !== 'ok') {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  // Broadcast instant Seen (✓✓) event over SSE so the sender's ticks turn blue in <100ms
  const notifyOrgIds = [result.thread.conversation.organizationId].filter(
    (id): id is string => Boolean(id)
  );
  emitRealtimeEvent({
    type: 'message:read',
    conversationId,
    readerUserId: access.userId,
    organizationIds: notifyOrgIds
  });

  return NextResponse.json(result.thread);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ conversationId: string }> }
) {
  const { conversationId } = await context.params;
  if (!z.uuid().safeParse(conversationId).success) {
    return NextResponse.json({ error: 'Invalid conversation id.' }, { status: 400 });
  }

  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  const active = await readActiveOrganization();
  const orgId = active.status === 'ready' ? active.organizationId : null;

  const contentType = request.headers.get('content-type') ?? '';
  let bodyText = '';
  let visibility: 'customer_visible' | 'internal' = 'customer_visible';
  let replyToMessageId: string | null = null;
  let durationMs: number | null = null;
  const files: File[] = [];

  if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    bodyText = String(formData.get('body') ?? '').trim();
    visibility = formData.get('visibility') === 'internal' ? 'internal' : 'customer_visible';
    const rawReply = String(formData.get('replyToMessageId') ?? '').trim();
    if (rawReply && z.uuid().safeParse(rawReply).success) {
      replyToMessageId = rawReply;
    }
    const rawDur = Number(formData.get('durationMs'));
    if (Number.isFinite(rawDur) && rawDur > 0) {
      durationMs = Math.round(rawDur);
    }

    const multi = formData.getAll('files');
    const single = formData.get('file');
    for (const candidate of [...multi, ...(single ? [single] : [])]) {
      if (candidate instanceof File && candidate.size > 0) {
        if (candidate.size > MAX_ATTACHMENT_BYTES) {
          return NextResponse.json(
            { error: `File "${candidate.name}" exceeds the 10 MB limit.` },
            { status: 400 }
          );
        }
        files.push(candidate);
      }
    }
    if (files.length > MAX_FILES_PER_MESSAGE) {
      return NextResponse.json(
        { error: `You can attach up to ${MAX_FILES_PER_MESSAGE} files per message.` },
        { status: 400 }
      );
    }

    if (!bodyText && files.length > 0) {
      const first = files[0]!;
      bodyText = first.type.startsWith('audio/')
        ? '🎙️ Voice message'
        : files.length === 1
          ? `📎 ${first.name}`
          : `📎 ${files.length} attachments`;
    }
  } else {
    let json: unknown;
    try {
      json = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }
    const parsed = postJsonSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Message cannot be empty.' }, { status: 400 });
    }
    bodyText = parsed.data.body;
    visibility = parsed.data.visibility;
    replyToMessageId = parsed.data.replyToMessageId ?? null;
    durationMs = parsed.data.durationMs ?? null;
  }

  if (!bodyText) {
    return NextResponse.json({ error: 'Message cannot be empty.' }, { status: 400 });
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const posted = await postConversationMessage(db, {
    userId: access.userId,
    conversationId,
    organizationId: orgId,
    body: bodyText,
    visibility,
    replyToMessageId,
    durationMs
  });

  if (posted.status === 'locked') {
    return NextResponse.json({ error: posted.reason }, { status: 423 });
  }
  if (posted.status !== 'ok' || !posted.message) {
    return NextResponse.json({ error: 'Could not send message.' }, { status: 403 });
  }

  if (files.length > 0) {
    const store = createLocalAttachmentStore();
    for (const file of files) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const mimeType = (file.type || 'application/octet-stream').split(';')[0]!.trim();
      const storageKey = buildLocalAttachmentStorageKey({
        userId: access.userId,
        fileName: file.name
      });
      const saved = await store.put({ storageKey, mimeType, bytes, fileName: file.name });
      if (saved.status === 'ok') {
        await addMessageAttachment(db, {
          userId: access.userId,
          organizationId: orgId,
          messageId: posted.message.id,
          fileName: file.name,
          mimeType,
          sizeBytes: bytes.byteLength,
          storageKey
        });
      }
    }
  }

  emitRealtimeEvent({
    type: 'message:created',
    conversationId,
    actorUserId: access.userId,
    organizationIds: posted.notifyOrgIds,
    messageId: posted.message.id
  });

  const refreshed = await getMessagingThread(db, {
    userId: access.userId,
    conversationId,
    organizationId: orgId
  });

  if (refreshed.status === 'ok') {
    return NextResponse.json(refreshed.thread, { status: 201 });
  }
  return NextResponse.json({ ok: true, messageId: posted.message.id }, { status: 201 });
}
