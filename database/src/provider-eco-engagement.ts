import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, isNotNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { roleAllows } from '@blinkera/domain/authorization';
import { agreementIntermediaryDisclosure } from '@blinkera/domain/negotiations';
import { disputeCategories } from '@blinkera/domain/disputes';
import { sanitizeOpportunityText } from '@blinkera/domain/provider-commercial';
import { validDate } from '@blinkera/domain/provider-ecosystem';
import * as s from './schema';
import {
  audit, conflict, deny, ensureProvider, invalid, isOps, loadProviderBundle,
  lockKey, membershipOf, missing, notifyOrg, notifyOps, requireOps, requireProvider,
  type EcoActor, type EcoDb
} from './provider-eco-core';
import { assertProviderFees, getDealContext } from './provider-eco-commercial';
import { saveProviderRecordTx, wrapValidation } from './provider-eco-profile';

async function notifyParties(
  db: EcoDb,
  context: Awaited<ReturnType<typeof getDealContext>>,
  actor: EcoActor,
  title: string
) {
  for (const organizationId of [context.proposal.providerOrganizationId, context.buyerOrganizationId]) {
    await notifyOrg(db, {
      organizationId,
      title,
      body: context.opportunity.title,
      href: `/provider-deals/${context.proposal.id}`,
      actorUserId: actor.userId
    });
  }
}

async function ensureConversation(db: EcoDb, context: Awaited<ReturnType<typeof getDealContext>>, actor: EcoActor, threadId: string) {
  const [existing] = await db.select().from(s.conversations)
    .where(eq(s.conversations.sourceNegotiationThreadId, threadId)).limit(1);
  if (existing) return existing.id;
  const [conversation] = await db.insert(s.conversations).values({
    type: 'BUYER_PROVIDER_TRANSACTION',
    subject: context.opportunity.title.slice(0, 200),
    organizationId: context.buyerOrganizationId,
    counterpartyOrganizationId: context.proposal.providerOrganizationId,
    projectId: context.opportunity.projectId,
    opportunityId: context.opportunity.id,
    proposalId: context.proposal.id,
    sourceNegotiationThreadId: threadId,
    status: 'open',
    unlockStage: 'shortlisted',
    unlockAllowed: true,
    unlockCanPost: true,
    unlockReason: 'Negotiation opened for a shortlisted proposal.',
    shortlistClarificationEnabled: true,
    createdByUserId: actor.userId
  }).returning();
  await db.insert(s.conversationParticipants).values([
    { conversationId: conversation!.id, organizationId: context.buyerOrganizationId, participantRole: 'buyer' },
    { conversationId: conversation!.id, organizationId: context.proposal.providerOrganizationId, participantRole: 'provider' }
  ]);
  return conversation!.id;
}

