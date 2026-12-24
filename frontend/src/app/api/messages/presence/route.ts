import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  listConversationOrgIds,
  touchUserPresence
} from '@blinkera/database/conversations';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { emitRealtimeEvent } from '@/lib/server/realtime-bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const presenceSchema = z.object({
  conversationId: z.uuid().nullable().optional(),
  isTyping: z.boolean().optional()
});

export async function POST(request: Request) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: z.infer<typeof presenceSchema> = {};
  try {
    const json = await request.json();
    const parsed = presenceSchema.safeParse(json);
    if (parsed.success) body = parsed.data;
  } catch {
    // Heartbeat without payload is valid
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  await touchUserPresence(db, {
    userId: access.userId,
    typingConversationId: body.conversationId ?? null,
    isTyping: Boolean(body.isTyping)
  });

  if (body.conversationId) {
    const [identity, orgIds] = await Promise.all([
      readDashboardIdentity(),
      listConversationOrgIds(db, body.conversationId)
    ]);
    emitRealtimeEvent({
      type: 'typing:updated',
      conversationId: body.conversationId,
      userId: access.userId,
      userName: identity?.userName ?? 'User',
      isTyping: Boolean(body.isTyping),
      organizationIds: orgIds
    });
  }

  return NextResponse.json({ ok: true });
}
