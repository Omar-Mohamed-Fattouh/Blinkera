import { NextResponse } from 'next/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getMessageAttachmentForDownload } from '@blinkera/database/conversations';
import { createLocalAttachmentStore } from '@/lib/server/local-attachment-store';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

export const runtime = 'nodejs';

export async function GET(
  _request: Request,
  context: { params: Promise<{ attachmentId: string }> }
) {
  const { attachmentId } = await context.params;
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const active = await readActiveOrganization();

  const result = await getMessageAttachmentForDownload(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    {
      userId: access.userId,
      organizationId: active.status === 'ready' ? active.organizationId : null,
      attachmentId
    }
  );

  if (result.status === 'not_found') {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (result.status === 'forbidden') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const store = createLocalAttachmentStore();
  const object = await store.get(result.attachment.storageKey);
  if (object.status === 'ok') {
    const contentType = object.object.mimeType || result.attachment.mimeType;
    const isInlineMedia = contentType.startsWith('image/') || contentType.startsWith('audio/');
    const disposition = isInlineMedia ? 'inline' : 'attachment';
    const bytes = Buffer.from(object.object.bytes);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(bytes.byteLength),
        'Accept-Ranges': 'bytes',
        'Content-Disposition': `${disposition}; filename="${result.attachment.fileName.replace(/"/g, '')}"`,
        'Cache-Control': 'private, max-age=300',
        'X-Blinkera-Attachment-Store': store.mode
      }
    });
  }

  // Honest metadata fallback — never invent file bytes.
  const body = [
    'Blinkera attachment metadata',
    `fileName=${result.attachment.fileName}`,
    `mimeType=${result.attachment.mimeType}`,
    `storageKey=${result.attachment.storageKey}`,
    `sizeBytes=${result.attachment.sizeBytes}`,
    `storeMode=${store.mode}`,
    object.status === 'missing'
      ? 'note=ACL passed but object bytes are not on the local store for this key.'
      : `note=${object.reason}`
  ].join('\n');

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${result.attachment.fileName.replace(/"/g, '')}.txt"`,
      'Cache-Control': 'private, no-store',
      'X-Blinkera-Attachment-Store': store.mode
    }
  });
}
