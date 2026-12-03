import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq, inArray, or, sql } from 'drizzle-orm';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { closeDatabase, getDatabase } from '../src/index';
import {
  account,
  invitation,
  member,
  notifications,
  organization,
  projectAnalyses,
  projectAnalysisItems,
  projectEvents,
  projects,
  requestDrafts,
  session,
  user,
  verification
} from '../src/schema';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../..');
for (const relative of ['.env', 'frontend/.env', 'frontend/.env.local', 'database/.env']) {
  config({ path: resolve(repoRoot, relative), override: false });
}
config({ path: resolve(repoRoot, 'database/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env'), override: true });

const email = (process.argv[2] || 'omarmfattouh00@gmail.com').trim().toLowerCase();

async function main() {
  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  const db = getDatabase(DATABASE_URL);

  try {
    const [target] = await db.select().from(user).where(eq(user.email, email)).limit(1);
    if (!target) {
      console.info(JSON.stringify({ level: 'info', event: 'purge.user_missing', email }));
      return;
    }

    const memberships = await db.select().from(member).where(eq(member.userId, target.id));
    const orgIds = [...new Set(memberships.map((row) => row.organizationId))];

    const deletableOrgIds: string[] = [];
    for (const organizationId of orgIds) {
      const members = await db.select().from(member).where(eq(member.organizationId, organizationId));
      const others = members.filter((row) => row.userId !== target.id);
      if (others.length === 0 && organizationId !== 'org-blinkera-platform') {
        deletableOrgIds.push(organizationId);
      }
    }

    const ownedProjects = await db
      .select({
        id: projects.id,
        name: projects.name,
        organizationId: projects.organizationId
      })
      .from(projects)
      .where(
        deletableOrgIds.length > 0
          ? or(eq(projects.createdByUserId, target.id), inArray(projects.organizationId, deletableOrgIds))
          : eq(projects.createdByUserId, target.id)
      );

    const projectIds = ownedProjects.map((row) => row.id);

    await db.transaction(async (tx) => {
      if (projectIds.length > 0) {
        // Opportunity / commercial trees (if any) for these projects.
        await tx.execute(sql`
          delete from financial_ledger_entries
          where agreement_id in (
            select a.id from agreements a
            join proposals p on p.id = a.proposal_id
            join opportunities o on o.id = p.opportunity_id
            where o.project_id in (${sql.join(projectIds.map((id) => sql`${id}::uuid`), sql`, `)})
          )
        `);
        await tx.execute(sql`
          delete from agreements
          where proposal_id in (
            select p.id from proposals p
            join opportunities o on o.id = p.opportunity_id
            where o.project_id in (${sql.join(projectIds.map((id) => sql`${id}::uuid`), sql`, `)})
          )
        `);
        await tx.execute(sql`
          delete from negotiation_messages
          where thread_id in (
            select t.id from negotiation_threads t
            join proposals p on p.id = t.proposal_id
            join opportunities o on o.id = p.opportunity_id
            where o.project_id in (${sql.join(projectIds.map((id) => sql`${id}::uuid`), sql`, `)})
          )
        `);
        await tx.execute(sql`
          delete from negotiation_threads
          where proposal_id in (
            select p.id from proposals p
            join opportunities o on o.id = p.opportunity_id
            where o.project_id in (${sql.join(projectIds.map((id) => sql`${id}::uuid`), sql`, `)})
          )
        `);
        await tx.execute(sql`
          delete from proposal_shortlists
          where proposal_id in (
            select p.id from proposals p
            join opportunities o on o.id = p.opportunity_id
            where o.project_id in (${sql.join(projectIds.map((id) => sql`${id}::uuid`), sql`, `)})
          )
        `);
        await tx.execute(sql`
          delete from proposal_evaluations
          where proposal_id in (
            select p.id from proposals p
            join opportunities o on o.id = p.opportunity_id
            where o.project_id in (${sql.join(projectIds.map((id) => sql`${id}::uuid`), sql`, `)})
          )
        `);
        await tx.execute(sql`
          delete from proposal_events
          where proposal_id in (
            select p.id from proposals p
            join opportunities o on o.id = p.opportunity_id
            where o.project_id in (${sql.join(projectIds.map((id) => sql`${id}::uuid`), sql`, `)})
          )
        `);
        await tx.execute(sql`
          delete from proposal_versions
          where proposal_id in (
            select p.id from proposals p
            join opportunities o on o.id = p.opportunity_id
            where o.project_id in (${sql.join(projectIds.map((id) => sql`${id}::uuid`), sql`, `)})
          )
        `);
        await tx.execute(sql`
          delete from proposals
          where opportunity_id in (
            select id from opportunities
            where project_id in (${sql.join(projectIds.map((id) => sql`${id}::uuid`), sql`, `)})
          )
        `);
        await tx.execute(sql`
          delete from opportunity_events
          where opportunity_id in (
            select id from opportunities
            where project_id in (${sql.join(projectIds.map((id) => sql`${id}::uuid`), sql`, `)})
          )
        `);
        await tx.execute(sql`
          delete from opportunity_matches
          where opportunity_id in (
            select id from opportunities
            where project_id in (${sql.join(projectIds.map((id) => sql`${id}::uuid`), sql`, `)})
          )
        `);
        await tx.execute(sql`
          delete from opportunities
          where project_id in (${sql.join(projectIds.map((id) => sql`${id}::uuid`), sql`, `)})
        `);

        const analysisRows = await tx
          .select({ id: projectAnalyses.id })
          .from(projectAnalyses)
          .where(inArray(projectAnalyses.projectId, projectIds));
        const analysisIds = analysisRows.map((row) => row.id);
        if (analysisIds.length > 0) {
          await tx.delete(projectAnalysisItems).where(inArray(projectAnalysisItems.analysisId, analysisIds));
          await tx.delete(projectAnalyses).where(inArray(projectAnalyses.id, analysisIds));
        }
        await tx.delete(projectEvents).where(inArray(projectEvents.projectId, projectIds));

        await tx
          .update(requestDrafts)
          .set({ projectId: null })
          .where(inArray(requestDrafts.projectId, projectIds));

        await tx.delete(projects).where(inArray(projects.id, projectIds));
      }

      if (deletableOrgIds.length > 0) {
        await tx.execute(sql`
          delete from request_draft_events
          where request_draft_id in (
            select id from request_drafts
            where organization_id in (${sql.join(deletableOrgIds.map((id) => sql`${id}`), sql`, `)})
          )
        `);
        await tx.execute(sql`
          delete from request_draft_capabilities
          where request_draft_id in (
            select id from request_drafts
            where organization_id in (${sql.join(deletableOrgIds.map((id) => sql`${id}`), sql`, `)})
          )
        `);
        await tx.delete(requestDrafts).where(inArray(requestDrafts.organizationId, deletableOrgIds));
        await tx.execute(sql`
          delete from provider_profile_capabilities
          where organization_id in (${sql.join(deletableOrgIds.map((id) => sql`${id}`), sql`, `)})
        `);
        await tx.execute(sql`
          delete from provider_profile_categories
          where organization_id in (${sql.join(deletableOrgIds.map((id) => sql`${id}`), sql`, `)})
        `);
        await tx.execute(sql`
          delete from provider_profiles
          where organization_id in (${sql.join(deletableOrgIds.map((id) => sql`${id}`), sql`, `)})
        `);
      }

      await tx.delete(notifications).where(eq(notifications.recipientUserId, target.id));
      await tx.delete(member).where(eq(member.userId, target.id));
      await tx.delete(invitation).where(eq(invitation.inviterId, target.id));
      await tx.delete(session).where(eq(session.userId, target.id));
      await tx.delete(account).where(eq(account.userId, target.id));
      await tx.delete(verification).where(eq(verification.identifier, email));

      if (deletableOrgIds.length > 0) {
        await tx.delete(organization).where(inArray(organization.id, deletableOrgIds));
      }

      await tx.delete(user).where(eq(user.id, target.id));
    });

    console.info(JSON.stringify({
      level: 'info',
      event: 'purge.user_ready',
      email,
      userId: target.id,
      deletedOrganizations: deletableOrgIds,
      deletedProjects: ownedProjects.map((row) => ({ id: row.id, name: row.name })),
      removedPlatformMembership: orgIds.includes('org-blinkera-platform'),
      next: 'Open /join and create a fresh account'
    }));
  } finally {
    await closeDatabase();
  }
}

main().catch((error: unknown) => {
  console.error(JSON.stringify({
    level: 'error',
    event: 'purge.user_failed',
    message: error instanceof Error ? error.message : String(error),
    cause:
      error && typeof error === 'object' && 'cause' in error
        ? String((error as { cause?: unknown }).cause)
        : undefined
  }));
  process.exitCode = 1;
});
