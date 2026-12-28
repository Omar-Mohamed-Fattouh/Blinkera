import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  detail: vi.fn(),
  post: vi.fn(),
  add: vi.fn(),
  thread: vi.fn(),
  download: vi.fn(),
  emit: vi.fn()
}));

vi.mock('../shared/config/src/env', () => ({
  parseDatabaseEnvironment: () => ({ DATABASE_URL: 'unused' })
}));
vi.mock('../database/src/index', () => ({
  getDatabase: () => ({
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) })
  })
}));
vi.mock('../database/src/conversations', () => ({
  addMessageAttachment: mocks.add,
  getConversationDetail: mocks.detail,
  getMessagingThread: mocks.thread,
  postConversationMessage: mocks.post,
  getMessageAttachmentForDownload: mocks.download
}));
vi.mock('../frontend/src/lib/server/organization-session', () => ({
  readVerifiedAccount: async () => ({ status: 'ready', userId: 'user-1' }),
  readActiveOrganization: async () => ({ status: 'ready', organizationId: 'org-1' })
}));
vi.mock('../frontend/src/lib/server/realtime-bus', () => ({ emitRealtimeEvent: mocks.emit }));

import { POST } from '../frontend/src/app/api/messages/[conversationId]/route';
import { GET } from '../frontend/src/app/api/attachments/[attachmentId]/route';
import { createLocalAttachmentStore } from '../frontend/src/lib/server/local-attachment-store';
import { readBoundedUploadRequest } from '../frontend/src/lib/server/upload-request';
import {
  buildLocalAttachmentStorageKey,
  resolveDiscoveryUploadMime,
  verifyMessageAttachment
} from '../shared/domain/src/attachment-storage';

const conversationId = '11111111-1111-4111-8111-111111111111';
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

