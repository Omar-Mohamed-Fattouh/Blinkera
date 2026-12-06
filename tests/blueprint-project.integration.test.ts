import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildDeterministicBusinessBlueprint } from '../shared/domain/src/business-blueprint';
import {
  assessDiscoveryCompleteness,
  type DiscoveryAnswer
} from '../shared/domain/src/business-discovery';
import { approveBuyerBlueprint } from '../database/src/ai-discovery';
import {
  createProjectFromBlueprintSession,
  loadBlueprintProjectDefaults
} from '../database/src/blueprint-project';
import { syncCategoryCatalog } from '../database/src/catalog';
import {
  applyBlueprintRequirementDecisions
} from '../shared/domain/src/business-blueprint';
import * as schema from '../database/src/schema';

const migrationDirectory = join(process.cwd(), 'database', 'drizzle');
const migrationFiles = readdirSync(migrationDirectory)
  .filter((name) => /^\d+_.*\.sql$/.test(name))
  .sort();

async function applyMigrations(client: PGlite) {
  for (const migrationFile of migrationFiles) {
    await client.exec(readFileSync(join(migrationDirectory, migrationFile), 'utf8'));
  }
}

const clothingAnswers: DiscoveryAnswer[] = [
  { dimension: 'goal', questionId: 'goal_outcome', question: 'goal', answer: 'Launch clothing brand', skipped: false, source: 'customer_confirmed' },
  { dimension: 'situation', questionId: 'situation_new_or_existing', question: 'sit', answer: 'Brand new', skipped: false, source: 'customer_confirmed' },
  { dimension: 'financial', questionId: 'financial_budget', question: 'budget', answer: 'EGP 250000', skipped: false, source: 'customer_confirmed' },
  { dimension: 'location', questionId: 'location_ops', question: 'loc', answer: 'Cairo', skipped: false, source: 'customer_confirmed' },
  { dimension: 'scope', questionId: 'scope_offer', question: 'offer', answer: 'Casual apparel', skipped: false, source: 'customer_confirmed' },
  { dimension: 'scope', questionId: 'scope_make_or_buy', question: 'make', answer: 'Manufacture', skipped: false, source: 'customer_confirmed' }
];

