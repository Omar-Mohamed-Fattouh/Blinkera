import { eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { user, userProfiles } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

function clip(value: string | undefined | null, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

export async function getUserProfileBundle<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string }
) {
  const [account] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      image: user.image
    })
    .from(user)
    .where(eq(user.id, input.userId))
    .limit(1);

  if (!account) {
    return { status: 'not_found' as const };
  }

  const [profile] = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, input.userId))
    .limit(1);

  return {
    status: 'ok' as const,
    account,
    profile: profile ?? null
  };
}

export async function upsertUserProfile<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    name: string;
    phone?: string;
    phoneSecondary?: string;
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    region?: string;
    postalCode?: string;
    country?: string;
    jobTitle?: string;
    bio?: string;
    image?: string | null;
    avatarStorageKey?: string | null;
  }
) {
  const name = clip(input.name, 120);
  if (name.length < 2) {
    return { status: 'invalid' as const, reason: 'name_too_short' as const };
  }

  const [existingUser] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, input.userId))
    .limit(1);
  if (!existingUser) {
    return { status: 'not_found' as const };
  }

  const userPatch: { name: string; image?: string | null; updatedAt: Date } = {
    name,
    updatedAt: new Date()
  };
  if (input.image !== undefined) {
    userPatch.image = input.image;
  }

  await db.update(user).set(userPatch).where(eq(user.id, input.userId));

  const profileValues = {
    phone: clip(input.phone, 40),
    phoneSecondary: clip(input.phoneSecondary, 40),
    addressLine1: clip(input.addressLine1, 200),
    addressLine2: clip(input.addressLine2, 200),
    city: clip(input.city, 120),
    region: clip(input.region, 120),
    postalCode: clip(input.postalCode, 32),
    country: clip(input.country, 120),
    jobTitle: clip(input.jobTitle, 160),
    bio: clip(input.bio, 2000),
    updatedAt: new Date()
  };

  const [existingProfile] = await db
    .select({ userId: userProfiles.userId })
    .from(userProfiles)
    .where(eq(userProfiles.userId, input.userId))
    .limit(1);

  if (existingProfile) {
    const patch: typeof profileValues & { avatarStorageKey?: string | null } = { ...profileValues };
    if (input.avatarStorageKey !== undefined) {
      patch.avatarStorageKey = input.avatarStorageKey;
    }
    const [updated] = await db
      .update(userProfiles)
      .set(patch)
      .where(eq(userProfiles.userId, input.userId))
      .returning();
    return { status: 'ok' as const, profile: updated };
  }

  const [created] = await db
    .insert(userProfiles)
    .values({
      userId: input.userId,
      ...profileValues,
      avatarStorageKey: input.avatarStorageKey ?? null
    })
    .returning();

  return { status: 'ok' as const, profile: created };
}

export async function getUserAvatarStorageKey<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string }
) {
  const [row] = await db
    .select({
      avatarStorageKey: userProfiles.avatarStorageKey,
      image: user.image
    })
    .from(user)
    .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
    .where(eq(user.id, input.userId))
    .limit(1);

  if (!row) {
    return { status: 'not_found' as const };
  }

  return {
    status: 'ok' as const,
    avatarStorageKey: row.avatarStorageKey ?? null,
    image: row.image ?? null
  };
}
