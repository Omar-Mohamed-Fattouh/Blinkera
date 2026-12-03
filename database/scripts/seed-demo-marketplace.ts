/**
 * Labeled DEMO marketplace seed — not production customers.
 * Creates diverse buyers, projects, requirements, opportunities, providers, and competing proposals.
 */
import { config } from 'dotenv';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, eq } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { categoryCatalog } from '@blinkera/domain/categories';
import { buildDeterministicProjectAnalysis } from '@blinkera/domain/project-analysis';
import { scoreProposalDeterministic } from '@blinkera/domain/proposal-scoring';
import { syncCategoryCatalog } from '../src/catalog';
import { closeDatabase, getDatabase } from '../src/index';
import {
  account,
  member,
  opportunities,
  opportunityEvents,
  opportunityMatches,
  organization,
  projectAnalyses,
  projectAnalysisItems,
  projectEvents,
  projectRequirements,
  projects,
  proposalEvaluations,
  proposalEvents,
  proposals,
  proposalVersions,
  providerProfileCapabilities,
  providerProfileCategories,
  providerProfiles,
  user
} from '../src/schema';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../..');
for (const relative of ['.env', 'frontend/.env', 'frontend/.env.local', 'database/.env']) {
  config({ path: resolve(repoRoot, relative), override: false });
}
config({ path: resolve(repoRoot, 'database/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env'), override: true });
config({ path: resolve(repoRoot, 'frontend/.env.local'), override: true });

const BUYER_COUNT = 50;
const PROJECT_COUNT = 100;
const PROVIDER_COUNT = 80;
const PUBLISH_PROJECT_LIMIT = 35;
const DEMO_BUYER_PASSWORD = 'DemoBuyerLocal1!';
const DEMO_PROVIDER_PASSWORD = 'DemoProviderLocal1!';

function id(prefix: string, key: string): string {
  return `${prefix}_${createHash('sha256').update(key).digest('hex').slice(0, 20)}`;
}

function pick<T>(items: readonly T[], index: number): T {
  return items[index % items.length] as T;
}