export async function postEcoNegotiation(
  db: EcoDb,
  actor: EcoActor,
  proposalId: string,
  bodyInput: string,
  fileIds: string[] = []
) {
  const body = bodyInput.trim();
  if (body.length < 1 || body.length > 2000) invalid('Enter a message of up to 2000 characters.');
  return db.transaction(async (tx) => {
    const context = await getDealContext(tx, actor, proposalId);
    if (context.access.kind !== 'platform' && !roleAllows(context.access.role, 'negotiation:post')) deny();
    if (context.access.kind === 'provider') await requireProvider(tx, actor, 'respond');
    if (!['shortlisted', 'accepted'].includes(context.proposal.status)) {
      conflict('Negotiation is available after the proposal is shortlisted.');
    }
    await lockKey(tx, `proposal:${context.proposal.providerOrganizationId}:${context.opportunity.id}`);
    await lockKey(tx, `deal:${proposalId}`);
    const [currentProposal] = await tx.select({ status: s.proposals.status }).from(s.proposals)
      .where(eq(s.proposals.id, proposalId)).limit(1);
    if (!currentProposal || !['shortlisted', 'accepted'].includes(currentProposal.status)) {
      conflict('Negotiation is available after the proposal is shortlisted.');
    }
    let [thread] = await tx.select().from(s.negotiationThreads).where(eq(s.negotiationThreads.proposalId, proposalId)).limit(1);
    if (!thread) {
      [thread] = await tx.insert(s.negotiationThreads).values({ proposalId, createdByUserId: actor.userId }).returning();
    }
    if (thread!.status !== 'open') conflict('This negotiation is closed.');

    const attachments = [];
    for (const fileId of fileIds) {
      const [file] = await tx.select().from(s.providerFiles).where(eq(s.providerFiles.id, fileId)).limit(1);
      if (!file || file.deletedAt || file.organizationId !== context.proposal.providerOrganizationId ||
          file.entityType === 'documents' || context.access.kind !== 'provider') {
        return deny('This attachment cannot be shared in the negotiation.');
      }
      if (file.entityType !== 'proposal' || file.entityId !== proposalId) {
        return deny('Only attachments belonging to this proposal can be shared here.');
      }
      if (file.visibility !== 'shared' || !Array.isArray(file.sharedOrganizationIds) ||
          !(file.sharedOrganizationIds as string[]).includes(context.buyerOrganizationId)) {
        return deny('Share the attachment with this buyer before sending it.');
      }
      attachments.push(file);
    }

    const safeBody = context.access.kind === 'customer' ? sanitizeOpportunityText(body) : body;
    const attachmentText = attachments.length
      ? '\n' + attachments.map((f) => `${f.fileName}: /api/provider-ecosystem/files/${f.id}`).join('\n')
      : '';
    const finalBody = (safeBody + attachmentText).slice(0, 2000);
    if (safeBody.length + attachmentText.length > 2000) invalid('The message and attachments are too long.');

    const [message] = await tx.insert(s.negotiationMessages).values({
      threadId: thread!.id,
      authorUserId: actor.userId,
      authorKind: context.access.kind,
      body: finalBody
    }).returning();
    await tx.update(s.negotiationThreads).set({ updatedAt: new Date() }).where(eq(s.negotiationThreads.id, thread!.id));

    const conversationId = await ensureConversation(tx, context, actor, thread!.id);
    await tx.insert(s.conversationMessages).values({
      conversationId,
      authorUserId: actor.userId,
      body: finalBody,
      visibility: 'customer_visible'
    });
    await tx.update(s.conversations).set({ updatedAt: new Date() }).where(eq(s.conversations.id, conversationId));
    await notifyParties(tx, context, actor, 'New negotiation message');
    return { threadId: thread!.id, messageId: message!.id, conversationId };
  });
}

export async function closeEcoNegotiation(db: EcoDb, actor: EcoActor, proposalId: string) {
  return db.transaction(async (tx) => {
    const context = await getDealContext(tx, actor, proposalId);
    if (context.access.kind !== 'platform' && !roleAllows(context.access.role, 'agreement:manage')) deny();
    const [thread] = await tx.select().from(s.negotiationThreads).where(eq(s.negotiationThreads.proposalId, proposalId)).limit(1);
    if (!thread) return missing();
    await tx.update(s.negotiationThreads).set({ status: 'closed', updatedAt: new Date() }).where(eq(s.negotiationThreads.id, thread.id));
    await tx.update(s.conversations).set({ status: 'read_only', updatedAt: new Date() })
      .where(eq(s.conversations.sourceNegotiationThreadId, thread.id));
    await audit(tx, {
      organizationId: context.proposal.providerOrganizationId,
      actorUserId: actor.userId,
      action: 'negotiation.closed',
      entityType: 'proposal',
      entityId: proposalId
    });
    await notifyParties(tx, context, actor, 'Negotiation closed');
    return { closed: true };
  });
}

export const agreementDraftSchema = z.object({
  proposalId: z.uuid(),
  title: z.string().trim().min(3).max(160),
  scopeSummary: z.string().trim().min(8).max(2000),
  commercialTerms: z.string().trim().min(8).max(2000),
  expectedCompletion: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null)
}).strict();

