import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  updateConversationStatus,
  updateConversationUserState
} from '@blinkera/database/conversations';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { emitRealtimeEvent } from '@/lib/server/realtime-bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const stateSchema = z.object({
  pinned: z.boolean().optional(),
  muted: z.boolean().optional(),
  archived: z.boolean().optional(),
  markedUnread: z.boolean().optional(),
  status: z.enum(['open', 'closed', 'read_only', 'archived']).optional()
});

export async function PATCH(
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

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }
  const parsed = stateSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid state payload.' }, { status: 400 });
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const { status, ...userState } = parsed.data;

  if (
    userState.pinned !== undefined ||
    userState.muted !== undefined ||
    userState.archived !== undefined ||
    userState.markedUnread !== undefined
  ) {
    const res = await updateConversationUserState(db, {
      userId: access.userId,
      conversationId,
      organizationId: orgId,
      ...userState
    });
    if (res.status !== 'ok') {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }
  }

  if (status) {
    const res = await updateConversationStatus(db, {
      userId: access.userId,
      conversationId,
      status
    });
    if (res.status !== 'ok') {
      return NextResponse.json({ error: 'Only platform staff can update thread status.' }, { status: 403 });
    }
    emitRealtimeEvent({
      type: 'message:updated',
      conversationId,
      actorUserId: access.userId,
      organizationIds: res.notifyOrgIds
    });
  }

  return NextResponse.json({ ok: true });
}
