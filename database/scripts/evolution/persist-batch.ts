/**
 * DB-integrated evolution loop: create → analyze → buyer confirm → approve → prepare → publish.
 * Uses labeled demo buyer + platform owner.
 * Analysis uses labeled deterministic_dev (Gemini live remains blocked by quota).
 */
import { config } from 'dotenv';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, eq, like } from 'drizzle-orm';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { buildDeterministicProjectAnalysis } from '@blinkera/domain/project-analysis';
import { closeDatabase, getDatabase } from '../../src/index';
import { submitProjectForAnalysis, approveProjectAnalysis } from '../../src/analysis';
import { prepareOpportunityFromProject, publishOpportunity } from '../../src/opportunities';
import { createProject } from '../../src/projects';
import { decideRequirementForBuyer } from '../../src/requirements';
import {
  member,
  opportunityMatches,
  organization,
  projectRequirements,
  user
} from '../../src/schema';
import { batch01Scenarios } from '../../../ai/scripts/evolution/batch-01-scenarios.ts';
import { batch02Scenarios } from '../../../ai/scripts/evolution/batch-02-scenarios.ts';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../../..');
for (const relative of ['.env', 'frontend/.env', 'frontend/.env.local', 'database/.env']) {
  config({ path: resolve(repoRoot, relative), override: false });
}
config({ path: resolve(repoRoot, 'database/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env'), override: true });

const batchId = process.env.BLINKERA_EVOLUTION_BATCH ?? '01';
const limit = Math.max(1, Math.min(20, Number(process.env.BLINKERA_EVOLUTION_LIMIT ?? '5')));
const scenarios = (batchId === '02' ? batch02Scenarios : batch01Scenarios).slice(0, limit);

type PersistResult = {
  id: string;
  status: 'passed' | 'failed' | 'partial';
  projectId: string | null;
  requirements: number;
  opportunitiesPrepared: number;
  opportunitiesPublished: number;
  matches: number;
  usedProvider: 'deterministic_dev';
  issues: string[];
};