export async function createEcoAgreement(db: EcoDb, actor: EcoActor, raw: unknown) {
  try {
    const input = agreementDraftSchema.parse(raw);
    return await db.transaction(async (tx) => {
      const context = await getDealContext(tx, actor, input.proposalId);
      if (context.access.kind !== 'platform' && !roleAllows(context.access.role, 'agreement:manage')) deny();
      await lockKey(tx, `deal:${input.proposalId}`);
      if (!['shortlisted', 'accepted'].includes(context.proposal.status)) {
        conflict('An agreement requires a shortlisted proposal.');
      }
      if (input.expectedCompletion && !validDate(input.expectedCompletion)) invalid('Invalid completion date.');

      const existing = await tx.select({ agreement: s.agreements, lifecycle: s.providerAgreementLifecycle })
        .from(s.agreements)
        .leftJoin(s.providerAgreementLifecycle, eq(s.providerAgreementLifecycle.agreementId, s.agreements.id))
        .where(eq(s.agreements.proposalId, input.proposalId))
        .orderBy(desc(s.agreements.versionNumber));
      if (existing.some((a) => a.lifecycle?.completedAt)) conflict('This engagement is already completed.');

      // Supersede any pending draft; a previously accepted agreement remains in force
      // until both parties accept the amendment.
      await tx.update(s.agreements).set({ status: 'cancelled', updatedAt: new Date() }).where(and(
        eq(s.agreements.proposalId, input.proposalId),
        inArray(s.agreements.status, ['draft', 'pending_review'])
      ));

      const [buyer] = await tx.select().from(s.organization).where(eq(s.organization.id, context.buyerOrganizationId)).limit(1);
      const [provider] = await tx.select().from(s.organization).where(eq(s.organization.id, context.proposal.providerOrganizationId)).limit(1);
      const [agreement] = await tx.insert(s.agreements).values({
        proposalId: input.proposalId,
        versionNumber: (existing[0]?.agreement.versionNumber ?? 0) + 1,
        status: 'pending_review',
        title: input.title,
        scopeSummary: input.scopeSummary,
        commercialTerms: input.commercialTerms,
        customerPartyName: buyer!.name.slice(0, 160),
        providerPartyName: provider!.name.slice(0, 160),
        intermediaryDisclosure: agreementIntermediaryDisclosure(),
        createdByUserId: actor.userId
      }).returning();
      await tx.insert(s.providerAgreementLifecycle).values({
        agreementId: agreement!.id,
        proposalId: input.proposalId,
        proposalVersion: context.proposal.currentVersion,
        expectedCompletion: input.expectedCompletion
      });
      await commercialAudit(tx, actor, context.proposal.id, agreement!.id,
        existing.length ? 'agreement.amended' : 'agreement.drafted',
        existing.length ? 'Agreement amendment drafted.' : 'Agreement draft created.');
      await audit(tx, {
        organizationId: context.proposal.providerOrganizationId,
        actorUserId: actor.userId,
        action: existing.length ? 'agreement.amended' : 'agreement.drafted',
        entityType: 'proposal',
        entityId: input.proposalId,
        details: { agreementId: agreement!.id, version: agreement!.versionNumber }
      });
      await notifyParties(tx, context, actor, 'Agreement awaiting your review');
      return { agreementId: agreement!.id };
    });
  } catch (error) {
    return wrapValidation(error);
  }
}

async function commercialAudit(db: EcoDb, actor: EcoActor, proposalId: string, agreementId: string, eventKind: string, summary: string) {
  await db.insert(s.commercialAuditEvents).values({
    eventKind,
    agreementId,
    proposalId,
    actorUserId: actor.userId,
    summary
  });
}

export const agreementActionSchema = z.object({
  proposalId: z.uuid(),
  agreementId: z.uuid(),
  action: z.enum(['accept', 'reject', 'cancel', 'complete']),
  confirmed: z.literal(true),
  reason: z.string().trim().max(1000).default('')
}).strict();

