import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as chat from '../database/src/conversations';
import * as s from '../database/src/schema';
import { createSupportTicket } from '../database/src/support-tickets';

describe('buyer and provider conversations', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof s>>;

  beforeAll(async () => {
    client = new PGlite();
    const dir = join(process.cwd(), 'database', 'drizzle');
    for (const file of readdirSync(dir).filter((n) => /^\d+_.*\.sql$/.test(n)).sort()) {
      await client.exec(readFileSync(join(dir, file), 'utf8'));
    }
    db = drizzle(client, { schema: s });
    const people = [
      { id: 'buyer', kind: 'customer' },
      { id: 'provider', kind: 'provider' },
      { id: 'ops', kind: 'platform' },
      { id: 'outsider', kind: 'customer' }
    ];
    await db.insert(s.user).values([
      ...people.map((p) => ({ id: p.id, name: p.id, email: `${p.id}@example.test`, emailVerified: true })),
      ...['new-provider', 'legacy-provider', 'replied-provider', 'personal-buyer'].map((id) => ({
        id, name: id, email: `${id}@example.test`, emailVerified: true
      }))
    ]);
    await db.insert(s.organization).values(people.map((p) => ({
      id: `${p.id}-org`, name: p.id, slug: `${p.id}-org`, kind: p.kind, createdAt: new Date()
    })));
    await db.insert(s.member).values(people.map((p) => ({
      id: `m-${p.id}`, organizationId: `${p.id}-org`, userId: p.id, role: 'owner'
    })));
  }, 120000);

  afterAll(async () => { await client?.close(); });

  async function addProvider(id: string) {
    await db.insert(s.organization).values({
      id: `${id}-org`, name: id, slug: `${id}-org`, kind: 'provider', createdAt: new Date()
    });
    await db.insert(s.member).values({ id: `m-${id}`, organizationId: `${id}-org`, userId: id, role: 'owner' });
  }

  it('sends separate buyer and provider welcomes and identifies each sender', async () => {
    const buyer = await chat.ensureWelcomeConversationForOrganization(db, {
      userId: 'buyer', organizationId: 'buyer-org', locale: 'ar'
    });
    const provider = await chat.ensureWelcomeConversationForUser(db, { userId: 'provider', locale: 'ar' });
    expect(buyer.status).toBe('created');
    expect(provider.status).toBe('created');
    if (!('conversationId' in buyer) || !buyer.conversationId || !('conversationId' in provider) || !provider.conversationId) {
      throw new Error('Expected welcome conversations');
    }
    await db.insert(s.conversationMessages).values([
      { conversationId: buyer.conversationId, authorUserId: 'buyer', body: 'I need cotton fabric' },
      { conversationId: buyer.conversationId, authorUserId: 'ops', body: 'We are reviewing your project' },
      { conversationId: provider.conversationId, authorUserId: 'provider', body: 'I uploaded my documents' }
    ]);

    const inbox = await chat.listMessagingInbox(db, { userId: 'ops', organizationId: 'ops-org', isStaff: true, limit: null });
    expect(inbox.rows.find((r) => r.id === buyer.conversationId)?.audience).toBe('buyer');
    expect(inbox.rows.find((r) => r.id === provider.conversationId)?.audience).toBe('provider');

    const b = await chat.getMessagingThread(db, { userId: 'ops', organizationId: 'ops-org', conversationId: buyer.conversationId });
    const p = await chat.getMessagingThread(db, { userId: 'ops', organizationId: 'ops-org', conversationId: provider.conversationId });
    if (b.status !== 'ok' || p.status !== 'ok') throw new Error('Expected threads');
    expect(b.thread.messages.map((m) => m.senderRole).sort()).toEqual(['buyer', 'ops', 'system']);
    expect(p.thread.messages.map((m) => m.senderRole).sort()).toEqual(['provider', 'system']);
    expect(p.thread.messages.find((m) => m.isSystemEvent)?.body).toContain('شبكة مزودي بلينكيرا');

    const denied = await chat.getMessagingThread(db, {
      userId: 'outsider', organizationId: 'outsider-org', conversationId: provider.conversationId
    });
    expect(denied.status).toBe('forbidden');
  });

  it('distinguishes both sides of a shared conversation and records support requester roles', async () => {
    const shared = await chat.createConversation(db, {
      userId: 'ops', type: 'BUYER_PROVIDER_TRANSACTION', subject: 'Fabric delivery',
      organizationId: 'buyer-org', counterpartyOrganizationId: 'provider-org', status: 'open',
      participants: [
        { userId: 'buyer', organizationId: 'buyer-org', participantRole: 'buyer' },
        { userId: 'provider', organizationId: 'provider-org', participantRole: 'provider' }
      ]
    });
    if (!shared.conversation) throw new Error('Expected shared conversation');
    await db.update(s.conversations).set({ unlockAllowed: true, unlockCanPost: true })
      .where(eq(s.conversations.id, shared.conversation.id));
    await db.insert(s.conversationMessages).values([
      { conversationId: shared.conversation.id, authorUserId: 'buyer', body: 'When will you deliver?' },
      { conversationId: shared.conversation.id, authorUserId: 'provider', body: 'On Sunday' }
    ]);
    const thread = await chat.getMessagingThread(db, {
      userId: 'provider', organizationId: 'provider-org', conversationId: shared.conversation.id
    });
    if (thread.status !== 'ok') throw new Error('Expected shared thread');
    expect(thread.thread.conversation.audience).toBe('both');
    expect(thread.thread.messages.find((m) => m.authorUserId === 'buyer')?.senderRole).toBe('buyer');
    expect(thread.thread.messages.find((m) => m.authorUserId === 'provider')?.senderRole).toBe('provider');

    const legacy = await chat.createConversation(db, {
      userId: 'provider', type: 'SUPPORT_TICKET', subject: 'Legacy support', organizationId: 'provider-org',
      participants: [{ userId: 'provider', organizationId: 'provider-org', participantRole: 'buyer' }]
    });
    if (!legacy.conversation) throw new Error('Expected legacy support');
    await db.insert(s.conversationMessages).values({
      conversationId: legacy.conversation.id, authorUserId: 'provider', body: 'Verification question'
    });
    const legacyThread = await chat.getMessagingThread(db, {
      userId: 'ops', organizationId: 'ops-org', conversationId: legacy.conversation.id
    });
    if (legacyThread.status !== 'ok') throw new Error('Expected legacy thread');
    expect(legacyThread.thread.conversation.audience).toBe('provider');
    expect(legacyThread.thread.messages[0]?.senderRole).toBe('provider');

    await db.insert(s.ticketCategories).values({ slug: 'general-test', label: 'General', active: true });
    const ticket = await createSupportTicket(db, {
      userId: 'provider', organizationId: 'provider-org', title: 'Provider verification',
      categorySlug: 'general-test', description: 'Please review my verification documents.'
    });
    expect(ticket.status).toBe('ok');
    const tickets = await db.select().from(s.supportTickets).where(eq(s.supportTickets.title, 'Provider verification'));
    const participants = await db.select().from(s.conversationParticipants)
      .where(eq(s.conversationParticipants.conversationId, tickets[0]!.conversationId!));
    expect(participants.find((p) => p.userId === 'provider')?.participantRole).toBe('provider');
  });

  it('makes older conversations and all provider organizations available to operations', async () => {
    const extra = Array.from({ length: 105 }, (_, i) => ({
      id: `extra-provider-${i}`, name: `Provider ${i}`, slug: `extra-provider-${i}`, kind: 'provider', createdAt: new Date()
    }));
    await db.insert(s.organization).values(extra);
    await db.insert(s.conversations).values(extra.map((o) => ({
      type: 'PROJECT_PROVIDER_OPERATIONS', subject: 'Provider conversation', organizationId: o.id, createdByUserId: 'ops'
    })));
    const recent = await chat.listMessagingInbox(db, { userId: 'ops', organizationId: 'ops-org', isStaff: true });
    const full = await chat.listMessagingInbox(db, { userId: 'ops', organizationId: 'ops-org', isStaff: true, limit: null });
    expect(recent.rows).toHaveLength(80);
    expect(full.rows.length).toBeGreaterThan(105);
    const organizations = await chat.listOrganizationsForMessaging(db, { userId: 'ops' });
    expect(organizations.rows.filter((o) => o.id.startsWith('extra-provider-'))).toHaveLength(105);
    await expect(chat.listOrganizationsForMessaging(db, { userId: 'buyer' }))
      .resolves.toEqual({ status: 'forbidden', rows: [] });
  });

  it('welcomes providers before onboarding and reuses that welcome for their organization', async () => {
    const welcome = await chat.ensureWelcomeConversationForUser(db, {
      userId: 'new-provider', userName: 'Ali', locale: 'en', intent: 'provider'
    });
    if (!('conversationId' in welcome) || !welcome.conversationId) throw new Error('Expected welcome');
    const direct = await chat.getUserDirectThread(db, { userId: 'new-provider', conversationId: welcome.conversationId });
    if (direct.status !== 'ok') throw new Error('Expected direct thread');
    expect(direct.thread.conversation.audience).toBe('provider');
    expect(direct.thread.messages[0]?.senderRole).toBe('system');
    expect(direct.thread.messages[0]?.body).toContain('Blinkera Provider Network');

    await addProvider('new-provider');
    const organizationWelcome = await chat.ensureWelcomeConversationForOrganization(db, {
      userId: 'new-provider', organizationId: 'new-provider-org', locale: 'en'
    });
    expect(organizationWelcome).toEqual({ status: 'exists', conversationId: welcome.conversationId });
    const inbox = await chat.listMessagingInbox(db, {
      userId: 'new-provider', organizationId: 'new-provider-org', isStaff: false
    });
    expect(inbox.rows).toHaveLength(1);
    expect(inbox.rows[0]?.audience).toBe('provider');

    await expect(chat.ensureWelcomeConversationForUser(db, { userId: 'ops' }))
      .resolves.toEqual({ status: 'skipped' });
  });

  it('corrects unanswered legacy buyer welcomes for providers and preserves conversations with replies', async () => {
    const legacy = await chat.ensureWelcomeConversationForUser(db, { userId: 'legacy-provider', locale: 'ar' });
    const replied = await chat.ensureWelcomeConversationForUser(db, { userId: 'replied-provider', locale: 'en' });
    const buyer = await chat.ensureWelcomeConversationForUser(db, { userId: 'personal-buyer', locale: 'en' });
    if (!('conversationId' in legacy) || !legacy.conversationId
      || !('conversationId' in replied) || !replied.conversationId
      || !('conversationId' in buyer) || !buyer.conversationId) throw new Error('Expected welcomes');
    await db.insert(s.conversationMessages).values({
      conversationId: replied.conversationId, authorUserId: 'replied-provider', body: 'I need help'
    });
    await addProvider('legacy-provider');
    await addProvider('replied-provider');
    await chat.repairLegacyProviderWelcomes(db);
    await chat.repairLegacyProviderWelcomes(db);

    const fixed = await chat.getUserDirectThread(db, { userId: 'legacy-provider', conversationId: legacy.conversationId });
    const kept = await chat.getUserDirectThread(db, { userId: 'replied-provider', conversationId: replied.conversationId });
    const personal = await chat.getUserDirectThread(db, { userId: 'personal-buyer', conversationId: buyer.conversationId });
    if (fixed.status !== 'ok' || kept.status !== 'ok' || personal.status !== 'ok') throw new Error('Expected threads');
    expect(fixed.thread.conversation.audience).toBe('provider');
    expect(fixed.thread.messages[0]?.body).toContain('شبكة مزودي بلينكيرا');
    expect(kept.thread.messages).toHaveLength(2);
    expect(kept.thread.messages.find((m) => m.isSystemEvent)?.body).toContain('Create your first project');
    expect(personal.thread.conversation.audience).toBe('buyer');
  });

  it('lets operations browse every directory page and filter buyers and providers', async () => {
    const { getPlatformAdminDirectory } = await import('../database/src/platform-admin');
    await db.insert(s.user).values(Array.from({ length: 65 }, (_, i) => ({
      id: `directory-${i}`, name: `Directory person ${i}`, email: `directory-${i}@example.test`, emailVerified: true
    })));
    const first = await getPlatformAdminDirectory(db, { userId: 'ops', page: 1 });
    const second = await getPlatformAdminDirectory(db, { userId: 'ops', page: 2 });
    if (first.status !== 'ok' || second.status !== 'ok') throw new Error('Expected directory');
    expect(first.users).toHaveLength(60);
    expect(first.users.length + second.users.length).toBe(first.directoryPagination.users);
    expect(second.users.some((u) => first.users.some((f) => f.id === u.id))).toBe(false);

    const providers = await getPlatformAdminDirectory(db, { userId: 'ops', kind: 'provider', search: 'legacy-provider' });
    if (providers.status !== 'ok') throw new Error('Expected filtered directory');
    expect(providers.users.map((u) => u.id)).toEqual(['legacy-provider']);
    expect(providers.organizations.map((o) => o.id)).toEqual(['legacy-provider-org']);

    const buyers = await getPlatformAdminDirectory(db, { userId: 'ops', kind: 'customer', search: 'legacy-provider' });
    if (buyers.status !== 'ok') throw new Error('Expected filtered directory');
    expect(buyers.users).toHaveLength(0);
    await expect(getPlatformAdminDirectory(db, { userId: 'buyer', page: 1 }))
      .resolves.toEqual({ status: 'forbidden' });
  });

  it('keeps email for reserved simulation addresses in the local outbox', async () => {
    const { deliverAuthEmail } = await import('../shared/auth/src/email-delivery');
    const result = await deliverAuthEmail(db, { mode: 'smtp' }, {
      recipient: 'person@company.example.com', purpose: 'verify_email', subject: 'Verify your email', body: 'Test verification'
    });
    expect(result).toEqual({ status: 'outbox' });
    const stored = await db.select().from(s.emailMessages).where(eq(s.emailMessages.recipient, 'person@company.example.com'));
    expect(stored).toHaveLength(1);
  });
});