const projectBlueprints: Array<{
  industry: string;
  title: string;
  idea: string;
  product: string;
  quantity: string;
  location: string;
  budget: string;
  deadline: string;
  materials: string;
  quality: string;
  categories: string[];
}> = [
  {
    industry: 'software',
    title: 'Doctor appointment booking platform',
    idea: 'Build a SaaS platform for booking doctor appointments with patient reminders and clinic dashboards.',
    product: 'Web + mobile booking product',
    quantity: 'MVP for 200 clinics, then scale',
    location: 'Remote with Cairo kickoff',
    budget: 'EGP 100000 phase 1',
    deadline: '12 weeks to MVP',
    materials: 'Next.js, PostgreSQL, SMS notifications, Arabic/English UI',
    quality: 'UAT checklist, uptime SLA target 99%',
    categories: ['software-development', 'ui-ux-design', 'digital-marketing', 'legal-services']
  },
  {
    industry: 'factory',
    title: 'Small packaging line in 10th of Ramadan',
    idea: 'Open a packaging production line for food cartons with local operators.',
    product: 'Carton packaging line + installation',
    quantity: '1 line, 3 machines, first 3 months volume plan',
    location: '10th of Ramadan industrial zone',
    budget: 'EGP 850000 equipment + fit-out',
    deadline: 'Site ready in 10 weeks',
    materials: 'Corrugated capacity, electrical load, spare parts kit',
    quality: 'Factory acceptance test before handover',
    categories: ['equipment', 'manufacturing', 'engineering', 'logistics']
  },
  {
    industry: 'cafe',
    title: 'Specialty coffee cafe launch in New Cairo',
    idea: 'Launch a specialty cafe with branding, fit-out, POS, and opening campaign.',
    product: 'Cafe concept + operations setup',
    quantity: '1 branch, 40 seats',
    location: 'New Cairo',
    budget: 'EGP 1.2M all-in soft estimate',
    deadline: 'Opening in 16 weeks',
    materials: 'Espresso machines, furniture, packaging, uniforms',
    quality: 'Health permits, supplier samples, staff training',
    categories: ['construction', 'equipment', 'digital-marketing', 'accounting']
  },
  {
    industry: 'brand',
    title: 'Private-label skincare brand first SKU set',
    idea: 'Launch 4 skincare SKUs with manufacturing, packaging, and digital launch.',
    product: 'Private-label skincare',
    quantity: '8000 units first batch across 4 SKUs',
    location: 'Manufacture in Egypt, ship to Giza warehouse',
    budget: 'EGP 600000 including first ads',
    deadline: 'First batch in 14 weeks',
    materials: 'Formulas, bottles, labels, cartons',
    quality: 'Stability samples and batch QC',
    categories: ['manufacturing', 'packaging-and-printing', 'digital-marketing', 'raw-materials']
  },
  {
    industry: 'hotel',
    title: 'Boutique hotel soft renovation in Alexandria',
    idea: 'Refresh 28 rooms, lobby, and booking website for a boutique hotel.',
    product: 'Interior refresh + booking site',
    quantity: '28 rooms + public areas',
    location: 'Alexandria',
    budget: 'EGP 4.5M renovation envelope',
    deadline: 'Phased completion in 5 months',
    materials: 'Furniture, lighting, soft finishes, AV',
    quality: 'Punch lists and guest-ready standards',
    categories: ['construction', 'engineering', 'software-development', 'digital-marketing']
  },
  {
    industry: 'sports',
    title: 'Football academy turf and booking system',
    idea: 'Build two 5-a-side pitches with lighting, booking software, and sponsorship kit.',
    product: 'Sports facility + ops software',
    quantity: '2 pitches + clubhouse fit-out',
    location: '6th of October',
    budget: 'EGP 3.2M',
    deadline: 'Ready before next season (20 weeks)',
    materials: 'Artificial turf, poles, nets, LED lighting',
    quality: 'FIFA-quality turf certificate preferred',
    categories: ['construction', 'equipment', 'software-development', 'digital-marketing']
  },
  {
    industry: 'club',
    title: 'Social club F&B and membership CRM',
    idea: 'Modernize club restaurant ops and launch membership CRM with renewals.',
    product: 'F&B upgrade + CRM',
    quantity: '1 clubhouse restaurant + 3000 members',
    location: 'Maadi',
    budget: 'EGP 2.1M',
    deadline: 'CRM live in 10 weeks; F&B in 18 weeks',
    materials: 'Kitchen equipment, POS, member cards',
    quality: 'Food safety + data privacy review',
    categories: ['equipment', 'software-development', 'accounting', 'legal-services']
  },
  {
    industry: 'logistics',
    title: 'Cold-chain last-mile for pharma samples',
    idea: 'Need refrigerated last-mile partners and packaging for temperature-sensitive samples.',
    product: 'Cold logistics service',
    quantity: '120 weekly drops across Greater Cairo',
    location: 'Cairo / Giza / Qalyubia',
    budget: 'EGP 180000 per quarter',
    deadline: 'Pilot in 6 weeks',
    materials: 'Validated coolers, data loggers',
    quality: 'Temperature excursion SOP and insurance',
    categories: ['logistics', 'packaging-and-printing', 'professional-services']
  },
  {
    industry: 'import',
    title: 'Import CNC routers for makerspace',
    idea: 'Import three CNC routers, clear customs, install, and train operators.',
    product: 'CNC equipment import + install',
    quantity: '3 machines',
    location: 'Deliver to New Borg El Arab',
    budget: 'EGP 2.8M landed cost target',
    deadline: 'On site in 12 weeks',
    materials: 'Machines, spindles, spare toolkits',
    quality: 'CE docs, installation checklist, training',
    categories: ['equipment', 'logistics', 'engineering', 'maintenance']
  },
  {
    industry: 'ecommerce',
    title: 'D2C furniture brand ecommerce stack',
    idea: 'Launch ecommerce for modular furniture with photography, ads, and fulfillment.',
    product: 'Ecommerce + creative + fulfillment',
    quantity: '80 SKUs online, first 3 months GMV plan',
    location: 'Warehouse in Obour, nationwide delivery',
    budget: 'EGP 950000',
    deadline: 'Store live in 9 weeks',
    materials: 'Product photos, packaging, courier contracts',
    quality: 'Return rate KPI and SLA with courier',
    categories: ['software-development', 'digital-marketing', 'logistics', 'packaging-and-printing']
  }
];

