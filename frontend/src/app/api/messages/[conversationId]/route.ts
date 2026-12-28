import { NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { buildLocalAttachmentStorageKey, verifyMessageAttachment } from '@blinkera/domain/attachment-storage';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  addMessageAttachment,
  getConversationDetail,
  getMessagingThread,
  postConversationMessage
} from '@blinkera/database/conversations';
import { messageAttachments } from '@blinkera/database/schema';
import { createLocalAttachmentStore } from '@/lib/server/local-attachment-store';
import { logServerError } from '@/lib/server/logger';
import { readBoundedUploadRequest, removeStoredAttachment, UploadRequestTooLargeError } from '@/lib/server/upload-request';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { emitRealtimeEvent } from '@/lib/server/realtime-bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_FILES_PER_MESSAGE = 6;
const MAX_MULTIPART_BYTES = MAX_ATTACHMENT_BYTES * MAX_FILES_PER_MESSAGE + 1024 * 1024;
const MAX_JSON_BYTES = 128 * 1024;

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
    const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const conversation = await getConversationDetail(db, {
      userId: access.userId,
      conversationId,
      organizationId: orgId
    });
    if (conversation.status === 'locked') {
      return NextResponse.json(
        { error: conversation.conversation.unlockReason ?? 'This conversation is locked.' },
        { status: 423 }
      );
    }
    if (conversation.status !== 'ok' || !conversation.canPost) {
      return NextResponse.json({ error: 'Could not send message.' }, { status: 403 });
    }

    let formData: FormData;
    try {
      const bounded = await readBoundedUploadRequest(request, MAX_MULTIPART_BYTES);
      formData = await bounded.formData();
    } catch (error) {
      if (error instanceof UploadRequestTooLargeError) {
        return NextResponse.json({ error: 'The message upload is too large.' }, { status: 413 });
      }
      return NextResponse.json({ error: 'Invalid multipart body.' }, { status: 400 });
    }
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
      const bounded = await readBoundedUploadRequest(request, MAX_JSON_BYTES);
      json = await bounded.json();
    } catch (error) {
      if (error instanceof UploadRequestTooLargeError) {
        return NextResponse.json({ error: 'The message is too large.' }, { status: 413 });
      }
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

  const prepared: Array<{ fileName: string; mimeType: string; bytes: Uint8Array }> = [];
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const verified = verifyMessageAttachment(bytes, file.type || 'application/octet-stream');
    if (!verified.ok) {
      return NextResponse.json(
        { error: `File "${file.name}" has an unsupported type or its content does not match its type.` },
        { status: 400 }
      );
    }
    prepared.push({ fileName: file.name, mimeType: verified.mimeType, bytes });
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const store = prepared.length > 0 ? createLocalAttachmentStore() : null;
  const stored: Array<{ fileName: string; mimeType: string; sizeBytes: number; storageKey: string }> = [];
  const cleanupAll = async () => {
    if (!store) return;
    for (const item of stored) {
      await removeStoredAttachment(store, item.storageKey);
    }
  };

  // Store validated files before creating the message so a storage failure sends nothing.
  if (store) {
    for (const item of prepared) {
      const storageKey = buildLocalAttachmentStorageKey({
        userId: access.userId,
        fileName: item.fileName
      });
      try {
        const saved = await store.put({
          storageKey,
          mimeType: item.mimeType,
          bytes: item.bytes,
          fileName: item.fileName
        });
        if (saved.status !== 'ok') {
          throw new Error('Attachment storage rejected the file.');
        }
        stored.push({
          fileName: item.fileName,
          mimeType: item.mimeType,
          sizeBytes: item.bytes.byteLength,
          storageKey
        });
      } catch (error) {
        logServerError('message.attachment_store_failed', 'messages', error);
        await cleanupAll();
        return NextResponse.json(
          { error: 'Attachments could not be stored. The message was not sent.' },
          { status: 503 }
        );
      }
    }
  }

  let posted: Awaited<ReturnType<typeof postConversationMessage>>;
  try {
    posted = await postConversationMessage(db, {
      userId: access.userId,
      conversationId,
      organizationId: orgId,
      body: bodyText,
      visibility,
      replyToMessageId,
      durationMs
    });
  } catch (error) {
    await cleanupAll();
    throw error;
  }

  if (posted.status === 'locked') {
    await cleanupAll();
    return NextResponse.json({ error: posted.reason }, { status: 423 });
  }
  if (posted.status !== 'ok' || !posted.message) {
    await cleanupAll();
    return NextResponse.json({ error: 'Could not send message.' }, { status: 403 });
  }

  const failedAttachments: string[] = [];
  if (store) {
    for (const item of stored) {
      let attached = false;
      let uncertain = false;
      try {
        const result = await addMessageAttachment(db, {
          userId: access.userId,
          organizationId: orgId,
          messageId: posted.message.id,
          fileName: item.fileName,
          mimeType: item.mimeType,
          sizeBytes: item.sizeBytes,
          storageKey: item.storageKey
        });
        attached = result.status === 'ok';
      } catch (error) {
        logServerError('message.attachment_record_failed', 'messages', error);
        try {
          const [existing] = await db
            .select({ id: messageAttachments.id })
            .from(messageAttachments)
            .where(eq(messageAttachments.storageKey, item.storageKey))
            .limit(1);
          attached = Boolean(existing);
        } catch (checkError) {
          // Preserve the object if it cannot be determined whether the database references it.
          uncertain = true;
          logServerError('message.attachment_check_failed', 'messages', checkError);
        }
      }
      if (!attached) {
        failedAttachments.push(item.fileName);
        if (!uncertain) {
          await removeStoredAttachment(store, item.storageKey);
        }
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

  if (failedAttachments.length > 0) {
    return NextResponse.json(
      {
        error: 'The message was sent, but some attachments could not be saved. Check the conversation before sending again.',
        partial: true,
        messageId: posted.message.id,
        failedAttachments
      },
      { status: 500 }
    );
  }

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
