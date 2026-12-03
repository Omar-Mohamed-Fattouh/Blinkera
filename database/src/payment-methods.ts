import { and, desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { authorizeOrganizationAction } from './access';
import { paymentMethods } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function listPaymentMethodsForOrganization<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'finance:self:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select()
    .from(paymentMethods)
    .where(
      and(
        eq(paymentMethods.organizationId, input.organizationId),
        eq(paymentMethods.active, true)
      )
    )
    .orderBy(desc(paymentMethods.createdAt));

  return { status: 'ok' as const, rows };
}

export async function createPaymentMethodForOrganization<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    label: string;
    methodType: string;
    detailsMasked?: string;
    isDefault?: boolean;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'finance:self:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const label = input.label.trim().slice(0, 120);
  const methodType = input.methodType.trim().slice(0, 40);
  if (!label || !methodType) {
    return { status: 'invalid' as const };
  }

  if (input.isDefault) {
    await db
      .update(paymentMethods)
      .set({ isDefault: false })
      .where(eq(paymentMethods.organizationId, input.organizationId));
  }

  const [row] = await db
    .insert(paymentMethods)
    .values({
      organizationId: input.organizationId,
      label,
      methodType,
      detailsMasked: (input.detailsMasked ?? '').trim().slice(0, 200),
      isDefault: Boolean(input.isDefault),
      createdByUserId: input.userId
    })
    .returning();

  return { status: 'ok' as const, method: row };
}
