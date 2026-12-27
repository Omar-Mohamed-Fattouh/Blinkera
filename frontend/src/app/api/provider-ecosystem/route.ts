import { randomUUID } from 'node:crypto';
import { headers } from 'next/headers';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import * as eco from '@blinkera/database/provider-ecosystem';
import * as s from '@blinkera/database/schema';
import { listUserOrganizations } from '@blinkera/database/access';
import { isEcoEntityKey } from '@blinkera/domain/provider-ecosystem';
import { getAuth } from '@/lib/server/auth';
import {
  checkEcoOrigin, EcoHttpError, ecoActor, ecoDb, ecoError, ecoJson, readEcoJson
} from '@/lib/server/provider-eco-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const id = z.string().min(1).max(128);
const uuid = z.uuid();
const text = z.string().max(4000);
const bool = z.boolean();
const obj = z.record(z.string(), z.unknown());
const entity = z.string().refine(isEcoEntityKey, 'Unknown profile section.');
const opt = <T extends z.ZodType>(schema: T) => schema.nullish();

type Handler = (db: eco.EcoDb, actor: eco.EcoActor, ...args: never[]) => Promise<unknown>;
type Operation = { fn: Handler; args: z.ZodType[] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Handler arguments are validated by each operation's schemas.
function op<F extends (db: eco.EcoDb, actor: eco.EcoActor, ...args: any[]) => Promise<unknown>>(
  fn: F,
  args: z.ZodType[] = []
): Operation {
  return { fn: fn as unknown as Handler, args };
}

const operations: Record<string, Operation> = {
  getProviderEcoWorkspace: op(eco.getProviderEcoWorkspace),
  saveProviderRecord: op(eco.saveProviderRecord, [
    entity,
    z.object({
      id: uuid.optional(),
      data: obj,
      attributes: obj.optional(),
      publicFields: z.array(z.string().max(100)).max(100).optional(),
      expectedUpdatedAt: z.string().nullable().optional()
    }).strict()
  ]),
  deleteProviderRecord: op(eco.deleteProviderRecord, [entity, uuid]),
  saveEcoOnboarding: op(eco.saveEcoOnboarding, [
    id,
    opt(bool),
    opt(z.object({
      action: z.enum(['complete', 'skip', 'position']),
      current: id.optional()
    }).strict())
  ]),
  setEcoListing: op(eco.setEcoListing, [bool]),
  submitEcoVerification: op(eco.submitEcoVerification),
  listProviderFileRecipients: op(eco.listProviderFileRecipients),
  updateProviderFile: op(eco.updateProviderFile, [
    uuid,
    z.object({
      visibility: z.enum(['public', 'private', 'shared']),
      sharedOrganizationIds: z.array(id).max(30)
    }).strict().nullable()
  ]),

  listEcoOpportunities: op(eco.listEcoOpportunities),
  setEcoOpportunityState: op(eco.setEcoOpportunityState, [
    uuid, z.enum(['save', 'unsave', 'dismiss', 'restore', 'view']), opt(z.string().max(500))
  ]),
  saveEcoOpportunityRequirements: op(eco.saveEcoOpportunityRequirements, [uuid, obj]),
  saveEcoProposal: op(eco.saveEcoProposal, [obj]),
  listEcoDeals: op(eco.listEcoDeals),
  getEcoDeal: op(eco.getEcoDeal, [uuid]),
  listEcoQuestions: op(eco.listEcoQuestions, [uuid, opt(id)]),
  listEcoBuyerClarifications: op(eco.listEcoBuyerClarifications, [uuid]),
  postEcoQuestion: op(eco.postEcoQuestion, [obj]),
  markEcoQuestionsRead: op(eco.markEcoQuestionsRead, [uuid, opt(id)]),
  operateEcoProposal: op(eco.operateEcoProposal, [
    uuid, z.enum(['review', 'shortlist', 'reject', 'withdraw']), text
  ]),

  postEcoNegotiation: op(eco.postEcoNegotiation, [uuid, text, opt(z.array(uuid).max(10))]),
  closeEcoNegotiation: op(eco.closeEcoNegotiation, [uuid]),
  createEcoAgreement: op(eco.createEcoAgreement, [obj]),
  actOnEcoAgreement: op(eco.actOnEcoAgreement, [obj]),
  createEcoEngagementSupport: op(eco.createEcoEngagementSupport, [obj]),
  addEcoEngagementToHistory: op(eco.addEcoEngagementToHistory, [
    uuid,
    z.object({
      title: z.string().trim().min(3).max(160),
      description: z.string().trim().min(10).max(4000),
      publicSummary: z.string().trim().max(2000).optional()
    }).strict()
  ]),
  confirmEcoEngagementHistory: op(eco.confirmEcoEngagementHistory, [uuid]),
  createEcoReview: op(eco.createEcoReview, [obj]),
  respondEcoReview: op(eco.respondEcoReview, [uuid, z.string().max(1000)]),
  reportEcoReview: op(eco.reportEcoReview, [uuid, z.string().max(1000)]),
  moderateEcoReview: op(eco.moderateEcoReview, [
    uuid, z.enum(['published', 'hidden', 'removed']), z.string().min(5).max(1000)
  ]),
  getEcoReputation: op(eco.getEcoReputation),

  listEcoFeePlans: op(eco.listEcoFeePlans),
  createEcoFeePlan: op(eco.createEcoFeePlan, [obj]),
  setEcoFeePlanActive: op(eco.setEcoFeePlanActive, [uuid, bool, bool]),
  getEcoProviderBilling: op(eco.getEcoProviderBilling),
  listEcoBillingOpportunities: op(eco.listEcoBillingOpportunities),
  confirmEcoProviderFee: op(eco.confirmEcoProviderFee, [
    z.object({
      planId: uuid,
        opportunityId: uuid.nullish(),
        component: z.enum(['qualified_access', 'connection']).nullish(),
        confirmed: z.literal(true),
      expectedAmount: z.string().max(30),
      expectedCurrency: z.string().length(3)
    }).strict()
  ]),
  checkoutEcoProviderInvoice: op(eco.checkoutEcoProviderInvoice, [uuid, z.enum(['en', 'ar'])]),

  listEcoOpsProviders: op(eco.listEcoOpsProviders, [
    opt(z.object({
      q: z.string().max(200).optional(),
      category: z.string().max(100).optional(),
      capability: z.string().max(200).optional(),
      verification: z.string().max(50).optional(),
      type: z.string().max(100).optional()
    }).strict())
  ]),
  getEcoOpsProvider: op(eco.getEcoOpsProvider, [id]),
  reviewEcoProviderItems: op(eco.reviewEcoProviderItems, [z.array(eco.opsReviewSchema).min(1).max(50)]),
  setEcoProviderAccount: op(eco.setEcoProviderAccount, [
    id, z.enum(['active', 'restricted', 'suspended']), z.string().max(2000)
  ]),
  requestEcoClarification: op(eco.requestEcoClarification, [id, text]),
  respondEcoClarification: op(eco.respondEcoClarification, [uuid, text]),
  correctEcoProviderField: op(eco.correctEcoProviderField, [
    z.object({
      organizationId: id,
      entity,
      id,
      field: z.string().min(1).max(100),
      value: z.union([z.string().max(4000), z.array(z.string().max(500)).max(50), bool, z.null()]),
      reason: z.string().trim().min(5).max(2000)
    }).strict()
  ]),
  listEcoOpsOpportunities: op(eco.listEcoOpsOpportunities),
  getEcoOpsOpportunity: op(eco.getEcoOpsOpportunity, [uuid]),
  getEcoBuyerOpportunity: op(eco.getEcoBuyerOpportunity, [uuid]),
  inviteEcoProvider: op(eco.inviteEcoProvider, [uuid, id]),
  updateEcoCategoryMapping: op(eco.updateEcoCategoryMapping, [
    z.object({
      category: z.string().min(1).max(100),
      capability: z.string().trim().max(80),
      removeId: uuid.optional()
    }).strict()
  ]),
  getEcoDashboard: op(eco.getEcoDashboard),
  getEcoNotificationPreferences: op(eco.getEcoNotificationPreferences),
  setEcoNotificationPreferences: op(eco.setEcoNotificationPreferences, [
    z.object({ opportunities: bool, commercial: bool, verification: bool }).strict()
  ]),

  listEcoAiSuggestions: op(eco.listEcoAiSuggestions),
  decideEcoAiSuggestion: op(eco.decideEcoAiSuggestion, [
    z.object({
      id: uuid,
      decision: z.enum(['apply', 'dismiss']),
      confirmed: bool.optional(),
      suggestionIndex: z.number().int().min(0).max(50).optional(),
      corrections: obj.optional()
    }).strict()
  ]),

  getEcoTeam: op(eco.getEcoTeam),
  cancelEcoTeamInvitation: op(eco.cancelEcoTeamInvitation, [id])
};

const requestSchema = z.object({
  operation: z.string().min(1).max(100),
  args: z.array(z.unknown()).max(10).default([]),
  organizationId: id.nullish()
}).strict();

async function activate(organizationId: string) {
  await getAuth().api.setActiveOrganization({
    body: { organizationId },
    headers: await headers()
  });
}

async function customOperation(operation: string, args: unknown[], actor: eco.EcoActor) {
  const db = ecoDb();
  switch (operation) {
    case 'account': {
      const organizations = await listUserOrganizations(db, { userId: actor.userId });
      return {
        userId: actor.userId,
        activeOrganizationId: actor.organizationId ?? null,
        organizations,
        invitations: await eco.listEcoProviderInvitations(db, actor.userId)
      };
    }
    case 'createProvider': {
      const input = z.object({
        name: z.string().trim().min(2).max(120),
        entityKind: z.enum(['individual', 'organization'])
      }).strict().parse(args[0]);
      const base = input.name.toLowerCase().normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'provider';
      const slug = `${base}-${randomUUID().slice(0, 8)}`;
      const created = await getAuth().api.createOrganization({
        body: { name: input.name, slug },
        headers: await headers()
      });
      if (!created?.id) throw new EcoHttpError(400, 'The provider account could not be created.');
      await db.update(s.organization).set({ kind: 'provider' }).where(eq(s.organization.id, created.id));
      await eco.initializeEcoProvider(db, actor.userId, created.id, input.entityKind);
      await activate(created.id);
      return { organizationId: created.id };
    }
    case 'acceptInvitation': {
      const invitationId = id.parse(args[0]);
      const result = await eco.acceptEcoProviderInvitation(db, actor.userId, invitationId);
      await activate(result.organizationId);
      return result;
    }
    case 'switchOrganization': {
      const organizationId = id.parse(args[0]);
      if (!(await eco.membershipOf(db, actor.userId, organizationId))) {
        throw new EcoHttpError(403, 'You do not have access to this organization.');
      }
      await activate(organizationId);
      return { organizationId };
    }
    case 'inviteMember': {
      const input = z.object({
        email: z.email(),
        role: z.enum(['admin', 'member', 'finance'])
      }).strict().parse(args[0]);
      const access = await eco.requireProvider(db, actor, 'manage');
      const team = await eco.getEcoTeam(db, actor);
      if (team.entityKind === 'individual') {
        throw new EcoHttpError(409, 'Change the profile to an organization before inviting team members.');
      }
      try {
        const invitation = await getAuth().api.createInvitation({
          body: { email: input.email, role: input.role, organizationId: access.organizationId },
          headers: await headers()
        });
        await eco.audit(db, {
          organizationId: access.organizationId,
          actorUserId: actor.userId,
          action: 'organization.invitation_created',
          details: { role: input.role }
        });
        return { id: invitation.id, emailSent: true };
      } catch (error) {
        const pending = (await eco.getEcoTeam(db, actor)).invitations.find(
          (i) => i.email.toLowerCase() === input.email.toLowerCase()
        );
        if (pending) {
          // The invitation remains usable; the manager can share its link directly.
          return { id: pending.id, emailSent: false };
        }
        throw new EcoHttpError(400, error instanceof Error && error.message.length < 200
          ? error.message
          : 'The invitation could not be created.');
      }
    }
    case 'preview': {
      const access = await eco.requireProvider(db, actor, 'read');
      const bundle = await eco.loadProviderBundle(db, access.organizationId, false);
      return eco.projectPublicProvider(bundle);
    }
    case 'buyerOpportunities': {
      const membership = await eco.membershipOf(db, actor.userId, actor.organizationId);
      if (!membership || membership.kind !== 'customer' || !actor.organizationId) {
        throw new EcoHttpError(403, 'Select a buyer organization to continue.');
      }
      return db.select({
        id: s.opportunities.id,
        title: s.opportunities.title,
        status: s.opportunities.status,
        category: s.opportunities.categorySlug,
        projectId: s.projects.id
      }).from(s.opportunities)
        .innerJoin(s.projects, eq(s.projects.id, s.opportunities.projectId))
        .where(eq(s.projects.organizationId, actor.organizationId));
    }
    case 'taxonomy': {
      const categories = await db.select().from(s.categories).where(eq(s.categories.active, true));
      const mappings = await db.select().from(s.providerCategoryCapabilities);
      const types = await db.select().from(s.providerTypes).where(eq(s.providerTypes.active, true));
      return {
        categories: categories.filter((c) => c.parentSlug).map((c) => ({ slug: c.slug, label: c.label, parentSlug: c.parentSlug })),
        mappings: mappings.map((m) => ({ id: m.id, category: m.categorySlug, capability: m.capability })),
        types: types.map((t) => ({ slug: t.slug, label: t.label, description: t.description }))
      };
    }
    default:
      throw new EcoHttpError(404, 'Unknown operation.');
  }
}

export async function POST(request: Request) {
  try {
    checkEcoOrigin(request);
    const input = requestSchema.parse(await readEcoJson(request));
    const actor = await ecoActor(input.organizationId);
    if (!actor) throw new EcoHttpError(401, 'Sign in to continue.');
    const operation = Object.prototype.hasOwnProperty.call(operations, input.operation)
      ? operations[input.operation]
      : undefined;
    if (!operation) {
      return ecoJson({ data: await customOperation(input.operation, input.args, actor) });
    }
    if (input.args.length > operation.args.length) throw new EcoHttpError(400, 'Unexpected arguments.');
    const args: unknown[] = operation.args.map((schema, index): unknown => {
      const value = schema.parse(input.args[index]);
      return value === null && input.args[index] === null && input.operation !== 'updateProviderFile'
        ? undefined
        : value ?? undefined;
    });
    if (input.operation === 'updateProviderFile' && input.args[1] === null) args[1] = null;
    const fn = operation.fn as unknown as (
      db: eco.EcoDb, actor: eco.EcoActor, ...rest: unknown[]
    ) => Promise<unknown>;
    const data = await fn(ecoDb(), actor, ...args);
    return ecoJson({ data: data ?? null });
  } catch (error) {
    return ecoError(error);
  }
}
