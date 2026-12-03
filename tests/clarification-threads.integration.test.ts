import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { syncCategoryCatalog, syncProviderTypeCatalog } from '../database/src/catalog';
import { createProject } from '../database/src/projects';
import {
  answerRequirementClarificationForCustomer,
  createRequirementForOps,
  listClarificationMessagesForRequirement,
  listOpenClarificationsForCustomer,
  requestRequirementClarificationForOps
} from '../database/src/requirements';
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

describe('requirement clarification threads (MDB-010)', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    await applyMigrations(client);
    db = drizzle(client, { schema });
    await syncCategoryCatalog(db);
    await syncProviderTypeCatalog(db);
    await db.insert(schema.user).values([
      { id: 'user-customer', name: 'Buyer', email: 'buyer@example.test', emailVerified: true },
      { id: 'user-staff', name: 'Ops', email: 'ops@example.test', emailVerified: true }
    ]);
    await db.insert(schema.organization).values([
      { id: 'org-customer', name: 'Buyer Co', slug: 'buyer-co', kind: 'customer', createdAt: new Date() },
      { id: 'org-platform', name: 'Blinkera Platform', slug: 'blinkera-platform', kind: 'platform', createdAt: new Date() }
    ]);
    await db.insert(schema.member).values([
      { id: 'm-customer', organizationId: 'org-customer', userId: 'user-customer', role: 'owner' },
      { id: 'm-staff', organizationId: 'org-platform', userId: 'user-staff', role: 'admin' }
    ]);
  });

  afterEach(async () => {
    await client.close();
  });

  it('keeps a multi-message ask → answer → follow-up thread', async () => {
    const created = await createProject(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      name: 'Boutique hotel',
      objective: 'Launch a boutique hotel needing fit-out and software.',
      budget: 'EGP 2M',
      deadline: 'Q3'
    });
    expect(created.status).toBe('created');
    if (created.status !== 'created') {
      return;
    }

    await db.update(schema.projects)
      .set({ status: 'approved' })
      .where(eq(schema.projects.id, created.project.id));

    const requirement = await createRequirementForOps(db, {
      userId: 'user-staff',
      projectId: created.project.id,
      title: 'Property management software',
      description: 'Cloud PMS with channel manager.',
      categorySlug: 'software-development',
      priority: 'high',
      reason: 'Core digital need for hotel operations'
    });
    expect(requirement.status).toBe('created');
    if (requirement.status !== 'created') {
      return;
    }

    const firstAsk = await requestRequirementClarificationForOps(db, {
      userId: 'user-staff',
      requirementId: requirement.requirementId,
      question: 'How many rooms will the property have at launch?'
    });
    expect(firstAsk.status).toBe('requested');

    const openAfterAsk = await listOpenClarificationsForCustomer(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      limit: 20
    });
    expect(openAfterAsk.status).toBe('ok');
    if (openAfterAsk.status !== 'ok') {
      return;
    }
    expect(openAfterAsk.rows).toHaveLength(1);
    expect(openAfterAsk.rows[0]?.messages).toHaveLength(1);
    expect(openAfterAsk.rows[0]?.messages[0]?.authorKind).toBe('ops');

    const answer = await answerRequirementClarificationForCustomer(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      requirementId: requirement.requirementId,
      answer: 'Forty rooms in phase one, expandable to sixty.'
    });
    expect(answer.status).toBe('answered');

    const followUp = await requestRequirementClarificationForOps(db, {
      userId: 'user-staff',
      requirementId: requirement.requirementId,
      question: 'Do you need Arabic and English guest-facing UI on day one?'
    });
    expect(followUp.status).toBe('requested');

    const messages = await listClarificationMessagesForRequirement(db, {
      requirementId: requirement.requirementId
    });
    expect(messages).toHaveLength(3);
    expect(messages.map((row) => row.authorKind)).toEqual(['ops', 'customer', 'ops']);
    expect(messages[2]?.body).toContain('Arabic and English');

    const openAfterFollowUp = await listOpenClarificationsForCustomer(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      limit: 20
    });
    expect(openAfterFollowUp.status).toBe('ok');
    if (openAfterFollowUp.status !== 'ok') {
      return;
    }
    expect(openAfterFollowUp.rows[0]?.messages).toHaveLength(3);
  });
});
