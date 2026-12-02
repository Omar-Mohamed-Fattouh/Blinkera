import { NextResponse } from 'next/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getMessageAttachmentForDownload } from '@blinkera/database/conversations';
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

  // Metadata-only local keys until object storage is configured.
  // Never invent file bytes for a key that does not exist on disk.
  const body = [
    `Blinkera attachment metadata`,
    `fileName=${result.attachment.fileName}`,
    `mimeType=${result.attachment.mimeType}`,
    `storageKey=${result.attachment.storageKey}`,
    `sizeBytes=${result.attachment.sizeBytes}`,
    `note=Object storage download is not configured; ACL gate passed for this principal.`
  ].join('\n');

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${result.attachment.fileName.replace(/"/g, '')}.txt"`,
      'Cache-Control': 'private, no-store'
    }
  });
}
