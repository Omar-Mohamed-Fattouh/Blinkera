import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { createPostgresAttachmentStore } from '@blinkera/database/stored-attachments';
import type { AttachmentStoragePort } from '@blinkera/domain/attachment-storage';

/**
 * App attachment store — Postgres `stored_attachments` (no local filesystem).
 * Name kept for call-site compatibility.
 */
export function createLocalAttachmentStore(): AttachmentStoragePort {
  const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  return createPostgresAttachmentStore(database);
}

/** Preferred alias. */
export function createAttachmentStore(): AttachmentStoragePort {
  return createLocalAttachmentStore();
}
