/**
 * Local-only: submit a batch of SYNTH provider proposals against published opportunities.
 */
import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, asc, eq, ne } from 'drizzle-orm';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { closeDatabase, getDatabase } from '../src/index';
import { submitProposal, upsertProposalDraft } from '../src/proposals';
import {
  member,
  opportunities,
  opportunityMatches,
  organization
} from '../src/schema';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../..');
for (const relative of ['.env', 'database/.env', 'frontend/.env', 'frontend/.env.local']) {
  config({ path: resolve(repoRoot, relative), override: false });
}
config({ path: resolve(repoRoot, 'frontend/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env.local'), override: true });

const LIMIT = Number(process.env.PROPOSAL_SEED_LIMIT || process.argv[2] || 30);

async function main() {
  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  const db = getDatabase(DATABASE_URL);

  const published = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      categorySlug: opportunities.categorySlug
    })
    .from(opportunities)
    .where(eq(opportunities.status, 'published'))
    .orderBy(asc(opportunities.createdAt))
    .limit(LIMIT);

  let drafted = 0;
  let submitted = 0;
  const failures: Array<{ opportunityId: string; status: string }> = [];

  for (const opportunity of published) {
    const [match] = await db
      .select({
        providerOrganizationId: opportunityMatches.providerOrganizationId
      })
      .from(opportunityMatches)
      .innerJoin(organization, eq(organization.id, opportunityMatches.providerOrganizationId))
      .where(and(
        eq(opportunityMatches.opportunityId, opportunity.id),
        eq(opportunityMatches.status, 'eligible'),
        ne(organization.kind, 'platform')
      ))
      .limit(1);
    if (!match) {
      failures.push({ opportunityId: opportunity.id, status: 'no_match' });
      continue;
    }

    const [owner] = await db
      .select({ userId: member.userId })
      .from(member)
      .where(and(
        eq(member.organizationId, match.providerOrganizationId),
        eq(member.role, 'owner')
      ))
      .limit(1);
    if (!owner) {
      failures.push({ opportunityId: opportunity.id, status: 'no_owner' });
      continue;
    }

    const draft = await upsertProposalDraft(db, {
      userId: owner.userId,
      organizationId: match.providerOrganizationId,
      opportunityId: opportunity.id,
      title: `عرض — ${opportunity.title}`.slice(0, 160),
      summary: 'عرض تجريبي محلي للمراجعة التشغيلية. ليس عرضاً تجارياً حقيقياً.',
      priceAmount: '25000.00',
      currency: 'EGP',
      deliveryTimeline: '45 يوماً',
      commercialTerms: 'صافي 30 يوماً'
    });
    if (draft.status !== 'saved') {
      failures.push({ opportunityId: opportunity.id, status: `draft:${draft.status}` });
      continue;
    }
    drafted += 1;

    const submit = await submitProposal(db, {
      userId: owner.userId,
      organizationId: match.providerOrganizationId,
      proposalId: draft.proposalId
    });
    if (submit.status !== 'submitted') {
      failures.push({ opportunityId: opportunity.id, status: `submit:${submit.status}` });
      continue;
    }
    submitted += 1;
  }

  console.log(JSON.stringify({
    limit: LIMIT,
    candidates: published.length,
    drafted,
    submitted,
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
