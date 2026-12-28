import { describe, expect, it } from 'vitest';
import {
  buildLocalAttachmentStorageKey,
  isSafeAttachmentStorageKey
} from '../shared/domain/src/attachment-storage';

describe('attachment storage keys', () => {
  it('builds safe local keys and rejects traversal', () => {
    const key = buildLocalAttachmentStorageKey({
      userId: 'user_123',
      fileName: 'Quote Sheet (final).PDF',
      nowMs: 1_700_000_000_000
    });
    expect(key).toMatch(/^local\/user_123\/1700000000000-[0-9a-f-]{36}-quote-sheet-final-\.pdf$/);
    expect(buildLocalAttachmentStorageKey({
      userId: 'user_123',
      fileName: 'Quote Sheet (final).PDF',
      nowMs: 1_700_000_000_000
    })).not.toBe(key);
    expect(isSafeAttachmentStorageKey(key)).toBe(true);
    expect(isSafeAttachmentStorageKey('../etc/passwd')).toBe(false);
    expect(isSafeAttachmentStorageKey('local\\escape')).toBe(false);
  });
});
