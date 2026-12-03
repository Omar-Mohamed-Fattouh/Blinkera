import { eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  isSafeAttachmentStorageKey,
  type AttachmentStoragePort,
  type StoredAttachmentObject
} from '@blinkera/domain/attachment-storage';
import { storedAttachments } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

const MAX_BYTES = 10_485_760;

export function createPostgresAttachmentStore<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>): AttachmentStoragePort {
  return {
    mode: 'postgres',
    async put(input) {
      if (!isSafeAttachmentStorageKey(input.storageKey)) {
        return { status: 'invalid', reason: 'Unsafe storage key.' };
      }
      if (input.bytes.byteLength <= 0 || input.bytes.byteLength > MAX_BYTES) {
        return { status: 'invalid', reason: 'Attachment size out of bounds.' };
      }
      const mimeType = input.mimeType.trim().slice(0, 160) || 'application/octet-stream';
      const fileName = input.fileName.trim().slice(0, 260) || 'file';
      const content = Buffer.from(input.bytes);
      const now = new Date();
      await db
        .insert(storedAttachments)
        .values({
          storageKey: input.storageKey,
          mimeType,
          fileName,
          sizeBytes: content.byteLength,
          content,
          createdAt: now,
          updatedAt: now
        })
        .onConflictDoUpdate({
          target: storedAttachments.storageKey,
          set: {
            mimeType,
            fileName,
            sizeBytes: content.byteLength,
            content,
            updatedAt: now
          }
        });
      return { status: 'ok' };
    },
    async get(storageKey) {
      if (!isSafeAttachmentStorageKey(storageKey)) {
        return { status: 'unavailable', reason: 'Unsafe storage key.' };
      }
      const [row] = await db
        .select({
          storageKey: storedAttachments.storageKey,
          mimeType: storedAttachments.mimeType,
          fileName: storedAttachments.fileName,
          content: storedAttachments.content
        })
        .from(storedAttachments)
        .where(eq(storedAttachments.storageKey, storageKey))
        .limit(1);
      if (!row) {
        return { status: 'missing' };
      }
      const object: StoredAttachmentObject = {
        storageKey: row.storageKey,
        bytes: new Uint8Array(row.content),
        mimeType: row.mimeType,
        fileName: row.fileName
      };
      return { status: 'ok', object };
    }
  };
}