function composeObjective(blueprint: (typeof projectBlueprints)[number], index: number): string {
  return [
    `Business idea: ${blueprint.idea} (demo variant #${index + 1}).`,
    `Product or service: ${blueprint.product}`,
    `Quantity / scope: ${blueprint.quantity}`,
    `Preferred location: ${blueprint.location}`,
    `Materials / specifications: ${blueprint.materials}`,
    `Quality / certifications: ${blueprint.quality}`,
    `Additional requirements: Demo seed project for ${blueprint.industry}. Not a live customer.`
  ].join('\n\n');
}

async function ensureUser(
  db: ReturnType<typeof getDatabase>,
  input: { key: string; email: string; name: string; passwordHash: string }
) {
  const userId = id('user', input.key);
  const [existing] = await db.select().from(user).where(eq(user.email, input.email)).limit(1);
  if (!existing) {
    await db.insert(user).values({
      id: userId,
      name: input.name,
      email: input.email,
      emailVerified: true,
      createdAt: new Date(),
      updatedAt: new Date()
    });
  }
  const resolvedId = existing?.id ?? userId;
  const [credential] = await db
    .select()
    .from(account)
    .where(and(eq(account.userId, resolvedId), eq(account.providerId, 'credential')))
    .limit(1);
  if (!credential) {
    await db.insert(account).values({
      id: id('acct', input.key),
      accountId: resolvedId,
      providerId: 'credential',
      userId: resolvedId,
      password: input.passwordHash,
      createdAt: new Date(),
      updatedAt: new Date()
    });
  }
  return resolvedId;
}

async function ensureOrg(
  db: ReturnType<typeof getDatabase>,
  input: { key: string; name: string; kind: 'customer' | 'provider'; userId: string }
) {
  const orgId = id('org', input.key);
  await db.insert(organization).values({
    id: orgId,
    name: input.name,
    slug: `${input.key}`.slice(0, 48),
    kind: input.kind,
    createdAt: new Date()
  }).onConflictDoNothing();

  const memberId = id('mem', `${input.key}:${input.userId}`);
  const [existingMember] = await db
    .select()
    .from(member)
    .where(and(eq(member.organizationId, orgId), eq(member.userId, input.userId)))
    .limit(1);
  if (!existingMember) {
    await db.insert(member).values({
      id: memberId,
      organizationId: orgId,
      userId: input.userId,
      role: 'owner'
    });
  }
  return orgId;
}