export async function actOnEcoAgreement(db: EcoDb, actor: EcoActor, raw: unknown) {
  try {
    const input = agreementActionSchema.parse(raw);
    return await db.transaction(async (tx) => {
      const context = await getDealContext(tx, actor, input.proposalId);
      await lockKey(tx, `deal:${input.proposalId}`);
      const [agreement] = await tx.select().from(s.agreements).where(and(
        eq(s.agreements.id, input.agreementId),
        eq(s.agreements.proposalId, input.proposalId)
      )).limit(1);
      if (!agreement) return missing('Agreement not found.');
      const party = context.access.kind;
      if (party === 'platform') {
        if (input.action !== 'cancel') return deny('Only the buyer and provider can accept, reject, or complete an agreement.');
      } else if (!roleAllows(context.access.role, 'agreement:manage')) {
        return deny('Only an owner or administrator can make commercial commitments.');
      }

      let [lifecycle] = await tx.select().from(s.providerAgreementLifecycle)
        .where(eq(s.providerAgreementLifecycle.agreementId, agreement.id)).limit(1);
      if (!lifecycle) {
        [lifecycle] = await tx.insert(s.providerAgreementLifecycle).values({
          agreementId: agreement.id,
          proposalId: input.proposalId,
          proposalVersion: context.proposal.currentVersion
        }).returning();
      }
      const now = new Date();
      let status = agreement.status;

      if (input.action === 'accept' || input.action === 'reject') {
        if (agreement.status !== 'pending_review') conflict('This agreement is not awaiting review.');
        if (lifecycle!.proposalVersion !== context.proposal.currentVersion) {
          conflict('The proposal changed after this agreement was drafted.');
        }
        if (input.action === 'reject') {
          if (input.reason.length < 3) invalid('Provide a reason for rejecting the agreement.');
          await tx.update(s.providerAgreementLifecycle).set({
            rejectedBy: actor.userId, rejectedAt: now, rejectionReason: input.reason, updatedAt: now
          }).where(eq(s.providerAgreementLifecycle.agreementId, agreement.id));
          status = 'cancelled';
          await tx.update(s.agreements).set({ status, updatedAt: now }).where(eq(s.agreements.id, agreement.id));
        } else {
          const otherUser = party === 'customer' ? lifecycle!.providerAcceptedBy : lifecycle!.buyerAcceptedBy;
          if (otherUser === actor.userId) deny('The same person cannot accept an agreement for both parties.');
          const patch = party === 'customer'
            ? { buyerAcceptedBy: actor.userId, buyerAcceptedAt: now, updatedAt: now }
            : { providerAcceptedBy: actor.userId, providerAcceptedAt: now, updatedAt: now };
          await tx.update(s.providerAgreementLifecycle).set(patch)
            .where(eq(s.providerAgreementLifecycle.agreementId, agreement.id));
          const both = party === 'customer' ? Boolean(lifecycle!.providerAcceptedAt) : Boolean(lifecycle!.buyerAcceptedAt);
          if (both) {
            await assertProviderFees(tx, context.proposal.providerOrganizationId, context.opportunity.id, context.opportunity.categorySlug, 'connection');
            const [state] = await tx.select().from(s.providerEcosystemState)
              .where(eq(s.providerEcosystemState.organizationId, context.proposal.providerOrganizationId)).limit(1);
            if (state && state.accountStatus !== 'active') conflict('The provider account is restricted.');

            // One awarded provider per opportunity.
            const others = await tx.select({ id: s.proposals.id }).from(s.proposals).where(and(
              eq(s.proposals.opportunityId, context.opportunity.id),
              eq(s.proposals.status, 'accepted'),
              ne(s.proposals.id, context.proposal.id)
            ));
            if (others.length) conflict('Another proposal has already been accepted for this opportunity.');

            await tx.update(s.agreements).set({ status: 'cancelled', updatedAt: now }).where(and(
              eq(s.agreements.proposalId, input.proposalId),
              eq(s.agreements.status, 'recorded'),
              ne(s.agreements.id, agreement.id)
            ));
            status = 'recorded';
            await tx.update(s.agreements).set({
              status, recordedByUserId: actor.userId, recordedAt: now, updatedAt: now
            }).where(eq(s.agreements.id, agreement.id));
            await tx.update(s.proposals).set({ status: 'accepted', updatedAt: now })
              .where(eq(s.proposals.id, context.proposal.id));
            const closed = await tx.update(s.opportunities).set({ status: 'closed', updatedAt: now })
              .where(and(eq(s.opportunities.id, context.opportunity.id), eq(s.opportunities.status, 'published')))
              .returning({ id: s.opportunities.id });
            if (closed.length) {
              await tx.insert(s.opportunityEvents).values({
                opportunityId: context.opportunity.id,
                actorUserId: actor.userId,
                eventType: 'closed'
              });
            }
          }
        }
      } else if (input.action === 'cancel') {
        if (!['draft', 'pending_review', 'recorded'].includes(agreement.status)) conflict('This agreement is already closed.');
        if (lifecycle!.completedAt) conflict('A completed engagement cannot be cancelled.');
        if (input.reason.length < 3) invalid('Provide a reason for cancellation.');
        status = 'cancelled';
        await tx.update(s.agreements).set({ status, updatedAt: now }).where(eq(s.agreements.id, agreement.id));
        await tx.update(s.providerAgreementLifecycle).set({ cancellationReason: input.reason, updatedAt: now })
          .where(eq(s.providerAgreementLifecycle.agreementId, agreement.id));
      } else if (input.action === 'complete') {
        if (agreement.status !== 'recorded') conflict('Only an accepted agreement can be completed.');
        if (lifecycle!.completedAt) conflict('This engagement is already completed.');
        const otherUser = party === 'customer' ? lifecycle!.providerCompletedBy : lifecycle!.buyerCompletedBy;
        if (otherUser === actor.userId) deny('Completion must be confirmed by both parties.');
        const both = party === 'customer' ? Boolean(lifecycle!.providerCompletedAt) : Boolean(lifecycle!.buyerCompletedAt);
        const expected = lifecycle!.expectedCompletion;
        await tx.update(s.providerAgreementLifecycle).set({
          ...(party === 'customer'
            ? { buyerCompletedBy: actor.userId, buyerCompletedAt: now }
            : { providerCompletedBy: actor.userId, providerCompletedAt: now }),
          ...(both ? {
            completedAt: now,
            onTime: expected ? now.toISOString().slice(0, 10) <= expected : null
          } : {}),
          updatedAt: now
        }).where(eq(s.providerAgreementLifecycle.agreementId, agreement.id));
        if (both) {
          const projectId = context.opportunity.projectId;
          await lockKey(tx, `project-completion:${projectId}`);
          const projectOpportunities = await tx.select().from(s.opportunities)
            .where(eq(s.opportunities.projectId, projectId));
          const completedOpportunities = await tx.select({ id: s.proposals.opportunityId })
            .from(s.proposals)
            .innerJoin(s.agreements, eq(s.agreements.proposalId, s.proposals.id))
            .innerJoin(s.providerAgreementLifecycle, eq(s.providerAgreementLifecycle.agreementId, s.agreements.id))
            .innerJoin(s.opportunities, eq(s.opportunities.id, s.proposals.opportunityId))
            .where(and(
              eq(s.opportunities.projectId, projectId),
              eq(s.agreements.status, 'recorded'),
              isNotNull(s.providerAgreementLifecycle.completedAt)
            ));
          const completedIds = new Set(completedOpportunities.map((o) => o.id));
          const requirements = await tx.select().from(s.projectRequirements)
            .where(eq(s.projectRequirements.projectId, projectId));
          const opportunityRequirements = new Set(projectOpportunities.map((o) => o.requirementId));
          const unpublishedConfirmed = requirements.some((r) =>
            r.buyerDecision === 'confirmed' &&
            !['rejected', 'cancelled'].includes(r.status) &&
            !opportunityRequirements.has(r.id)
          );
          const allCompleted = projectOpportunities.length > 0 && !unpublishedConfirmed &&
            projectOpportunities.every((o) => o.status === 'cancelled' || completedIds.has(o.id));

          const closed = await tx.update(s.opportunities).set({ status: 'closed', updatedAt: now })
            .where(and(eq(s.opportunities.id, context.opportunity.id), eq(s.opportunities.status, 'published')))
            .returning({ id: s.opportunities.id });
          if (closed.length) {
            await tx.insert(s.opportunityEvents).values({
              opportunityId: context.opportunity.id, actorUserId: actor.userId, eventType: 'closed'
            });
          }
          if (allCompleted) {
            const completedProject = await tx.update(s.projects).set({ status: 'completed', updatedAt: now })
              .where(and(eq(s.projects.id, projectId), eq(s.projects.status, 'active')))
              .returning({ id: s.projects.id });
            if (completedProject.length) {
              await tx.insert(s.projectEvents).values({
                projectId, actorUserId: actor.userId, eventType: 'status_changed'
              });
            }
          }
        }
      }

      await commercialAudit(tx, actor, input.proposalId, agreement.id, `agreement.${input.action}`, `Agreement action: ${input.action}.`);
      await audit(tx, {
        organizationId: context.proposal.providerOrganizationId,
        actorUserId: actor.userId,
        action: `agreement.${input.action}`,
        entityType: 'proposal',
        entityId: input.proposalId,
        reason: input.reason,
        details: { agreementId: agreement.id, status }
      });
      await notifyParties(tx, context, actor, `Agreement update: ${input.action}`);
      return { status };
    });
  } catch (error) {
    return wrapValidation(error);
  }
}

