import { NextResponse } from 'next/server';
import { detectRasterImageMime } from '@blinkera/domain/attachment-storage';
import { and, eq, inArray } from 'drizzle-orm';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { authorizePlatformAction } from '@blinkera/database/access';
import { conversationMessages, conversationParticipants, member } from '@blinkera/database/schema';
import { getUserAvatarStorageKey } from '@blinkera/database/user-profiles';
import { createLocalAttachmentStore } from '@/lib/server/local-attachment-store';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const runtime = 'nodejs';

async function canViewUserAvatar(
  db: ReturnType<typeof getDatabase>,
  viewerUserId: string,
  targetUserId: string
): Promise<boolean> {
  if (viewerUserId === targetUserId) {
    return true;
  }

  // Platform Ops / Support can view participant avatars in their inbox.
  const staff = await authorizePlatformAction(db, {
    userId: viewerUserId,
    permission: 'conversation:moderate'
  });
  if (staff) {
    return true;
  }

  // Otherwise allow ONLY if both users share a conversation (via direct participation, org membership, or authored messages).
  const viewerOrgs = await db
    .select({ organizationId: member.organizationId })
    .from(member)
    .where(eq(member.userId, viewerUserId));
  const viewerOrgIds = viewerOrgs.map((m) => m.organizationId);

  const [directConvs, orgConvs, authoredConvs] = await Promise.all([
    db
      .select({ conversationId: conversationParticipants.conversationId })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.userId, viewerUserId)),
    viewerOrgIds.length
      ? db
          .select({ conversationId: conversationParticipants.conversationId })
          .from(conversationParticipants)
          .where(inArray(conversationParticipants.organizationId, viewerOrgIds))
      : Promise.resolve([]),
    db
      .select({ conversationId: conversationMessages.conversationId })
      .from(conversationMessages)
      .where(eq(conversationMessages.authorUserId, viewerUserId))
  ]);

  const sharedConvIds = Array.from(
    new Set([
      ...directConvs.map((r) => r.conversationId),
      ...orgConvs.map((r) => r.conversationId),
      ...authoredConvs.map((r) => r.conversationId)
    ])
  );
  if (sharedConvIds.length === 0) {
    return false;
  }

  const [targetInParticipants, targetInMessages] = await Promise.all([
    db
      .select({ id: conversationParticipants.id })
      .from(conversationParticipants)
      .where(
        and(
          inArray(conversationParticipants.conversationId, sharedConvIds),
          eq(conversationParticipants.userId, targetUserId)
        )
      )
      .limit(1),
    db
      .select({ id: conversationMessages.id })
      .from(conversationMessages)
      .where(
        and(
          inArray(conversationMessages.conversationId, sharedConvIds),
          eq(conversationMessages.authorUserId, targetUserId)
        )
      )
      .limit(1)
  ]);

  return targetInParticipants.length > 0 || targetInMessages.length > 0;
}

export async function GET(request: Request) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const requestedUserId = url.searchParams.get('userId')?.trim() || access.userId;
  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);

  const allowed = await canViewUserAvatar(db, access.userId, requestedUserId);
  if (!allowed) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const result = await getUserAvatarStorageKey(db, { userId: requestedUserId });
  if (result.status !== 'ok' || !result.avatarStorageKey) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const store = createLocalAttachmentStore();
  const object = await store.get(result.avatarStorageKey);
  if (object.status !== 'ok') {
    return NextResponse.json(
      { error: object.status === 'missing' ? 'missing' : 'unavailable' },
      { status: object.status === 'missing' ? 404 : 503 }
    );
  }

  const detected = detectRasterImageMime(object.object.bytes);
  if (detected !== 'image/jpeg' && detected !== 'image/png' && detected !== 'image/webp') {
    return NextResponse.json(
      { error: 'Avatar content is not a supported image.' },
      {
        status: 415,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff'
        }
      }
    );
  }

  return new NextResponse(Buffer.from(object.object.bytes), {
    status: 200,
    headers: {
      'Content-Type': detected,
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'X-Blinkera-Attachment-Store': store.mode
    }
  });
}
