import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  listOrganizationMembers,
  removeOrganizationMember,
  transferOrganizationOwnership
} from '../database/src/membership';
import { updatePlatformMemberRole } from '../database/src/platform-admin';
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

describe('organization membership lifecycle (MDB-025)', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    await applyMigrations(client);
    db = drizzle(client, { schema });
    await db.insert(schema.user).values([
      { id: 'user-owner', name: 'Owner', email: 'owner@example.test', emailVerified: true },
      { id: 'user-admin', name: 'Admin', email: 'admin@example.test', emailVerified: true },
      { id: 'user-member', name: 'Member', email: 'member@example.test', emailVerified: true }
    ]);
    await db.insert(schema.organization).values([
      { id: 'org-a', name: 'Buyer Co', slug: 'buyer-co', kind: 'customer', createdAt: new Date() }
    ]);
    await db.insert(schema.member).values([
      { id: 'm-owner', organizationId: 'org-a', userId: 'user-owner', role: 'owner' },
      { id: 'm-admin', organizationId: 'org-a', userId: 'user-admin', role: 'admin' },
      { id: 'm-member', organizationId: 'org-a', userId: 'user-member', role: 'member' }
    ]);
  });

  afterEach(async () => {
    await client.close();
  });

  it('lists members and refuses removing the sole owner', async () => {
    const listed = await listOrganizationMembers(db, {
      userId: 'user-owner',
      organizationId: 'org-a'
    });
    expect(listed.status).toBe('ok');
    expect(listed.ownerCount).toBe(1);
    expect(listed.members).toHaveLength(3);

    await expect(removeOrganizationMember(db, {
      userId: 'user-owner',
      organizationId: 'org-a',
      memberId: 'm-owner'
    })).resolves.toMatchObject({ status: 'last_owner' });
  });

  it('transfers ownership then allows removing the former owner', async () => {
    await expect(transferOrganizationOwnership(db, {
      userId: 'user-owner',
      organizationId: 'org-a',
      targetMemberId: 'm-member',
      demoteActorToAdmin: true
    })).resolves.toMatchObject({ status: 'transferred', newOwnerUserId: 'user-member' });

    const [former] = await db.select().from(schema.member).where(eq(schema.member.id, 'm-owner'));
    const [next] = await db.select().from(schema.member).where(eq(schema.member.id, 'm-member'));
    expect(former?.role).toBe('admin');
    expect(next?.role).toBe('owner');

    await expect(removeOrganizationMember(db, {
      userId: 'user-member',
      organizationId: 'org-a',
      memberId: 'm-owner'
    })).resolves.toMatchObject({ status: 'removed' });
  });

  it('blocks admins from removing owners', async () => {
    await expect(removeOrganizationMember(db, {
      userId: 'user-admin',
      organizationId: 'org-a',
      memberId: 'm-owner'
    })).resolves.toMatchObject({ status: 'cannot_remove_owner' });
  });
});

describe('platform staff role updates (MDB-020)', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    await applyMigrations(client);
    db = drizzle(client, { schema });
    await db.insert(schema.user).values([
      { id: 'user-owner', name: 'Owner', email: 'owner@example.test', emailVerified: true },
      { id: 'user-ceo', name: 'CEO', email: 'ceo@example.test', emailVerified: true }
    ]);
    await db.insert(schema.organization).values([
      { id: 'org-platform', name: 'Blinkera', slug: 'blinkera', kind: 'platform', createdAt: new Date() }
    ]);
    await db.insert(schema.member).values([
      { id: 'm-owner', organizationId: 'org-platform', userId: 'user-owner', role: 'owner' },
      { id: 'm-ceo', organizationId: 'org-platform', userId: 'user-ceo', role: 'member' }
    ]);
  });

  afterEach(async () => {
    await client.close();
  });

  it('lets platform owner promote a CEO seat to finance and refuses demoting the last owner', async () => {
    await expect(updatePlatformMemberRole(db, {
      userId: 'user-owner',
      memberId: 'm-ceo',
      nextRole: 'finance'
    })).resolves.toMatchObject({ status: 'updated', nextRole: 'finance' });

    await expect(updatePlatformMemberRole(db, {
      userId: 'user-owner',
      memberId: 'm-owner',
      nextRole: 'admin'
    })).resolves.toMatchObject({ status: 'last_owner' });
  });
});
