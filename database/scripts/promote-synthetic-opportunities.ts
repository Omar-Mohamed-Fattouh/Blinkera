/**
 * Local-only: promote a batch of SYNTH draft projects into published opportunities
 * so ops/CEO marketplace queues show real rows after the PE8 synthetic seed.
 */
import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { asc, eq } from 'drizzle-orm';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { closeDatabase, getDatabase } from '../src/index';
import { submitProjectForAnalysis, approveProjectAnalysis } from '../src/analysis';
import { prepareOpportunityFromProject, publishOpportunity } from '../src/opportunities';
import { projectRequirements, projects, user } from '../src/schema';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../..');
for (const relative of ['.env', 'database/.env', 'frontend/.env', 'frontend/.env.local']) {
  config({ path: resolve(repoRoot, relative), override: false });
}
config({ path: resolve(repoRoot, 'frontend/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env.local'), override: true });

const LIMIT = Number(process.env.PROMOTE_LIMIT || process.argv[2] || 40);

async function main() {
  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  const db = getDatabase(DATABASE_URL);

  const [ops] = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(eq(user.email, process.env.PLATFORM_OWNER_EMAIL?.trim().toLowerCase() || 'omar@blinkera.local'))
    .limit(1);
  if (!ops) {
    throw new Error('Platform owner missing — run db:seed-platform-owner first.');
  }

  const drafts = await db
    .select({
      id: projects.id,
      organizationId: projects.organizationId,
      createdByUserId: projects.createdByUserId,
      name: projects.name,
      status: projects.status
    })
    .from(projects)
    .where(eq(projects.status, 'draft'))
    .orderBy(asc(projects.createdAt))
    .limit(LIMIT);

  let analyzed = 0;
  let approved = 0;
  let prepared = 0;
  let published = 0;
  const failures: Array<{ projectId: string; step: string; status: string }> = [];

  for (const project of drafts) {
    const submit = await submitProjectForAnalysis(db, {
      userId: project.createdByUserId,
      organizationId: project.organizationId,
      projectId: project.id
    });
    if (submit.status !== 'analyzed' && submit.status !== 'ok') {
      // accept both analyzed and any success-shaped variant
      if (submit.status !== 'analyzed') {
        failures.push({ projectId: project.id, step: 'analyze', status: submit.status });
        continue;
      }
    }
    analyzed += 1;

    const approve = await approveProjectAnalysis(db, {
      userId: project.createdByUserId,
      organizationId: project.organizationId,
      projectId: project.id
    });
    if (approve.status !== 'approved') {
      failures.push({ projectId: project.id, step: 'approve', status: approve.status });
      continue;
    }
    approved += 1;

    const requirements = await db
      .select({ id: projectRequirements.id })
      .from(projectRequirements)
      .where(eq(projectRequirements.projectId, project.id));

    const requirementIds = requirements.length > 0
      ? requirements.map((row) => row.id)
      : [undefined];

    for (const requirementId of requirementIds) {
      const prep = await prepareOpportunityFromProject(db, {
        userId: ops.id,
        projectId: project.id,
        requirementId
      });
      if (prep.status !== 'created') {
        failures.push({
          projectId: project.id,
          step: `prepare:${requirementId ?? 'legacy'}`,
          status: prep.status
        });
        continue;
      }
      prepared += 1;

      const pub = await publishOpportunity(db, {
        userId: ops.id,
        opportunityId: prep.opportunity.id
      });
      if (pub.status !== 'published') {
        failures.push({
          projectId: project.id,
          step: `publish:${prep.opportunity.id}`,
          status: pub.status
        });
        continue;
      }
      published += 1;
    }
  }

  console.log(JSON.stringify({
    opsEmail: ops.email,
    limit: LIMIT,
    candidates: drafts.length,
    analyzed,
    approved,
    prepared,
    published,
    failureCount: failures.length,
    failures: failures.slice(0, 10)
  }, null, 2));

  await closeDatabase();
}

main().catch(async (error) => {
  console.error(error);
  try {
    await closeDatabase();
  } catch {
    // ignore
  }
  process.exit(1);
});
