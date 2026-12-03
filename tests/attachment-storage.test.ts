import { describe, expect, it } from 'vitest';
import {
  buildLocalAttachmentStorageKey,
  isSafeAttachmentStorageKey,
  type AttachmentStoreMode
} from '../shared/domain/src/attachment-storage';

describe('attachment storage keys', () => {
  it('builds safe local keys and rejects traversal', () => {
    const key = buildLocalAttachmentStorageKey({
      userId: 'user_123',
      fileName: 'Quote Sheet (final).PDF',
      nowMs: 1_700_000_000_000
    });
    expect(key).toBe('local/user_123/1700000000000-quote-sheet-final-.pdf');
    expect(isSafeAttachmentStorageKey(key)).toBe(true);
    expect(isSafeAttachmentStorageKey('../etc/passwd')).toBe(false);
    expect(isSafeAttachmentStorageKey('local\\escape')).toBe(false);
  });

  it('accepts postgres store mode in the port union', () => {
    const mode: AttachmentStoreMode = 'postgres';
    expect(mode).toBe('postgres');
    expect(isSafeAttachmentStorageKey('profile-avatars/user_1/avatar.jpg')).toBe(true);
  });
});
