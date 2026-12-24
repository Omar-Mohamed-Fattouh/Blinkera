import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  deleteConversationMessage,
  editConversationMessage,
  forwardConversationMessage,
  toggleMessagePin,
  toggleMessageReaction,
  toggleMessageStar
} from '@blinkera/database/conversations';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { emitRealtimeEvent } from '@/lib/server/realtime-bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('edit'), body: z.string().trim().min(1).max(4000) }),
  z.object({ action: z.literal('delete') }),
  z.object({ action: z.literal('react'), emoji: z.string().trim().min(1).max(16) }),
  z.object({ action: z.literal('pin') }),
  z.object({ action: z.literal('star') }),
  z.object({ action: z.literal('forward'), targetConversationId: z.uuid() })
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ conversationId: string; messageId: string }> }
) {
  const { conversationId, messageId } = await context.params;
  if (!z.uuid().safeParse(conversationId).success || !z.uuid().safeParse(messageId).success) {
    return NextResponse.json({ error: 'Invalid identifiers.' }, { status: 400 });
  }

  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  const active = await readActiveOrganization();
  const orgId = active.status === 'ready' ? active.organizationId : null;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }
  const parsed = actionSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid message action payload.' }, { status: 400 });
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const data = parsed.data;

  switch (data.action) {
    case 'edit': {
      const res = await editConversationMessage(db, {
        userId: access.userId,
        conversationId,
        messageId,
        body: data.body,
        organizationId: orgId
      });
      if (res.status !== 'ok') {
        return NextResponse.json({ error: 'Cannot edit this message.' }, { status: 403 });
      }
      emitRealtimeEvent({
        type: 'message:updated',
        conversationId,
        actorUserId: access.userId,
        organizationIds: res.notifyOrgIds,
        messageId
      });
      return NextResponse.json({ ok: true });
    }

    case 'delete': {
      const res = await deleteConversationMessage(db, {
        userId: access.userId,
        conversationId,
        messageId,
        organizationId: orgId
      });
      if (res.status !== 'ok') {
        return NextResponse.json({ error: 'Cannot delete this message.' }, { status: 403 });
      }
      emitRealtimeEvent({
        type: 'message:deleted',
        conversationId,
        actorUserId: access.userId,
        organizationIds: res.notifyOrgIds,
        messageId
      });
      return NextResponse.json({ ok: true });
    }

    case 'react': {
      const res = await toggleMessageReaction(db, {
        userId: access.userId,
        conversationId,
        messageId,
        emoji: data.emoji,
        organizationId: orgId
      });
      if (res.status !== 'ok') {
        return NextResponse.json({ error: 'Cannot react to this message.' }, { status: 403 });
      }
      emitRealtimeEvent({
        type: 'message:reaction',
        conversationId,
        actorUserId: access.userId,
        organizationIds: res.notifyOrgIds,
        messageId
      });
      return NextResponse.json({ ok: true, added: res.added });
    }

    case 'pin': {
      const res = await toggleMessagePin(db, {
        userId: access.userId,
        conversationId,
        messageId,
        organizationId: orgId
      });
      if (res.status !== 'ok') {
        return NextResponse.json({ error: 'Cannot pin this message.' }, { status: 403 });
      }
      emitRealtimeEvent({
        type: 'message:updated',
        conversationId,
        actorUserId: access.userId,
        organizationIds: res.notifyOrgIds,
        messageId
      });
      return NextResponse.json({ ok: true, pinned: res.pinned });
    }

    case 'star': {
      const res = await toggleMessageStar(db, {
        userId: access.userId,
        conversationId,
        messageId,
        organizationId: orgId
      });
      if (res.status !== 'ok') {
        return NextResponse.json({ error: 'Cannot star this message.' }, { status: 403 });
      }
      return NextResponse.json({ ok: true, starred: res.starred });
    }

    case 'forward': {
      const res = await forwardConversationMessage(db, {
        userId: access.userId,
        sourceConversationId: conversationId,
        messageId,
        targetConversationId: data.targetConversationId,
        organizationId: orgId
      });
      if (res.status !== 'ok') {
        return NextResponse.json({ error: 'Cannot forward this message.' }, { status: 403 });
      }
      emitRealtimeEvent({
        type: 'message:created',
        conversationId: data.targetConversationId,
        actorUserId: access.userId,
        organizationIds: res.notifyOrgIds,
        messageId: res.message?.id
      });
      return NextResponse.json({ ok: true });
    }
  }
}