export const engagementSupportSchema = z.object({
  proposalId: z.uuid(),
  agreementId: z.uuid(),
  kind: z.enum(['support', 'dispute']),
  category: z.enum(disputeCategories).default('general_complaint'),
  description: z.string().trim().min(10).max(4000),
  requestedResolution: z.string().trim().max(2000).default('')
}).strict();

export async function createEcoEngagementSupport(db: EcoDb, actor: EcoActor, raw: unknown) {
  try {
    const input = engagementSupportSchema.parse(raw);
    return await db.transaction(async (tx) => {
      const context = await getDealContext(tx, actor, input.proposalId);
      if (context.access.kind === 'platform') return deny();
      const [agreement] = await tx.select().from(s.agreements).where(and(
        eq(s.agreements.id, input.agreementId), eq(s.agreements.proposalId, input.proposalId)
      )).limit(1);
      if (!agreement) return missing();
      const [conversation] = await tx.insert(s.conversations).values({
        type: input.kind === 'dispute' ? 'DISPUTE_CASE' : 'SUPPORT_TICKET',
        subject: `${input.kind === 'dispute' ? 'Dispute' : 'Support'}: ${context.opportunity.title}`.slice(0, 200),
        organizationId: context.access.organizationId,
        projectId: context.opportunity.projectId,
        opportunityId: context.opportunity.id,
        proposalId: context.proposal.id,
        agreementId: agreement.id,
        createdByUserId: actor.userId
      }).returning();
      await tx.insert(s.conversationParticipants).values({
        conversationId: conversation!.id,
        organizationId: context.access.organizationId,
        participantRole: context.access.kind === 'customer' ? 'buyer' : 'provider'
      });
      await tx.insert(s.ticketCategories).values({ slug: 'provider-engagement', label: 'Provider engagement' }).onConflictDoNothing();
      const [ticket] = await tx.insert(s.supportTickets).values({
        conversationId: conversation!.id,
        title: `${input.kind === 'dispute' ? 'Dispute' : 'Support'}: ${agreement.title}`.slice(0, 200),
        categorySlug: 'provider-engagement',
        description: input.description,
        requesterUserId: actor.userId,
        requesterOrganizationId: context.access.organizationId,
        projectId: context.opportunity.projectId,
        opportunityId: context.opportunity.id,
        proposalId: context.proposal.id,
        agreementId: agreement.id
      }).returning();
      let disputeId: string | null = null;
      if (input.kind === 'dispute') {
        const [dispute] = await tx.insert(s.disputes).values({
          supportTicketId: ticket!.id,
          conversationId: conversation!.id,
          category: input.category,
          description: input.description,
          requestedResolution: input.requestedResolution,
          openedByUserId: actor.userId,
          buyerOrganizationId: context.buyerOrganizationId,
          providerOrganizationId: context.proposal.providerOrganizationId
        }).returning();
        disputeId = dispute!.id;
      }
      await tx.insert(s.providerEngagementSupport).values({
        agreementId: agreement.id,
        ticketId: ticket!.id,
        disputeId,
        createdBy: actor.userId
      });
      await notifyOps(tx, {
        title: input.kind === 'dispute' ? 'New engagement dispute' : 'New engagement support request',
        body: context.opportunity.title,
        href: `/provider-deals/${context.proposal.id}`,
        actorUserId: actor.userId
      });
      return { ticketId: ticket!.id, disputeId };
    });
  } catch (error) {
    return wrapValidation(error);
  }
}

