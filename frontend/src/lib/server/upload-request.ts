import type { AttachmentStoragePort } from '@blinkera/domain/attachment-storage';
import { logServerError } from '@/lib/server/logger';

export class UploadRequestTooLargeError extends Error {
  constructor() {
    super('The request is too large.');
    this.name = 'UploadRequestTooLargeError';
  }
}

export async function readBoundedUploadRequest(request: Request, maxBytes: number): Promise<Response> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new UploadRequestTooLargeError();
  }
  const headers = new Headers();
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  if (!request.body) {
    return new Response(new Uint8Array(), { headers });
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new UploadRequestTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new Response(body, { headers });
}

export async function removeStoredAttachment(store: AttachmentStoragePort, storageKey: string): Promise<void> {
  try {
    if (!store.delete) {
      throw new Error('Attachment storage does not support deletion.');
    }
    await store.delete(storageKey);
  } catch (error) {
    logServerError('attachment.cleanup_failed', 'attachments', error);
  }
}