async function main() {
  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  const db = getDatabase(DATABASE_URL);

  try {
    const [buyer] = await db
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(eq(user.email, 'buyer1@demo.blinkera.local'))
      .limit(1);
    if (!buyer) {
      throw new Error('Demo buyer buyer1@demo.blinkera.local not found. Run pnpm db:seed-demo-marketplace first.');
    }

    const [buyerMembership] = await db
      .select({ organizationId: member.organizationId })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .where(and(eq(member.userId, buyer.id), eq(organization.kind, 'customer')))
      .limit(1);
    if (!buyerMembership) {
      throw new Error('Demo buyer has no customer organization membership.');
    }

    const [owner] = await db
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(like(user.email, 'omar@blinkera.local'))
      .limit(1);
    if (!owner) {
      throw new Error('Platform owner omar@blinkera.local not found. Run pnpm db:seed-platform-owner first.');
    }

    const results: PersistResult[] = [];

    for (const scenario of scenarios) {
      const issues: string[] = [
        'Labeled deterministic_dev analysis — Gemini live not claimed (quota/fetch blocked).'
      ];
      let projectId: string | null = null;
      let requirements = 0;
      let prepared = 0;
      let published = 0;
      let matches = 0;

      try {
        const created = await createProject(db, {
          userId: buyer.id,
          organizationId: buyerMembership.organizationId,
          name: `[EVOL-${batchId}] ${scenario.name}`.slice(0, 120),
          objective: scenario.objective,
          budget: scenario.budget || 'Budget TBD',
          deadline: scenario.deadline || 'Flexible'
        });
        if (created.status !== 'created') {
          throw new Error(`createProject failed: ${created.status}`);
        }
        projectId = created.project.id;

        const analysis = buildDeterministicProjectAnalysis({
          name: created.project.name,
          objective: created.project.objective,
          budget: created.project.budget,
          deadline: created.project.deadline,
          locale: scenario.language === 'ar' ? 'ar' : 'en'
        });

        const submitted = await submitProjectForAnalysis(db, {
          userId: buyer.id,
          organizationId: buyerMembership.organizationId,
          projectId,
          analysisDraft: analysis,
          locale: scenario.language === 'ar' ? 'ar' : 'en'
        });
        if (submitted.status !== 'analyzed') {
          throw new Error(`submitProjectForAnalysis failed: ${submitted.status}`);
        }

        const reqRows = await db
          .select({
            id: projectRequirements.id,
            categorySlug: projectRequirements.categorySlug,
            status: projectRequirements.status,
            requiredness: projectRequirements.requiredness
          })
          .from(projectRequirements)
          .where(eq(projectRequirements.projectId, projectId));
        requirements = reqRows.length;

        for (const req of reqRows) {
          if (req.requiredness === 'optional') {
            continue;
          }
          const decided = await decideRequirementForBuyer(db, {
            userId: buyer.id,
            organizationId: buyerMembership.organizationId,
            projectId,
            requirementId: req.id,
            decision: 'confirmed'
          });
          if (decided.status !== 'updated') {
            issues.push(`decideRequirement ${req.id}: ${decided.status}`);
          }
        }

        const approved = await approveProjectAnalysis(db, {
          userId: buyer.id,
          organizationId: buyerMembership.organizationId,
          projectId
        });
        if (approved.status !== 'approved') {
          throw new Error(`approveProjectAnalysis failed: ${approved.status}`);
        }

        for (const req of reqRows) {
          if (!req.categorySlug) {
            issues.push(`skip prepare: requirement ${req.id} has no category`);
            continue;
          }
          if (req.requiredness === 'optional') {
            continue;
          }
          const preparedOpp = await prepareOpportunityFromProject(db, {
            userId: owner.id,
            projectId,
            requirementId: req.id,
            categorySlug: req.categorySlug
          });
          if (preparedOpp.status !== 'created') {
            issues.push(`prepare ${req.id}: ${preparedOpp.status}`);
            continue;
          }
          prepared += 1;

          const publishedOpp = await publishOpportunity(db, {
            userId: owner.id,
            opportunityId: preparedOpp.opportunity.id
          });
          if (publishedOpp.status !== 'published') {
            issues.push(`publish ${preparedOpp.opportunity.id}: ${publishedOpp.status}`);
            continue;
          }
          published += 1;

          const matchRows = await db
            .select({ id: opportunityMatches.id })
            .from(opportunityMatches)
            .where(eq(opportunityMatches.opportunityId, preparedOpp.opportunity.id));
          matches += matchRows.length;
        }

        const status = published > 0
          ? (prepared === published ? 'passed' : 'partial')
          : 'failed';
        results.push({
          id: scenario.id,
          status,
          projectId,
          requirements,
          opportunitiesPrepared: prepared,
          opportunitiesPublished: published,
          matches,
          usedProvider: 'deterministic_dev',
          issues
        });
      } catch (error) {
        results.push({
          id: scenario.id,
          status: 'failed',
          projectId,
          requirements,
          opportunitiesPrepared: prepared,
          opportunitiesPublished: published,
          matches,
          usedProvider: 'deterministic_dev',
          issues: [...issues, error instanceof Error ? error.message : 'unknown_error']
        });
      }
    }

    const summary = {
      batchId,
      limit,
      completedAt: new Date().toISOString(),
      buyerEmail: buyer.email,
      ownerEmail: owner.email,
      totals: {
        planned: scenarios.length,
        passed: results.filter((row) => row.status === 'passed').length,
        partial: results.filter((row) => row.status === 'partial').length,
        failed: results.filter((row) => row.status === 'failed').length,
        projectsCreated: results.filter((row) => row.projectId).length,
        opportunitiesPublished: results.reduce((sum, row) => sum + row.opportunitiesPublished, 0),
        matches: results.reduce((sum, row) => sum + row.matches, 0)
      }
    };

    const outDir = resolve(
      repoRoot,
      'run-artifacts',
      `run-${new Date().toISOString().slice(0, 10)}-evolution-persist-batch-${batchId}`
    );
    await mkdir(outDir, { recursive: true });
    await writeFile(resolve(outDir, 'persist-results.json'), JSON.stringify({ summary, results }, null, 2));
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await closeDatabase();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