export async function addEcoEngagementToHistory(
  db: EcoDb,
  actor: EcoActor,
  proposalId: string,
  input: { title: string; description: string; publicSummary?: string }
) {
  return db.transaction(async (tx) => {
    const access = await requireProvider(tx, actor, 'manage');
    const context = await getDealContext(tx, actor, proposalId);
    if (context.access.kind !== 'provider') return deny();
    const rows = await tx.select({ agreement: s.agreements, lifecycle: s.providerAgreementLifecycle })
      .from(s.agreements)
      .innerJoin(s.providerAgreementLifecycle, eq(s.providerAgreementLifecycle.agreementId, s.agreements.id))
      .where(eq(s.agreements.proposalId, proposalId));
    const completed = rows.find((r) => r.lifecycle.completedAt && r.agreement.status === 'recorded');
    if (!completed) return conflict('Only a completed engagement can be added to work history.');
    const [existing] = await tx.select().from(s.providerExperienceDetails)
      .where(eq(s.providerExperienceDetails.sourceAgreementId, completed.agreement.id)).limit(1);
    if (existing) return conflict('This engagement is already in your work history.');

    await ensureProvider(tx, access.organizationId, actor.userId);
    const [requirements] = await tx.select().from(s.providerOpportunityRequirements)
      .where(eq(s.providerOpportunityRequirements.opportunityId, context.opportunity.id)).limit(1);
    const saved = await saveProviderRecordTx(tx, actor, 'experience', {
      data: {
        title: input.title,
        projectType: 'completed',
        category: context.opportunity.categorySlug,
        description: input.description,
        clientIndustry: requirements?.buyerIndustry ?? '',
        completionDate: completed.lifecycle.completedAt!.toISOString().slice(0, 10),
        confidentiality: 'confidential',
        publicSummary: input.publicSummary ?? '',
        visibility: 'private'
      }
    }, { source: 'completed_engagement', sourceRef: completed.agreement.id });

    await tx.update(s.providerExperienceDetails).set({
      sourceAgreementId: completed.agreement.id,
      providerConfirmedBy: actor.userId,
      providerConfirmedAt: new Date(),
      verificationStatus: 'platform_verified',
      verifiedAt: completed.lifecycle.completedAt
    }).where(eq(s.providerExperienceDetails.id, saved.id));
    await tx.update(s.providerWorkHistory).set({
      sourceAgreementId: completed.agreement.id,
      verifiedCompletion: true
    }).where(eq(s.providerWorkHistory.id, saved.id));
    await notifyOrg(tx, {
      organizationId: context.buyerOrganizationId,
      title: 'Confirm completed project facts',
      body: 'The provider added a completed engagement to its work history. You can confirm the project facts.',
      href: `/provider-deals/${proposalId}`,
      actorUserId: actor.userId
    });
    return saved;
  });
}