async function main() {
  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  const db = getDatabase(DATABASE_URL);
  const buyerHash = await hashPassword(DEMO_BUYER_PASSWORD);
  const providerHash = await hashPassword(DEMO_PROVIDER_PASSWORD);

  try {
    await syncCategoryCatalog(db);
    const validSlugs = new Set(categoryCatalog.map((entry) => entry.slug));

    const buyerIds: string[] = [];
    for (let i = 0; i < BUYER_COUNT; i += 1) {
      const key = `demo-buyer-${i + 1}`;
      const userId = await ensureUser(db, {
        key,
        email: `buyer${i + 1}@demo.blinkera.local`,
        name: `Demo Buyer ${i + 1} / مشتري تجريبي ${i + 1}`,
        passwordHash: buyerHash
      });
      await ensureOrg(db, {
        key: `demo-buyer-org-${i + 1}`,
        name: `Demo Buyer Co ${i + 1} / شركة مشترٍ تجريبية ${i + 1}`,
        kind: 'customer',
        userId
      });
      buyerIds.push(userId);
    }

    const providerMeta: Array<{ orgId: string; userId: string; categories: string[] }> = [];
    const providerCategoryPools = [
      ['software-development', 'ui-ux-design'],
      ['digital-marketing'],
      ['manufacturing', 'packaging-and-printing'],
      ['equipment', 'maintenance'],
      ['construction', 'engineering'],
      ['logistics'],
      ['accounting', 'legal-services'],
      ['raw-materials', 'suppliers'],
      ['professional-services', 'consulting'],
      ['technology', 'software-development']
    ];

    for (let i = 0; i < PROVIDER_COUNT; i += 1) {
      const key = `demo-provider-${i + 1}`;
      const userId = await ensureUser(db, {
        key,
        email: `provider${i + 1}@demo.blinkera.local`,
        name: `Demo Provider Contact ${i + 1} / جهة مزوّد تجريبية ${i + 1}`,
        passwordHash: providerHash
      });
      const categories = pick(providerCategoryPools, i).filter((slug) => validSlugs.has(slug));
      const orgId = await ensureOrg(db, {
        key: `demo-provider-org-${i + 1}`,
        name: `Demo ${categories[0] ?? 'general'} Provider ${i + 1} / مزوّد تجريبي ${i + 1}`,
        kind: 'provider',
        userId
      });
      await db.insert(providerProfiles).values({
        organizationId: orgId,
        summary: `Demo listed provider specializing in ${categories.join(', ')}. Seed data only.`,
        serviceArea: pick(['Greater Cairo', 'Alexandria', 'Nationwide Egypt', 'Delta + Canal'], i),
        status: 'listed',
        updatedByUserId: userId
      }).onConflictDoNothing();
      for (const slug of categories) {
        await db.insert(providerProfileCategories).values({
          organizationId: orgId,
          categorySlug: slug
        }).onConflictDoNothing();
      }
      await db.insert(providerProfileCapabilities).values({
        organizationId: orgId,
        capability: pick(['Turnkey delivery', 'On-site install', 'Arabic support', 'Export docs', 'Rapid prototype'], i)
      }).onConflictDoNothing();
      providerMeta.push({ orgId, userId, categories });
    }

    let createdProjects = 0;
    let createdRequirements = 0;
    let createdOpportunities = 0;
    let createdProposals = 0;
    let createdEvaluations = 0;

    for (let i = 0; i < PROJECT_COUNT; i += 1) {
      const blueprint = pick(projectBlueprints, i);
      const buyerIndex = i % BUYER_COUNT;
      const buyerUserId = buyerIds[buyerIndex]!;
      const buyerOrgId = id('org', `demo-buyer-org-${buyerIndex + 1}`);
      const objective = composeObjective(blueprint, i);
      const [existingProject] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.organizationId, buyerOrgId), eq(projects.name, `${blueprint.title} #${i + 1}`)))
        .limit(1);

      let projectId = existingProject?.id;
      if (!projectId) {
        const [created] = await db.insert(projects).values({
          organizationId: buyerOrgId,
          createdByUserId: buyerUserId,
          name: `${blueprint.title} #${i + 1}`,
          objective,
          budget: blueprint.budget,
          deadline: blueprint.deadline,
          status: i < PUBLISH_PROJECT_LIMIT ? 'approved' : (i % 5 === 0 ? 'awaiting_review' : 'draft')
        }).returning();
        projectId = created.id;
        await db.insert(projectEvents).values({
          projectId,
          actorUserId: buyerUserId,
          eventType: 'created'
        });
        createdProjects += 1;
      }

      const analysisInput = {
        name: `${blueprint.title} #${i + 1}`,
        objective,
        budget: blueprint.budget,
        deadline: blueprint.deadline
      };
      const analysisDraft = buildDeterministicProjectAnalysis(analysisInput);
      const [existingAnalysis] = await db
        .select({ id: projectAnalyses.id })
        .from(projectAnalyses)
        .where(eq(projectAnalyses.projectId, projectId))
        .limit(1);

      let analysisId = existingAnalysis?.id;
      if (!analysisId) {
        const [analysis] = await db.insert(projectAnalyses).values({
          projectId,
          adapter: 'deterministic_dev',
          summary: analysisDraft.summary.slice(0, 1000),
          suggestedCategorySlug: analysisDraft.suggestedCategorySlug && validSlugs.has(analysisDraft.suggestedCategorySlug)
            ? analysisDraft.suggestedCategorySlug
            : blueprint.categories.find((slug) => validSlugs.has(slug)) ?? null,
          completenessScore: analysisDraft.completenessScore,
          createdByUserId: buyerUserId
        }).returning();
        analysisId = analysis.id;
        await db.insert(projectAnalysisItems).values(analysisDraft.items.slice(0, 12).map((item) => ({
          analysisId,
          kind: item.kind,
          content: item.content.slice(0, 2000),
          decision: item.decision
        })));
      }

      const requirementIds: string[] = [];
      for (const [reqIndex, categorySlug] of blueprint.categories.entries()) {
        if (!validSlugs.has(categorySlug)) continue;
        const title = categoryCatalog.find((entry) => entry.slug === categorySlug)?.label ?? categorySlug;
        const [existingReq] = await db
          .select({ id: projectRequirements.id, status: projectRequirements.status })
          .from(projectRequirements)
          .where(and(
            eq(projectRequirements.projectId, projectId),
            eq(projectRequirements.categorySlug, categorySlug)
          ))
          .limit(1);
        if (existingReq) {
          requirementIds.push(existingReq.id);
          continue;
        }
        const [requirement] = await db.insert(projectRequirements).values({
          projectId,
          analysisId,
          title,
          description: `${title} support for ${blueprint.title}. Demo seed requirement.`,
          categorySlug,
          priority: reqIndex === 0 ? 'critical' : reqIndex === 1 ? 'high' : 'optional',
          origin: 'ai_inferred',
          confidence: Math.max(40, 92 - reqIndex * 10),
          reason: `Demo AI-inferred need: ${title} is commonly required for ${blueprint.industry} launches.`,
          status: i < PUBLISH_PROJECT_LIMIT ? 'approved' : 'suggested',
          sortOrder: reqIndex
        }).returning();
        requirementIds.push(requirement.id);
        createdRequirements += 1;
      }

      if (i >= PUBLISH_PROJECT_LIMIT) {
        continue;
      }

      for (const requirementId of requirementIds) {
        const [requirement] = await db
          .select()
          .from(projectRequirements)
          .where(eq(projectRequirements.id, requirementId))
          .limit(1);
        if (!requirement?.categorySlug) continue;

        const [existingOpp] = await db
          .select({ id: opportunities.id, status: opportunities.status })
          .from(opportunities)
          .where(eq(opportunities.requirementId, requirementId))
          .limit(1);

        let opportunityId = existingOpp?.id;
        if (!opportunityId) {
          const [opportunity] = await db.insert(opportunities).values({
            projectId,
            requirementId,
            title: `${requirement.title} — ${blueprint.title} #${i + 1}`,
            publicBrief: [
              `Need: ${requirement.title}`,
              `Project: ${blueprint.title}`,
              `Scope: ${blueprint.quantity}`,
              `Location: ${blueprint.location}`,
              `Budget context: ${blueprint.budget}`,
              'Demo opportunity. Providers: submit capability, price, lead time.'
            ].join('\n'),
            categorySlug: requirement.categorySlug,
            status: 'published',
            createdByUserId: buyerUserId,
            publishedByUserId: buyerUserId,
            publishedAt: new Date()
          }).returning();
          opportunityId = opportunity.id;
          await db.insert(opportunityEvents).values([
            { opportunityId, actorUserId: buyerUserId, eventType: 'created' },
            { opportunityId, actorUserId: buyerUserId, eventType: 'published' }
          ]);
          await db.update(projectRequirements).set({
            status: 'published',
            updatedAt: new Date()
          }).where(eq(projectRequirements.id, requirementId));
          createdOpportunities += 1;

          const matchedProviders = providerMeta.filter((provider) => (
            provider.categories.includes(requirement.categorySlug!)
          )).slice(0, 8);
          for (const provider of matchedProviders) {
            await db.insert(opportunityMatches).values({
              opportunityId,
              providerOrganizationId: provider.orgId,
              eligibilityReason: `Listed provider category match: ${requirement.categorySlug}`,
              status: 'eligible'
            }).onConflictDoNothing();
          }

          const competitors = matchedProviders.slice(0, 4);
          const prices = competitors.map((_, idx) => (45000 + idx * 12000 + (i % 7) * 1500).toFixed(2));
          for (const [idx, provider] of competitors.entries()) {
            const [proposal] = await db.insert(proposals).values({
              opportunityId,
              providerOrganizationId: provider.orgId,
              status: 'submitted',
              currentVersion: 1,
              createdByUserId: provider.userId
            }).returning();
            await db.insert(proposalVersions).values({
              proposalId: proposal.id,
              versionNumber: 1,
              title: `${requirement.title} proposal from demo provider`,
              summary: [
                `We can deliver ${requirement.title.toLowerCase()} for this ${blueprint.industry} initiative.`,
                'Includes kickoff workshop, weekly progress notes, and acceptance checklist.',
                `Relevant experience in ${requirement.categorySlug} for Egyptian SMEs.`,
                'Demo proposal content only — not a live commercial offer.'
              ].join(' '),
              priceAmount: prices[idx]!,
              currency: 'EGP',
              deliveryTimeline: pick(['6 weeks', '8 weeks', '10 weeks', '45 days', '12 weeks'], idx + i),
              commercialTerms: '40% advance, 40% midpoint, 20% on acceptance. Demo terms only.',
              createdByUserId: provider.userId
            });
            await db.insert(proposalEvents).values({
              proposalId: proposal.id,
              actorUserId: provider.userId,
              eventType: 'submitted'
            });
            createdProposals += 1;

            const score = scoreProposalDeterministic({
              summary: 'Detailed delivery plan with weekly progress notes and acceptance checklist for Egyptian SME projects.',
              priceAmount: prices[idx]!,
              currency: 'EGP',
              deliveryTimeline: pick(['6 weeks', '8 weeks', '10 weeks', '45 days', '12 weeks'], idx + i),
              commercialTerms: '40% advance, 40% midpoint, 20% on acceptance. Demo terms only.',
              peerPriceAmounts: prices.filter((_, peerIdx) => peerIdx !== idx),
              providerListed: true,
              providerCategoryMatch: true,
              opportunityCategorySlug: requirement.categorySlug
            });
            await db.insert(proposalEvaluations).values({
              proposalId: proposal.id,
              proposalVersion: 1,
              adapter: score.adapter,
              totalScore: score.totalScore,
              criteriaJson: JSON.stringify(score.criteria),
              risksJson: JSON.stringify(score.risks),
              summary: score.summary,
              createdByUserId: provider.userId
            });
            await db.update(proposals).set({ status: 'under_review', updatedAt: new Date() }).where(eq(proposals.id, proposal.id));
            createdEvaluations += 1;
          }
        }
      }
    }

    console.info(JSON.stringify({
      level: 'info',
      event: 'seed.demo_marketplace_ready',
      note: 'All rows are labeled demo seed data — not real customers.',
      buyers: BUYER_COUNT,
      buyerPassword: DEMO_BUYER_PASSWORD,
      providers: PROVIDER_COUNT,
      providerPassword: DEMO_PROVIDER_PASSWORD,
      projectsTarget: PROJECT_COUNT,
      createdProjects,
      createdRequirements,
      createdOpportunities,
      createdProposals,
      createdEvaluations,
      next: 'Sign in as ops@blinkera.local → /admin → review published opportunities and proposal rankings'
    }, null, 2));
  } finally {
    await closeDatabase();
  }
}

main().catch((error: unknown) => {
  console.error(JSON.stringify({
    level: 'error',
    event: 'seed.demo_marketplace_failed',
    message: error instanceof Error ? error.message : String(error)
  }));
  process.exitCode = 1;
});
