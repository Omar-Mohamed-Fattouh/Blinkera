import { NextResponse } from 'next/server';
import {
  attachmentContentDisposition,
  normalizeAttachmentMime,
  verifyMessageAttachment
} from '@blinkera/domain/attachment-storage';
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
    const verified = verifyMessageAttachment(object.object.bytes, result.attachment.mimeType);
    const storedMime = normalizeAttachmentMime(result.attachment.mimeType);
    const contentMatches = verified.ok && verified.mimeType === storedMime;
    const contentType = contentMatches ? storedMime : 'application/octet-stream';
    const isInlineMedia = contentMatches && (contentType.startsWith('image/') || contentType.startsWith('audio/'));
    const disposition = isInlineMedia ? 'inline' : 'attachment';
    const bytes = Buffer.from(object.object.bytes);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(bytes.byteLength),
        'Accept-Ranges': 'bytes',
        'Content-Disposition': attachmentContentDisposition(disposition, result.attachment.fileName),
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'X-Blinkera-Attachment-Store': store.mode
      }
    });
  }

  return NextResponse.json(
    { error: object.status === 'missing' ? 'Attachment not found.' : 'Attachment storage is unavailable.' },
    {
      status: object.status === 'missing' ? 404 : 503,
      headers: {
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    }
  );
}