export async function confirmEcoEngagementHistory(db: EcoDb, actor: EcoActor, proposalId: string) {
  return db.transaction(async (tx) => {
    const context = await getDealContext(tx, actor, proposalId);
    if (context.access.kind !== 'customer' || !roleAllows(context.access.role, 'agreement:manage')) return deny();
    const providerMember = await membershipOf(tx, actor.userId, context.proposal.providerOrganizationId);
    if (providerMember) return deny('You cannot confirm work for your own provider organization.');
    const agreements = await tx.select({ id: s.agreements.id }).from(s.agreements).where(eq(s.agreements.proposalId, proposalId));
    if (!agreements.length) return missing();
    const [work] = await tx.select().from(s.providerExperienceDetails)
      .where(inArray(s.providerExperienceDetails.sourceAgreementId, agreements.map((a) => a.id))).limit(1);
    if (!work) return missing('The provider has not added this engagement to work history.');
    const now = new Date();
    await tx.update(s.providerExperienceDetails).set({
      verificationStatus: 'client_confirmed',
      clientConfirmedBy: actor.userId,
      clientConfirmedAt: now,
      verifiedBy: actor.userId,
      verifiedAt: now,
      updatedAt: now
    }).where(eq(s.providerExperienceDetails.id, work.id));
    await audit(tx, {
      organizationId: context.proposal.providerOrganizationId,
      actorUserId: actor.userId,
      action: 'experience.client_confirmed',
      entityType: 'experience',
      entityId: work.id
    });
    return { id: work.id };
  });
}

const rating = z.number().int().min(1).max(5);
export const ecoReviewSchema = z.object({
  proposalId: z.uuid(),
  rating,
  qualityRating: rating,
  communicationRating: rating,
  responsivenessRating: rating,
  professionalismRating: rating,
  timelinessRating: rating,
  specificationRating: rating,
  body: z.string().trim().min(10).max(1000)
}).strict();

export async function createEcoReview(db: EcoDb, actor: EcoActor, raw: unknown) {
  try {
    const input = ecoReviewSchema.parse(raw);
    return await db.transaction(async (tx) => {
      const context = await getDealContext(tx, actor, input.proposalId);
      if (context.access.kind !== 'customer' || !roleAllows(context.access.role, 'agreement:manage')) return deny();
      await lockKey(tx, `review:${input.proposalId}`);
      const self = await membershipOf(tx, actor.userId, context.proposal.providerOrganizationId);
      if (self) return deny('You cannot review your own provider organization.');

      const rows = await tx.select({ agreement: s.agreements, lifecycle: s.providerAgreementLifecycle })
        .from(s.agreements)
        .innerJoin(s.providerAgreementLifecycle, eq(s.providerAgreementLifecycle.agreementId, s.agreements.id))
        .where(eq(s.agreements.proposalId, input.proposalId));
      const completed = rows.find((r) => r.lifecycle.completedAt && r.agreement.status === 'recorded');
      if (!completed) return conflict('Reviews are available only after both parties confirm completion.');

      const agreementIds = (await tx.select({ id: s.agreements.id }).from(s.agreements)
        .where(eq(s.agreements.proposalId, input.proposalId))).map((a) => a.id);
      const existing = await tx.select({ id: s.providerReviews.id }).from(s.providerReviews)
        .where(inArray(s.providerReviews.agreementId, agreementIds)).limit(1);
      if (existing.length) return conflict('A review already exists for this engagement.');

      const [review] = await tx.insert(s.providerReviews).values({
        providerOrganizationId: context.proposal.providerOrganizationId,
        customerOrganizationId: context.buyerOrganizationId,
        agreementId: completed.agreement.id,
        rating: input.rating,
        qualityRating: input.qualityRating,
        communicationRating: input.communicationRating,
        professionalismRating: input.professionalismRating,
        timelinessRating: input.timelinessRating,
        body: input.body,
        published: true,
        createdByUserId: actor.userId
      }).returning();
      await tx.insert(s.providerReviewDetails).values({
        reviewId: review!.id,
        proposalId: input.proposalId,
        responsivenessRating: input.responsivenessRating,
        specificationRating: input.specificationRating
      });
      await audit(tx, {
        organizationId: context.proposal.providerOrganizationId,
        actorUserId: actor.userId,
        action: 'review.created',
        entityType: 'review',
        entityId: review!.id,
        details: { rating: input.rating }
      });
      await notifyOrg(tx, {
        organizationId: context.proposal.providerOrganizationId,
        title: 'New review received',
        body: context.opportunity.title,
        href: '/provider/workspace/reputation',
        actorUserId: actor.userId
      });
      return { id: review!.id };
    });
  } catch (error) {
    return wrapValidation(error);
  }
}

