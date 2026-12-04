/**
 * Attachment object-store port.
 * Local FS is for non-production/dev. Production requires an explicit root or remains metadata-only.
 */

export type AttachmentStoreMode = 'local_fs' | 'metadata_only';

export type StoredAttachmentObject = {
  storageKey: string;
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
};

export type AttachmentStoragePort = {
  mode: AttachmentStoreMode;
  put(input: {
    storageKey: string;
    bytes: Uint8Array;
    mimeType: string;
    fileName: string;
  }): Promise<{ status: 'ok' } | { status: 'invalid'; reason: string }>;
  get(storageKey: string): Promise<
    | { status: 'ok'; object: StoredAttachmentObject }
    | { status: 'missing' }
    | { status: 'unavailable'; reason: string }
  >;
};

const SAFE_KEY = /^[a-zA-Z0-9._\/-]{8,480}$/;

export function isSafeAttachmentStorageKey(storageKey: string): boolean {
  if (!SAFE_KEY.test(storageKey)) {
    return false;
  }
  if (storageKey.includes('..') || storageKey.startsWith('/') || storageKey.includes('\\')) {
    return false;
  }
  return true;
}

export function buildLocalAttachmentStorageKey(input: {
  userId: string;
  fileName: string;
  nowMs?: number;
}): string {
  const safeName = input.fileName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'file';
  const stamp = input.nowMs ?? Date.now();
  return `local/${input.userId.slice(0, 64)}/${stamp}-${safeName}`;
}
