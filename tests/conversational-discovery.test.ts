import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { describe, expect, it } from 'vitest';
import { runConversationalDiscoveryTurn } from '../ai/src/conversational-discovery';
import {
  bootstrapLiveBriefFromLegacySession,
  calculateDiscoveryMetrics,
  createEmptyLiveBusinessBrief,
  liveBriefToBusinessBlueprint
} from '../shared/domain/src/conversational-discovery';
import {
  appendConversationalDiscoveryTurn,
  approveBuyerBlueprint,
  createConversationalDiscoverySession,
  generateAndStoreBlueprint,
  getConversationalDiscoverySession,
  updateDiscoveryBriefField
} from '../database/src/ai-discovery';
import { createProjectFromBlueprintSession } from '../database/src/blueprint-project';
import { approveProjectAnalysis, submitProjectForAnalysis } from '../database/src/analysis';
import * as schema from '../database/src/schema';

async function createMigratedDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  const migrationsDir = join(process.cwd(), 'database', 'drizzle');
  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();
  for (const file of files) {
    const sqlText = readFileSync(join(migrationsDir, file), 'utf8');
    await client.exec(sqlText);
  }
  return { client, db };
}

describe('Conversational Business Discovery (Scenarios A–H)', () => {
  it('Scenario A: extracts a complete business idea in one message without re-asking answered fields', async () => {
    const empty = createEmptyLiveBusinessBrief();
    const message =
      'I want to launch a casual clothing brand in Egypt focused on oversized T-shirts. ' +
      'My starting budget is EGP 50,000. I need help with branding, product design, samples, and manufacturing.';

    const turn = await runConversationalDiscoveryTurn(
      {
        locale: 'en',
        currentBrief: empty,
        messages: [],
        latestUserMessage: message
      },
      { environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' } }
    );

    expect(turn.brief.overview.location.value).toBe('Egypt');
    expect(turn.brief.overview.location.status).toBe('confirmed');
    expect(turn.brief.overview.industry.value).toBe('Apparel & Fashion');
    expect(turn.brief.budgetAndResources.estimatedBudget.value).toMatch(/50,000/);
    expect(turn.brief.budgetAndResources.estimatedBudget.status).toBe('confirmed');
    expect(turn.brief.executionRequirements.requiredServices.value).toContain('Branding & visual identity');
    expect(turn.brief.executionRequirements.requiredServices.value).toContain('Manufacturing & production');

    // All mandatory fields captured -> project readiness is ready even while optional fields remain!
    expect(turn.metrics.projectReadiness.mandatoryMissing).toHaveLength(0);
    expect(turn.metrics.projectReadiness.readyToProceed).toBe(true);
    expect(turn.metrics.informationCompleteness).toBeGreaterThanOrEqual(60);
    expect(turn.metrics.informationCompleteness).toBeLessThan(100);

    // Must not re-ask budget or location
    expect(turn.reply.toLowerCase()).not.toContain('what is your approximate starting budget');
    expect(turn.reply.toLowerCase()).not.toContain('where will you operate');
  });

  it('Scenario B: guides a vague business idea adaptively without premature readiness', async () => {
    const turn = await runConversationalDiscoveryTurn(
      {
        locale: 'en',
        currentBrief: createEmptyLiveBusinessBrief(),
        messages: [],
        latestUserMessage: "I want to start a business but I don't know exactly what I need."
      },
      { environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' } }
    );

    expect(turn.metrics.projectReadiness.readyToProceed).toBe(false);
    expect(turn.metrics.projectReadiness.mandatoryMissing.length).toBeGreaterThan(0);
    expect(turn.followUpChips.length).toBeGreaterThan(0);
  });

  it('Scenario C: explains unfamiliar technical terminology (GSM) and keeps AI suggestions unconfirmed', async () => {
    const turn = await runConversationalDiscoveryTurn(
      {
        locale: 'en',
        currentBrief: createEmptyLiveBusinessBrief('Oversized T-shirt brand'),
        messages: [],
        latestUserMessage: "I don't know what GSM means — can you explain?"
      },
      { environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' } }
    );

    expect(turn.reply.toLowerCase()).toContain('grams per square meter');
    expect(turn.brief.productOrService.technicalSpecs.status).toBe('suggested');
    expect(turn.brief.productOrService.technicalSpecs.provenance).toBe('ai_suggested');
    // Suggestions must NEVER be silently treated as confirmed!
    expect(turn.brief.productOrService.technicalSpecs.status).not.toBe('confirmed');
  });

  it('Scenario D: detects contradictory budget updates, tracks previousValue, and requires clarification', async () => {
    const first = await runConversationalDiscoveryTurn(
      {
        locale: 'en',
        currentBrief: createEmptyLiveBusinessBrief(),
        messages: [],
        latestUserMessage:
          'I want to launch a clothing brand in Egypt with a budget of EGP 50,000 for branding and manufacturing.'
      },
      { environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' } }
    );
    expect(first.brief.budgetAndResources.estimatedBudget.status).toBe('confirmed');

    const second = await runConversationalDiscoveryTurn(
      {
        locale: 'en',
        currentBrief: first.brief,
        messages: [{ role: 'user', content: 'Budget EGP 50,000' }],
        latestUserMessage: 'Actually my budget is now EGP 20,000.'
      },
      { environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' } }
    );

    expect(second.newContradictions.length).toBe(1);
    expect(second.brief.budgetAndResources.estimatedBudget.status).toBe('needs_clarification');
    expect(second.brief.budgetAndResources.estimatedBudget.previousValue).toMatch(/50,000/);
    expect(second.metrics.projectReadiness.readyToProceed).toBe(false);
    expect(second.reply).toMatch(/50,000/);
    expect(second.reply).toMatch(/20,000/);
  });

  it('Scenario E: extracts multiple separate requirements for multi-vendor projects', async () => {
    const turn = await runConversationalDiscoveryTurn(
      {
        locale: 'en',
        currentBrief: createEmptyLiveBusinessBrief(),
        messages: [],
        latestUserMessage:
          'Launching a casual clothing brand in Egypt, budget EGP 50,000. Need branding, product design, samples, manufacturing, and packaging.'
      },
      { environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' } }
    );

    expect(turn.brief.requirements.length).toBeGreaterThanOrEqual(4);
    const titles = turn.brief.requirements.map((r) => r.title.toLowerCase());
    expect(titles.some((t) => t.includes('branding'))).toBe(true);
    expect(titles.some((t) => t.includes('design'))).toBe(true);
    expect(titles.some((t) => t.includes('sampl'))).toBe(true);
    expect(titles.some((t) => t.includes('manufactur'))).toBe(true);
  });

  it('Scenario G: bootstraps legacy discovery sessions cleanly without losing existing answers', () => {
    const brief = bootstrapLiveBriefFromLegacySession({
      ideaText: 'Furniture workshop in Cairo',
      answers: [
        {
          dimension: 'financial',
          questionId: 'financial_budget',
          question: 'Budget?',
          answer: 'EGP 250,000',
          skipped: false,
          source: 'customer_confirmed'
        },
        {
          dimension: 'location',
          questionId: 'location_ops',
          question: 'Location?',
          answer: 'Cairo, Egypt',
          skipped: false,
          source: 'customer_confirmed'
        }
      ]
    });

    expect(brief.budgetAndResources.estimatedBudget.value).toBe('EGP 250,000');
    expect(brief.budgetAndResources.estimatedBudget.status).toBe('confirmed');
    expect(brief.overview.location.value).toBe('Cairo, Egypt');
    const metrics = calculateDiscoveryMetrics(brief);
    expect(metrics.informationCompleteness).toBeGreaterThan(0);
  });

  it('Scenario H: handles live AI failure honestly without fabricating AI success and preserves user state', async () => {
    const first = await runConversationalDiscoveryTurn(
      {
        locale: 'en',
        currentBrief: createEmptyLiveBusinessBrief(),
        messages: [],
        latestUserMessage: 'Clothing brand in Egypt, budget EGP 50,000, need branding and manufacturing.'
      },
      { environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' } }
    );

    const failedLive = await runConversationalDiscoveryTurn(
      {
        locale: 'en',
        currentBrief: first.brief,
        messages: [],
        latestUserMessage: 'We want to launch within 2 months.'
      },
      {
        environment: {
          BLINKERA_AI_PROVIDER: 'openai',
          OPENAI_API_KEY: 'sk-invalid-test-key',
          OPENAI_BASE_URL: 'http://127.0.0.1:1' // guaranteed transport failure
        }
      }
    );

    expect(failedLive.adapter).toBe('deterministic_dev');
    expect(failedLive.fallbackReason).toBeTruthy();
    expect(failedLive.aiError).toBeTruthy();
    // Existing brief facts AND new timeline are preserved!
    expect(failedLive.brief.budgetAndResources.estimatedBudget.value).toMatch(/50,000/);
    expect(failedLive.brief.timeline.expectedLaunchDate.value).toMatch(/2 months/i);
  });

  it('Scenarios F + Security: persists conversation, enforces ownership isolation, materializes project requirements, and enforces Buyer Service Fee gate', async () => {
    const { client, db } = await createMigratedDb();
    try {
      await db.insert(schema.user).values([
        { id: 'buyer-1', name: 'Omar', email: 'omar@example.com', emailVerified: true },
        { id: 'intruder-2', name: 'Other', email: 'other@example.com', emailVerified: true }
      ]);
      await db.insert(schema.organization).values([
        { id: 'org-buyer-1', name: 'Nile Apparel', slug: 'nile-apparel', kind: 'customer', createdAt: new Date() }
      ]);
      await db.insert(schema.member).values([
        { id: 'mem-1', organizationId: 'org-buyer-1', userId: 'buyer-1', role: 'owner' }
      ]);

      const turn = await runConversationalDiscoveryTurn(
        {
          locale: 'en',
          currentBrief: createEmptyLiveBusinessBrief(),
          messages: [],
          latestUserMessage:
            'I want to launch a casual clothing brand in Egypt focused on oversized T-shirts. Budget EGP 50,000. Need branding, product design, samples, and manufacturing.'
        },
        { environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' } }
      );

      const created = await createConversationalDiscoverySession(db, {
        userId: 'buyer-1',
        organizationId: 'org-buyer-1',
        locale: 'en',
        ideaText: 'Casual clothing brand in Egypt',
        initialBrief: turn.brief,
        initialMessages: [
          { role: 'user', content: 'Initial idea' },
          { role: 'assistant', content: turn.reply, adapter: turn.adapter, promptVersion: turn.promptVersion }
        ],
        adapter: turn.adapter,
        promptVersion: turn.promptVersion
      });

      // Cross-tenant / unauthorized user CANNOT read or edit another buyer's discovery session!
      const intruderRead = await getConversationalDiscoverySession(db, {
        sessionId: created.session.id,
        userId: 'intruder-2'
      });
      expect(intruderRead.status).toBe('not_found');

      const intruderEdit = await updateDiscoveryBriefField(db, {
        sessionId: created.session.id,
        userId: 'intruder-2',
        section: 'budgetAndResources',
        field: 'estimatedBudget',
        value: 'EGP 1',
        action: 'edit'
      });
      expect(intruderEdit.status).toBe('not_found');

      // Owner can edit inline and persist a new turn.
      const edited = await updateDiscoveryBriefField(db, {
        sessionId: created.session.id,
        userId: 'buyer-1',
        section: 'timeline',
        field: 'expectedLaunchDate',
        value: 'Within 3 months',
        action: 'edit'
      });
      expect(edited.status).toBe('ok');
      if (edited.status !== 'ok') return;
      expect(edited.brief.timeline.expectedLaunchDate.value).toBe('Within 3 months');
      expect(edited.brief.timeline.expectedLaunchDate.status).toBe('confirmed');

      const appended = await appendConversationalDiscoveryTurn(db, {
        sessionId: created.session.id,
        userId: 'buyer-1',
        userMessage: { content: 'Looks great, ready to proceed.' },
        assistantMessage: {
          content: 'Ready for blueprint confirmation.',
          adapter: 'deterministic_dev',
          promptVersion: 'business-discovery.chat.v2'
        },
        brief: edited.brief
      });
      expect(appended.status).toBe('ok');

      // Convert Live Brief -> Blueprint -> Approve -> Create Project with materialized requirements
      const blueprint = liveBriefToBusinessBlueprint(edited.brief);
      const confirmedBlueprint = {
        ...blueprint,
        operationalNeeds: blueprint.operationalNeeds.map((n) => ({ ...n, decision: 'accepted' as const }))
      };
      const storedBp = await generateAndStoreBlueprint(db, {
        sessionId: created.session.id,
        userId: 'buyer-1',
        generated: {
          adapter: 'deterministic_dev',
          promptVersion: 'business-discovery.chat.v2',
          blueprint: confirmedBlueprint
        }
      });
      expect(storedBp.status).toBe('ok');

      const approvedBp = await approveBuyerBlueprint(db, {
        sessionId: created.session.id,
        userId: 'buyer-1'
      });
      expect(approvedBp.status).toBe('ok');

      const projectResult = await createProjectFromBlueprintSession(db, {
        userId: 'buyer-1',
        organizationId: 'org-buyer-1',
        sessionId: created.session.id,
        name: 'Oversized T-Shirt Brand',
        objective: 'Launch a casual clothing brand in Egypt with branding, product design, sampling, and manufacturing.',
        budget: 'EGP 50,000',
        deadline: 'Within 3 months'
      });
      expect(projectResult.status).toBe('created');
      if (projectResult.status !== 'created') return;
      expect(projectResult.requirementCount).toBeGreaterThanOrEqual(4);

      // Submit for analysis, then attempt Submit to Ops WITHOUT paying Blinkera service fee -> MUST BE BLOCKED!
      await expect(
        submitProjectForAnalysis(db, {
          userId: 'buyer-1',
          organizationId: 'org-buyer-1',
          projectId: projectResult.project.id
        })
      ).resolves.toMatchObject({ status: 'analyzed' });

      const blockedSubmit = await approveProjectAnalysis(db, {
        userId: 'buyer-1',
        organizationId: 'org-buyer-1',
        projectId: projectResult.project.id
      });
      expect(blockedSubmit).toMatchObject({ status: 'payment_required' });
    } finally {
      await client.close();
    }
  });
});
