import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as chat from '../database/src/conversations';
import { countUnreadNotifications, listUserNotifications } from '../database/src/notifications';
import * as s from '../database/src/schema';

describe('optimized messaging and notification queries', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof s>>;
  const queries: string[] = [];
  const buyer = { userId: 'buyer', organizationId: 'buyer-org', isStaff: false };
  const provider = { userId: 'provider', organizationId: 'provider-org', isStaff: false };
  const staff = { userId: 'ops', organizationId: 'ops-org', isStaff: true };
  const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute));

  beforeAll(async () => {
    client = new PGlite();
    const dir = join(process.cwd(), 'database', 'drizzle');
    for (const file of readdirSync(dir).filter((n) => /^\d+_.*\.sql$/.test(n)).sort()) {
      await client.exec(readFileSync(join(dir, file), 'utf8'));
    }
    db = drizzle(client, {
      schema: s,
      logger: { logQuery(query) { queries.push(query); } }
    });
    const people = [
      { id: 'buyer', kind: 'customer' },
      { id: 'provider', kind: 'provider' },
      { id: 'ops', kind: 'platform' },
      { id: 'outsider', kind: 'customer' }
    ];
    await db.insert(s.user).values(people.map((p) => ({
      id: p.id, name: p.id, email: `${p.id}@example.test`, emailVerified: true
    })));
    await db.insert(s.organization).values(people.map((p) => ({
      id: `${p.id}-org`, name: p.id, slug: `${p.id}-org`, kind: p.kind, createdAt: new Date()
    })));
    await db.insert(s.member).values(people.map((p) => ({
      id: `m-${p.id}`, organizationId: `${p.id}-org`, userId: p.id, role: 'owner'
    })));
  }, 120000);

  beforeEach(async () => {
    await db.delete(s.conversations);
    await db.delete(s.notifications);
    queries.length = 0;
  });

  afterAll(async () => { await client?.close(); });

  async function conversation(values: Partial<typeof s.conversations.$inferInsert> = {}) {
    const [row] = await db.insert(s.conversations).values({
      type: 'PROJECT_BUYER_OPERATIONS',
      subject: 'Test conversation',
      organizationId: 'buyer-org',
      counterpartyOrganizationId: 'provider-org',
      createdByUserId: 'ops',
      updatedAt: at(0),
      ...values
    }).returning();
    if (!row) throw new Error('Expected conversation');
    return row.id;
  }

  async function message(conversationId: string, values: Partial<typeof s.conversationMessages.$inferInsert> = {}) {
    const [row] = await db.insert(s.conversationMessages).values({
      conversationId,
      authorUserId: 'ops',
      body: 'Message',
      createdAt: at(1),
      ...values
    }).returning();
    if (!row) throw new Error('Expected message');
    return row.id;
  }

  it('returns the latest visible message and preserves unread, deleted, archived, and manual states', async () => {
    const main = await conversation();
    const empty = await conversation();
    const internalOnly = await conversation();
    const archived = await conversation();
    const manual = await conversation();
    const internal = await conversation({ type: 'INTERNAL_OPERATIONS' });
    const foreign = await conversation({ organizationId: 'outsider-org', counterpartyOrganizationId: null });

    await message(main, { body: 'First', createdAt: at(1) });
    const read = await message(main, { body: 'Already read', createdAt: at(2) });
    await message(main, { body: 'Own message', authorUserId: 'buyer', createdAt: at(3) });
    await message(main, { body: 'Deleted content', createdAt: at(4), deletedAt: at(4) });
    await message(main, { body: 'Staff only', visibility: 'internal', createdAt: at(5) });
    await message(internalOnly, { body: 'Hidden', visibility: 'internal', createdAt: at(6) });
    await message(archived, { body: 'Archived unread' });
    await message(internal, { body: 'Internal operations' });
    await message(foreign, { body: 'Other tenant' });

    await db.insert(s.messageReads).values({ messageId: read, userId: 'buyer' });
    await db.insert(s.conversationUserStates).values([
      { conversationId: main, userId: 'buyer', markedUnread: true, pinnedAt: at(7) },
      { conversationId: archived, userId: 'buyer', archivedAt: at(7), markedUnread: true },
      { conversationId: manual, userId: 'buyer', markedUnread: true },
      { conversationId: empty, userId: 'provider', markedUnread: true }
    ]);

    queries.length = 0;
    const inbox = await chat.listMessagingInbox(db, { ...buyer, limit: null });
    expect(inbox.status).toBe('ok');
    expect(new Set(inbox.rows.map((r) => r.id))).toEqual(new Set([main, empty, internalOnly, archived, manual]));
    expect(inbox.rows[0]?.id).toBe(main);
    expect(inbox.rows.find((r) => r.id === main)).toMatchObject({
      lastMessageBody: null,
      lastMessageDeleted: true,
      lastMessageAt: at(4).toISOString(),
      updatedAt: at(4).toISOString(),
      unreadCount: 1,
      markedUnread: true
    });
    for (const id of [empty, internalOnly]) {
      expect(inbox.rows.find((r) => r.id === id)).toMatchObject({
        lastMessageBody: null,
        lastMessageAt: null,
        lastMessageDeleted: false,
        lastMessageIsSystem: false,
        updatedAt: at(0).toISOString(),
        unreadCount: 0
      });
    }
    expect(inbox.rows.find((r) => r.id === manual)?.unreadCount).toBe(1);
    expect(inbox.rows.find((r) => r.id === archived)).toMatchObject({
      unreadCount: 1, archivedAt: at(7).toISOString()
    });

    const messageQueries = queries.filter((q) => q.includes('from "conversation_messages"'));
    expect(messageQueries).toHaveLength(2);
    expect(messageQueries.some((q) => q.includes('lateral'))).toBe(true);
    expect(messageQueries.some((q) => q.includes('group by'))).toBe(true);

    queries.length = 0;
    await expect(chat.countUnreadMessagesForUser(db, buyer)).resolves.toBe(2);
    expect(queries.some((q) => q.includes('"body"'))).toBe(false);
    expect(queries.some((q) => q.includes('from "user_presence"'))).toBe(false);

    const opsInbox = await chat.listMessagingInbox(db, { ...staff, limit: null });
    expect(opsInbox.rows.find((r) => r.id === main)).toMatchObject({
      lastMessageBody: 'Staff only', lastMessageDeleted: false, unreadCount: 1
    });

    const providerInbox = await chat.listMessagingInbox(db, provider);
    expect(providerInbox.rows.find((r) => r.id === main)?.unreadCount).toBe(3);
    expect(providerInbox.rows.find((r) => r.id === empty)?.unreadCount).toBe(1);

    await message(main, { body: 'System update', isSystemEvent: true, createdAt: at(8) });
    const updated = await chat.listMessagingInbox(db, buyer);
    expect(updated.rows.find((r) => r.id === main)).toMatchObject({
      lastMessageBody: 'System update', lastMessageIsSystem: true, lastMessageDeleted: false, unreadCount: 2
    });
  });

  it('denies unauthorized inbox and badge access', async () => {
    const id = await conversation();
    await message(id);
    const outsider = { userId: 'outsider', organizationId: 'buyer-org', isStaff: false };
    await expect(chat.listMessagingInbox(db, outsider)).resolves.toEqual({ status: 'forbidden', rows: [] });
    await expect(chat.countUnreadMessagesForUser(db, outsider)).resolves.toBe(0);
    await expect(chat.countUnreadMessagesForUser(db, { ...buyer, isStaff: true })).resolves.toBe(0);
    await expect(chat.markConversationRead(db, { ...outsider, conversationId: id }))
      .resolves.toMatchObject({ status: 'forbidden' });
    await expect(chat.markConversationRead(db, { ...buyer, conversationId: randomUUID() }))
      .resolves.toMatchObject({ status: 'not_found' });

    const locked = await conversation({ type: 'BUYER_PROVIDER_TRANSACTION', status: 'locked', unlockAllowed: false });
    await message(locked);
    await expect(chat.markConversationRead(db, { ...buyer, conversationId: locked }))
      .resolves.toMatchObject({ status: 'locked' });
    expect(await db.select().from(s.messageReads)).toEqual([]);
  });

  it('limits badge counts to the same 60 most recently updated conversations', async () => {
    const ids = Array.from({ length: 61 }, () => randomUUID());
    await db.insert(s.conversations).values(ids.map((id, i) => ({
      id,
      type: 'PROJECT_BUYER_OPERATIONS',
      subject: `Conversation ${i}`,
      organizationId: 'buyer-org',
      createdByUserId: 'ops',
      updatedAt: at(i)
    })));
    await db.insert(s.conversationMessages).values(ids.map((conversationId) => ({
      conversationId, authorUserId: 'provider', body: 'Unread'
    })));
    await db.insert(s.conversationUserStates).values({
      conversationId: ids[60]!, userId: 'buyer', archivedAt: at(100)
    });

    await expect(chat.countUnreadMessagesForUser(db, buyer)).resolves.toBe(59);
    await expect(chat.countUnreadMessagesForUser(db, staff)).resolves.toBe(60);
    const inbox = await chat.listMessagingInbox(db, { ...buyer, limit: 60 });
    expect(inbox.rows.reduce((sum, row) => sum + (row.archivedAt ? 0 : row.unreadCount), 0)).toBe(59);
    const full = await chat.listMessagingInbox(db, { ...buyer, limit: null });
    expect(full.rows).toHaveLength(61);
  });

  it('bulk marks receipts, preserves existing receipts, and keeps full thread history', async () => {
    const id = await conversation();
    const other = await conversation();
    const otherMessage = await message(other);
    const inserted = await db.insert(s.conversationMessages).values(
      Array.from({ length: 120 }, (_, i) => ({
        conversationId: id,
        authorUserId: 'ops',
        body: `History ${i}`,
        createdAt: at(i),
        visibility: i === 119 ? 'internal' : 'customer_visible',
        deletedAt: i === 118 ? at(118) : null
      }))
    ).returning({ id: s.conversationMessages.id });
    const first = inserted[0]!.id;
    await db.insert(s.messageReads).values([
      { messageId: first, userId: 'buyer', readAt: at(1) },
      { messageId: first, userId: 'provider', readAt: at(2) }
    ]);
    await db.insert(s.conversationUserStates).values({
      conversationId: id, userId: 'buyer', markedUnread: true
    });

    queries.length = 0;
    await expect(chat.markConversationRead(db, { ...buyer, conversationId: id })).resolves.toEqual({ status: 'ok' });
    expect(queries.filter((q) => q.includes('"message_reads"'))).toHaveLength(1);

    const receipts = await db.select().from(s.messageReads).where(eq(s.messageReads.userId, 'buyer'));
    expect(new Set(receipts.map((r) => r.messageId))).toEqual(new Set(inserted.map((m) => m.id)));
    expect(receipts.some((r) => r.messageId === otherMessage)).toBe(false);
    expect(receipts.find((r) => r.messageId === first)?.readAt).toEqual(at(1));

    const [manual] = await db.select().from(s.conversationUserStates)
      .where(eq(s.conversationUserStates.conversationId, id));
    expect(manual?.markedUnread).toBe(true);

    const thread = await chat.getMessagingThread(db, { ...buyer, conversationId: id });
    if (thread.status !== 'ok') throw new Error('Expected thread');
    expect(thread.thread.messages).toHaveLength(119);
    expect(thread.thread.messages[0]?.body).toBe('History 0');
    expect(thread.thread.conversation.markedUnread).toBe(false);

    const after = await db.select().from(s.messageReads).where(eq(s.messageReads.userId, 'buyer'));
    expect(after).toHaveLength(120);
    expect(after.map((r) => r.id).sort()).toEqual(receipts.map((r) => r.id).sort());
    const providerReads = await db.select().from(s.messageReads)
      .where(and(eq(s.messageReads.userId, 'provider'), eq(s.messageReads.messageId, first)));
    expect(providerReads[0]?.readAt).toEqual(at(2));

    const empty = await conversation();
    await expect(chat.markConversationRead(db, { ...buyer, conversationId: empty })).resolves.toEqual({ status: 'ok' });
  });

  it('combines notification counts while preserving recipient and view filters', async () => {
    const past = new Date(Date.now() - 60_000);
    const future = new Date(Date.now() + 60 * 60_000);
    const base = { recipientUserId: 'buyer', kind: 'dispute_updated', title: 'Notice', body: 'Body', href: '/en/notifications' };
    const variants: Partial<typeof s.notifications.$inferInsert>[] = [
      {},
      { readAt: past },
      { pinnedAt: past },
      { snoozedUntil: future, pinnedAt: past },
      { snoozedUntil: past },
      { archivedAt: past, pinnedAt: past },
      { archivedAt: past, snoozedUntil: future },
      { deletedAt: past, pinnedAt: past },
      { kind: 'conversation_message', pinnedAt: past },
      { recipientUserId: 'provider', pinnedAt: past }
    ];
    await db.insert(s.notifications).values(variants.map((v) => ({ ...base, ...v })));

    queries.length = 0;
    const result = await listUserNotifications(db, { userId: 'buyer', limit: 100 });
    expect(result.counts).toEqual({ inbox: 4, unread: 3, saved: 3, snoozed: 2, archived: 2 });
    expect(result.unreadCount).toBe(3);
    expect(result.rows).toHaveLength(4);
    expect(queries.filter((q) => q.includes('count('))).toHaveLength(1);
    await expect(countUnreadNotifications(db, { userId: 'buyer' })).resolves.toBe(3);

    for (const view of ['inbox', 'unread', 'saved', 'snoozed', 'archived'] as const) {
      const listed = await listUserNotifications(db, { userId: 'buyer', limit: 100, view });
      expect(listed.rows).toHaveLength(result.counts[view]);
      expect(listed.counts).toEqual(result.counts);
    }
    const none = await listUserNotifications(db, { userId: 'outsider', limit: 10 });
    expect(none.counts).toEqual({ inbox: 0, unread: 0, saved: 0, snoozed: 0, archived: 0 });
  });
});