describe('blueprint → project handoff', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    await applyMigrations(client);
    db = drizzle(client, { schema });
    await syncCategoryCatalog(db);
    await db.insert(schema.user).values({
      id: 'user-buyer',
      name: 'Buyer One',
      email: 'buyer@example.test',
      emailVerified: true
    });
    await db.insert(schema.organization).values({
      id: 'org-buyer',
      name: 'Buyer Co',
      slug: 'buyer-co',
      kind: 'customer',
      createdAt: new Date()
    });
    await db.insert(schema.member).values({
      id: 'member-buyer',
      organizationId: 'org-buyer',
      userId: 'user-buyer',
      role: 'owner'
    });
  });

  afterEach(async () => {
    await client.close();
  });

  it('prefills and creates a project with suggested requirements from a blueprint version', async () => {
    const completeness = assessDiscoveryCompleteness({
      idea: 'Start a clothing brand in Cairo',
      answers: clothingAnswers
    });
    const blueprint = buildDeterministicBusinessBlueprint({
      idea: 'Start a clothing brand in Cairo',
      answers: clothingAnswers,
      completeness
    });

    const [session] = await db
      .insert(schema.aiDiscoverySessions)
      .values({
        userId: 'user-buyer',
        organizationId: 'org-buyer',
        ideaText: 'Start a clothing brand in Cairo',
        locale: 'en',
        stage: completeness.stage,
        completenessScore: completeness.score,
        answersJson: JSON.stringify(clothingAnswers)
      })
      .returning({ id: schema.aiDiscoverySessions.id });

    await db.insert(schema.aiBlueprintVersions).values({
      discoverySessionId: session!.id,
      versionNumber: 1,
      blueprintJson: JSON.stringify(blueprint),
      adapter: 'deterministic_dev',
      promptVersion: 'business-blueprint.v1',
      createdByUserId: 'user-buyer'
    });

    const loaded = await loadBlueprintProjectDefaults(db, {
      sessionId: session!.id,
      userId: 'user-buyer'
    });
    expect(loaded.status).toBe('ok');
    if (loaded.status !== 'ok') {
      return;
    }
    expect(loaded.defaults.name.toLowerCase()).toContain('clothing');
    expect(loaded.defaults.budget).toContain('250000');

    const blocked = await createProjectFromBlueprintSession(db, {
      userId: 'user-buyer',
      organizationId: 'org-buyer',
      sessionId: session!.id,
      name: loaded.defaults.name,
      objective: loaded.defaults.idea,
      budget: loaded.defaults.budget,
      deadline: loaded.defaults.deadline
    });
    expect(blocked.status).toBe('blueprint_not_approved');

    const decisions = loaded.blueprint.operationalNeeds.map((need) => ({
      id: need.id,
      decision: 'accepted' as const
    }));
    const revised = applyBlueprintRequirementDecisions(loaded.blueprint, decisions);
    await db.insert(schema.aiBlueprintVersions).values({
      discoverySessionId: session!.id,
      versionNumber: 2,
      blueprintJson: JSON.stringify(revised),
      adapter: 'deterministic_dev',
      promptVersion: 'business-blueprint.buyer-revise.v1',
      createdByUserId: 'user-buyer'
    });

    const approved = await approveBuyerBlueprint(db, {
      sessionId: session!.id,
      userId: 'user-buyer'
    });
    expect(approved.status).toBe('ok');

    const created = await createProjectFromBlueprintSession(db, {
      userId: 'user-buyer',
      organizationId: 'org-buyer',
      sessionId: session!.id,
      name: loaded.defaults.name,
      objective: loaded.defaults.idea,
      budget: loaded.defaults.budget,
      deadline: loaded.defaults.deadline
    });
    expect(created.status).toBe('created');
    if (created.status !== 'created') {
      return;
    }
    expect(created.requirementCount).toBeGreaterThan(0);

    const requirements = await db
      .select()
      .from(schema.projectRequirements)
      .where(eq(schema.projectRequirements.projectId, created.project.id));
    expect(requirements.length).toBe(created.requirementCount);
    expect(requirements.every((row) => row.origin === 'ai_inferred')).toBe(true);
    expect(requirements.every((row) => row.status === 'suggested')).toBe(true);

    const dependencyEdges = await db
      .select()
      .from(schema.projectRequirementDependencies);
    const requirementIds = new Set(requirements.map((row) => row.id));
    expect(dependencyEdges.every((edge) =>
      requirementIds.has(edge.requirementId) && requirementIds.has(edge.dependsOnRequirementId)
    )).toBe(true);
    expect(dependencyEdges.every((edge) => edge.source === 'blueprint')).toBe(true);

    const [linked] = await db
      .select({ projectId: schema.aiBlueprintVersions.projectId })
      .from(schema.aiBlueprintVersions)
      .where(eq(schema.aiBlueprintVersions.id, created.blueprintVersionId));
    expect(linked?.projectId).toBe(created.project.id);
  });

  it('rejects outsiders and missing blueprints', async () => {
    const missing = await createProjectFromBlueprintSession(db, {
      userId: 'user-buyer',
      organizationId: 'org-buyer',
      sessionId: '11111111-1111-4111-8111-111111111111',
      name: 'No blueprint',
      objective: 'Should fail',
      budget: '',
      deadline: ''
    });
    expect(missing.status).toBe('blueprint_not_found');

    await db.insert(schema.user).values({
      id: 'user-outsider',
      name: 'Outsider',
      email: 'out@example.test',
      emailVerified: true
    });
    await db.insert(schema.organization).values({
      id: 'org-other',
      name: 'Other Co',
      slug: 'other-co',
      kind: 'customer',
      createdAt: new Date()
    });
    await db.insert(schema.member).values({
      id: 'member-other',
      organizationId: 'org-other',
      userId: 'user-outsider',
      role: 'owner'
    });

    const forbidden = await createProjectFromBlueprintSession(db, {
      userId: 'user-outsider',
      organizationId: 'org-buyer',
      sessionId: '11111111-1111-4111-8111-111111111111',
      name: 'Forbidden',
      objective: 'Should fail',
      budget: '',
      deadline: ''
    });
    expect(forbidden.status).toBe('forbidden');
  });
});
