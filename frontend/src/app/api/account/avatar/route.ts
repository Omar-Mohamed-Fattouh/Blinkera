import { NextResponse } from 'next/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getUserAvatarStorageKey } from '@blinkera/database/user-profiles';
import { createLocalAttachmentStore } from '@/lib/server/local-attachment-store';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const requestedUserId = url.searchParams.get('userId')?.trim() || access.userId;
  // Only the signed-in user can load their own avatar in this slice.
  if (requestedUserId !== access.userId) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const result = await getUserAvatarStorageKey(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { userId: requestedUserId }
  );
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

  return new NextResponse(Buffer.from(object.object.bytes), {
    status: 200,
    headers: {
      'Content-Type': object.object.mimeType || 'image/jpeg',
      'Cache-Control': 'private, max-age=300',
      'X-Blinkera-Attachment-Store': store.mode
    }
  });
}
