import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isSafeAttachmentStorageKey,
  type AttachmentStoragePort,
  type StoredAttachmentObject
} from '@blinkera/domain/attachment-storage';

/** Pin store to the frontend package so Turbopack/monorepo cwd changes cannot split put/get. */
const PACKAGE_LOCAL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../.local-attachments');

function resolveAttachmentRoot(): string | null {
  const configured = process.env.BLINKERA_ATTACHMENT_ROOT?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  return PACKAGE_LOCAL_ROOT;
}

function resolveObjectPath(root: string, storageKey: string): string | null {
  if (!isSafeAttachmentStorageKey(storageKey)) {
    return null;
  }
  const resolvedRoot = path.resolve(root);
  const absolute = path.resolve(resolvedRoot, storageKey);
  const relative = path.relative(resolvedRoot, absolute);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    return null;
  }
  return absolute;
}

export function createLocalAttachmentStore(): AttachmentStoragePort {
  const root = resolveAttachmentRoot();
  if (!root) {
    return {
      mode: 'metadata_only',
      async put() {
        return {
          status: 'invalid',
          reason: 'Attachment object store is not configured (set BLINKERA_ATTACHMENT_ROOT).'
        };
      },
      async get() {
        return {
          status: 'unavailable',
          reason: 'Attachment object store is not configured (set BLINKERA_ATTACHMENT_ROOT).'
        };
      }
    };
  }

  return {
    mode: 'local_fs',
    async put(input) {
      if (!isSafeAttachmentStorageKey(input.storageKey)) {
        return { status: 'invalid', reason: 'Unsafe storage key.' };
      }
      if (input.bytes.byteLength <= 0 || input.bytes.byteLength > 10_485_760) {
        return { status: 'invalid', reason: 'Attachment size out of bounds.' };
      }
      const objectPath = resolveObjectPath(root, input.storageKey);
      if (!objectPath) {
        return { status: 'invalid', reason: 'Unsafe storage path.' };
      }
      await mkdir(path.dirname(objectPath), { recursive: true });
      const sidecar = `${objectPath}.meta.json`;
      await writeFile(objectPath, Buffer.from(input.bytes));
      await writeFile(
        sidecar,
        JSON.stringify({
          mimeType: input.mimeType,
          fileName: input.fileName,
          sizeBytes: input.bytes.byteLength
        })
      );
      return { status: 'ok' };
    },
    async get(storageKey) {
      const objectPath = resolveObjectPath(root, storageKey);
      if (!objectPath) {
        return { status: 'unavailable', reason: 'Unsafe storage key.' };
      }
      try {
        const bytes = await readFile(/* turbopackIgnore: true */ objectPath);
        let mimeType = 'application/octet-stream';
        let fileName = path.basename(storageKey);
        try {
          const meta = JSON.parse(await readFile(/* turbopackIgnore: true */ `${objectPath}.meta.json`, 'utf8')) as {
            mimeType?: string;
            fileName?: string;
          };
          if (meta.mimeType) mimeType = meta.mimeType;
          if (meta.fileName) fileName = meta.fileName;
        } catch {
          // Metadata sidecar optional for older keys.
        }
        const object: StoredAttachmentObject = {
          storageKey,
          bytes: new Uint8Array(bytes),
          mimeType,
          fileName
        };
        return { status: 'ok', object };
      } catch {
        return { status: 'missing' };
      }
    }
  };
}