export async function respondEcoReview(db: EcoDb, actor: EcoActor, reviewId: string, responseInput: string) {
  const response = responseInput.trim();
  if (response.length < 2 || response.length > 1000) invalid('Enter a response of up to 1000 characters.');
  return db.transaction(async (tx) => {
    const access = await requireProvider(tx, actor, 'manage');
    const [review] = await tx.select().from(s.providerReviews).where(and(
      eq(s.providerReviews.id, reviewId),
      eq(s.providerReviews.providerOrganizationId, access.organizationId)
    )).limit(1);
    if (!review) return missing();
    await tx.update(s.providerReviews).set({ providerResponse: response }).where(eq(s.providerReviews.id, reviewId));
    await tx.update(s.providerReviewDetails).set({ responseAt: new Date() }).where(eq(s.providerReviewDetails.reviewId, reviewId));
    await audit(tx, {
      organizationId: access.organizationId, actorUserId: actor.userId,
      action: 'review.responded', entityType: 'review', entityId: reviewId,
      details: { previousResponse: review.providerResponse, response }
    });
    return { id: reviewId };
  });
}

export async function reportEcoReview(db: EcoDb, actor: EcoActor, reviewId: string, reasonInput: string) {
  const reason = reasonInput.trim();
  if (reason.length < 5 || reason.length > 1000) invalid('Describe the issue in 5 to 1000 characters.');
  const [review] = await db.select().from(s.providerReviews).where(eq(s.providerReviews.id, reviewId)).limit(1);
  if (!review) return missing();
  const provider = await membershipOf(db, actor.userId, review.providerOrganizationId);
  const buyer = await membershipOf(db, actor.userId, review.customerOrganizationId);
  if (!provider && !buyer && !(await isOps(db, actor.userId))) return deny();
  const [report] = await db.insert(s.providerReviewReports).values({
    reviewId, reportedBy: actor.userId, reason
  }).onConflictDoNothing().returning();
  if (!report) return conflict('You have already reported this review.');
  await audit(db, {
    organizationId: review.providerOrganizationId, actorUserId: actor.userId,
    action: 'review.reported', entityType: 'review', entityId: reviewId, reason
  });
  return { id: report.id };
}

export async function moderateEcoReview(
  db: EcoDb,
  actor: EcoActor,
  reviewId: string,
  decision: 'published' | 'hidden' | 'removed',
  reason: string
) {
  return db.transaction(async (tx) => {
    await requireOps(tx, actor.userId);
    if (reason.trim().length < 5) invalid('Provide a moderation reason.');
    const [review] = await tx.select().from(s.providerReviews).where(eq(s.providerReviews.id, reviewId)).limit(1);
    if (!review) return missing();
    await tx.update(s.providerReviews).set({ published: decision === 'published' }).where(eq(s.providerReviews.id, reviewId));
    await tx.update(s.providerReviewDetails).set({ moderationStatus: decision }).where(eq(s.providerReviewDetails.reviewId, reviewId));
    await tx.update(s.providerReviewReports).set({
      status: 'resolved', resolvedBy: actor.userId, resolution: reason, resolvedAt: new Date()
    }).where(eq(s.providerReviewReports.reviewId, reviewId));
    await audit(tx, {
      organizationId: review.providerOrganizationId,
      actorUserId: actor.userId,
      action: `review.${decision}`,
      entityType: 'review',
      entityId: reviewId,
      reason,
      details: { previousPublished: review.published }
    });
    return { id: reviewId, decision };
  });
}

export async function getEcoReputation(db: EcoDb, actor: EcoActor) {
  const access = await requireProvider(db, actor, 'read');
  const bundle = await loadProviderBundle(db, access.organizationId);
  const reports = await db.select({ report: s.providerReviewReports })
    .from(s.providerReviewReports)
    .innerJoin(s.providerReviews, eq(s.providerReviews.id, s.providerReviewReports.reviewId))
    .where(eq(s.providerReviews.providerOrganizationId, access.organizationId));
  return {
    reviews: bundle.reviews,
    testimonials: bundle.records.testimonials,
    reports: reports.map((r) => ({ id: r.report.id, reviewId: r.report.reviewId, status: r.report.status, reason: r.report.reason }))
  };
}

export const createUniqueReference = () => randomUUID();