describe('message attachment security', () => {
  let root: string;

  beforeEach(() => {
    vi.resetAllMocks();
    root = mkdtempSync(join(tmpdir(), 'blinkera-upload-test-'));
    vi.stubEnv('BLINKERA_ATTACHMENT_ROOT', root);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.detail.mockResolvedValue({ status: 'ok', canPost: true });
    mocks.post.mockResolvedValue({ status: 'ok', message: { id: 'message-1' }, notifyOrgIds: [] });
    mocks.add.mockResolvedValue({ status: 'ok' });
    mocks.thread.mockResolvedValue({ status: 'ok', thread: { messages: [] } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  function upload(files: File[]) {
    const form = new FormData();
    form.set('body', 'Attached files');
    for (const file of files) form.append('files', file);
    return POST(
      new Request(`http://localhost/api/messages/${conversationId}`, { method: 'POST', body: form }),
      { params: Promise.resolve({ conversationId }) }
    );
  }

  const image = () => new File([png], 'image.png', { type: 'image/png' });
  const storedFiles = () => readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile()).map((entry) => entry.name);

  it('rejects unauthorized uploads and mismatched content before writing', async () => {
    mocks.detail.mockResolvedValueOnce({ status: 'forbidden' });
    expect((await upload([image()])).status).toBe(403);

    const fake = new File(['not an image'], 'fake.png', { type: 'image/png' });
    expect((await upload([image(), fake])).status).toBe(400);
    expect(storedFiles()).toEqual([]);
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('stores same-named files separately and never overwrites an existing object', async () => {
    expect((await upload([image(), image()])).status).toBe(201);
    expect(mocks.add).toHaveBeenCalledTimes(2);
    const keys = mocks.add.mock.calls.map((call) => (call[1] as { storageKey: string }).storageKey);
    expect(new Set(keys).size).toBe(2);

    const store = createLocalAttachmentStore();
    const storageKey = buildLocalAttachmentStorageKey({ userId: 'user-1', fileName: 'a.txt', nowMs: 1 });
    const original = { storageKey, bytes: new TextEncoder().encode('original'), mimeType: 'text/plain', fileName: 'a.txt' };
    await expect(store.put(original)).resolves.toEqual({ status: 'ok' });
    await expect(store.put({ ...original, bytes: new TextEncoder().encode('replacement') }))
      .resolves.toMatchObject({ status: 'invalid' });
    const read = await store.get(storageKey);
    expect(read.status === 'ok' && new TextDecoder().decode(read.object.bytes)).toBe('original');
  });

  it('cleans up files and reports failed message or attachment persistence', async () => {
    mocks.post.mockResolvedValueOnce({ status: 'forbidden' });
    expect((await upload([image()])).status).toBe(403);
    expect(storedFiles()).toEqual([]);

    mocks.add.mockResolvedValueOnce({ status: 'invalid' });
    const partial = await upload([image()]);
    expect(partial.status).toBe(500);
    expect(await partial.json()).toMatchObject({ partial: true, failedAttachments: ['image.png'] });
    expect(storedFiles()).toEqual([]);
  });

  it('reports unavailable storage without creating a message', async () => {
    vi.stubEnv('BLINKERA_ATTACHMENT_ROOT', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect((await upload([image()])).status).toBe(503);
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('limits declared and streamed request sizes', async () => {
    const declared = new Request('http://localhost', {
      method: 'POST', body: 'abc', headers: { 'content-length': '100' }
    });
    await expect(readBoundedUploadRequest(declared, 10)).rejects.toMatchObject({ name: 'UploadRequestTooLargeError' });
    const streamed = new Request('http://localhost', { method: 'POST', body: '01234567890' });
    await expect(readBoundedUploadRequest(streamed, 10)).rejects.toMatchObject({ name: 'UploadRequestTooLargeError' });

    const form = new FormData();
    form.set('file', image());
    const bounded = await readBoundedUploadRequest(
      new Request('http://localhost', { method: 'POST', body: form }), 10_000
    );
    expect((await bounded.formData()).get('file')).toBeInstanceOf(File);
  });

  it('serves verified media safely and returns errors for missing files', async () => {
    const store = createLocalAttachmentStore();
    const storageKey = buildLocalAttachmentStorageKey({ userId: 'user-1', fileName: 'image.png' });
    await store.put({ storageKey, bytes: png, mimeType: 'image/png', fileName: 'image.png' });
    const attachment = { storageKey, mimeType: 'image/png', fileName: 'صورة\r\n.png' };
    mocks.download.mockResolvedValue({ status: 'ok', attachment });
    const get = () => GET(new Request('http://localhost'), {
      params: Promise.resolve({ attachmentId: 'attachment-1' })
    });

    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy')).toContain('sandbox');
    expect(response.headers.get('content-disposition')).toContain('filename*=UTF-8');

    mocks.download.mockResolvedValue({ status: 'ok', attachment: { ...attachment, mimeType: 'application/pdf' } });
    const mismatch = await get();
    expect(mismatch.headers.get('content-type')).toBe('application/octet-stream');
    expect(mismatch.headers.get('content-disposition')).toMatch(/^attachment;/);

    await store.delete!(storageKey);
    const missing = await get();
    expect(missing.status).toBe(404);
    expect(await missing.text()).not.toContain(storageKey);
  });

  it('uses exact discovery MIME types and supports browser voice recordings', () => {
    expect(resolveDiscoveryUploadMime('notes.txt', 'text/html')).toBeNull();
    expect(resolveDiscoveryUploadMime('notes.md', '')).toBe('text/markdown');
    expect(resolveDiscoveryUploadMime('image.svg', 'image/svg+xml')).toBeNull();
    expect(verifyMessageAttachment(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0]), 'audio/webm;codecs=opus'))
      .toEqual({ ok: true, mimeType: 'audio/webm' });
    expect(verifyMessageAttachment(new TextEncoder().encode('<svg onload="alert(1)">'), 'image/png'))
      .toEqual({ ok: false });
  });
});
