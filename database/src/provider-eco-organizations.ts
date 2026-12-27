import { randomUUID } from 'node:crypto';
import { and, desc, eq, gt } from 'drizzle-orm';
import { z } from 'zod';
import { roleAllows } from '@blinkera/domain/authorization';
import * as s from './schema';
import {
  audit, conflict, deny, ensureProvider, invalid, loadProviderBundle, lockKey, membershipOf, missing, requireProvider,
  type EcoActor, type EcoDb
} from './provider-eco-core';

export async function initializeEcoProvider(
  db: EcoDb,
  userId: string,
  organizationId: string,
  entityKind: 'individual' | 'organization'
) {
  return db.transaction(async (tx) => {
    const access = await requireProvider(tx, { userId, organizationId }, 'manage');
    await ensureProvider(tx, organizationId, userId);
    const [org] = await tx.select().from(s.organization).where(eq(s.organization.id, organizationId)).limit(1);
    await tx.insert(s.providerBusinessIdentity).values({
      organizationId,
      entityKind,
      displayName: org!.name,
      createdBy: access.userId
    }).onConflictDoNothing();
    await audit(tx, {
      organizationId, actorUserId: userId, action: 'provider.registered',
      details: { entityKind }
    });
    return { organizationId };
  });
}

export async function listEcoProviderInvitations(db: EcoDb, userId: string) {
  const [user] = await db.select().from(s.user).where(eq(s.user.id, userId)).limit(1);
  if (!user || !user.emailVerified) return deny();
  const rows = await db.select({
    id: s.invitation.id,
    email: s.invitation.email,
    role: s.invitation.role,
    organizationId: s.organization.id,
    organizationName: s.organization.name,
    expiresAt: s.invitation.expiresAt
  }).from(s.invitation)
    .innerJoin(s.organization, eq(s.organization.id, s.invitation.organizationId))
    .where(and(
      eq(s.invitation.status, 'pending'),
      eq(s.organization.kind, 'provider'),
      gt(s.invitation.expiresAt, new Date())
    ));
  return rows.filter((r) => r.email.toLowerCase() === user.email.toLowerCase());
}

export async function acceptEcoProviderInvitation(db: EcoDb, userId: string, invitationId: string) {
  return db.transaction(async (tx) => {
    await lockKey(tx, `invitation:${invitationId}`);
    const [user] = await tx.select().from(s.user).where(eq(s.user.id, userId)).limit(1);
    const [invite] = await tx.select().from(s.invitation).where(eq(s.invitation.id, invitationId)).limit(1);
    if (!user || !invite || !user.emailVerified || invite.email.toLowerCase() !== user.email.toLowerCase()) {
      return missing('Invitation not found.');
    }
    if (invite.status !== 'pending' || invite.expiresAt <= new Date()) return conflict('This invitation is no longer valid.');
    const [org] = await tx.select().from(s.organization).where(eq(s.organization.id, invite.organizationId)).limit(1);
    if (!org || org.kind !== 'provider') return missing('Invitation not found.');
    const role = invite.role ?? 'member';
    if (!['admin', 'member', 'finance'].includes(role)) return deny('This invitation role is not supported.');
    await tx.insert(s.member).values({
      id: randomUUID(), organizationId: org.id, userId, role
    }).onConflictDoNothing();
    await tx.update(s.invitation).set({ status: 'accepted' }).where(eq(s.invitation.id, invitationId));
    await audit(tx, {
      organizationId: org.id, actorUserId: userId, action: 'organization.member_joined',
      details: { role }
    });
    return { organizationId: org.id };
  });
}

export async function getEcoTeam(db: EcoDb, actor: EcoActor) {
  const member = await membershipOf(db, actor.userId, actor.organizationId);
  const finance = member?.role.split(',').map((role) => role.trim()).includes('finance');
  const access = await requireProvider(db, actor, finance ? 'finance' : 'read');
  const members = await db.select({
    id: s.member.id, userId: s.user.id, name: s.user.name, email: s.user.email, role: s.member.role
  }).from(s.member).innerJoin(s.user, eq(s.user.id, s.member.userId))
    .where(eq(s.member.organizationId, access.organizationId));
  const invitations = access.manager
    ? await db.select().from(s.invitation).where(and(
        eq(s.invitation.organizationId, access.organizationId),
        eq(s.invitation.status, 'pending')
      )).orderBy(desc(s.invitation.createdAt))
    : [];
  const bundle = await loadProviderBundle(db, access.organizationId);
  return {
    entityKind: bundle.records.identity[0]!.data.entityKind ?? 'organization',
    members: members.map((m) => ({ ...m, email: access.manager || m.userId === actor.userId ? m.email : '' })),
    invitations: invitations.map((i) => ({ id: i.id, email: i.email, role: i.role, expiresAt: i.expiresAt }))
  };
}

export async function createEcoTeamInvitation(db: EcoDb, actor: EcoActor, emailInput: string, role: string) {
  const access = await requireProvider(db, actor, 'manage');
  if (!roleAllows(access.role, 'member:invite')) return deny();
  const parsed = z.email().safeParse(emailInput.trim().toLowerCase());
  if (!parsed.success) return invalid('Enter a valid email address.');
  if (!['admin', 'member', 'finance'].includes(role)) return invalid('Select a valid role.');
  const bundle = await loadProviderBundle(db, access.organizationId);
  if (bundle.records.identity[0]!.data.entityKind === 'individual') {
    return conflict('Change the profile to an organization before inviting team members.');
  }
  const [existing] = await db.select().from(s.invitation).where(and(
    eq(s.invitation.organizationId, access.organizationId),
    eq(s.invitation.email, parsed.data),
    eq(s.invitation.status, 'pending'),
    gt(s.invitation.expiresAt, new Date())
  )).limit(1);
  if (existing) return conflict('An invitation is already pending for this email.');
  const id = randomUUID();
  await db.insert(s.invitation).values({
    id,
    organizationId: access.organizationId,
    email: parsed.data,
    role,
    status: 'pending',
    expiresAt: new Date(Date.now() + 7 * 86400000),
    inviterId: actor.userId
  });
  await audit(db, {
    organizationId: access.organizationId, actorUserId: actor.userId,
    action: 'organization.invitation_created', details: { role }
  });
  return { id };
}

export async function cancelEcoTeamInvitation(db: EcoDb, actor: EcoActor, id: string) {
  const access = await requireProvider(db, actor, 'manage');
  const [row] = await db.update(s.invitation).set({ status: 'canceled' }).where(and(
    eq(s.invitation.id, id),
    eq(s.invitation.organizationId, access.organizationId),
    eq(s.invitation.status, 'pending')
  )).returning();
  if (!row) return missing();
  await audit(db, { organizationId: access.organizationId, actorUserId: actor.userId, action: 'organization.invitation_canceled' });
  return { id };
}
