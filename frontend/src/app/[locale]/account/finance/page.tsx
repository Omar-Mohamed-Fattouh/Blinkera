import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listCommerceTransactionsForOrganization } from '@blinkera/database/commerce-transactions';
import { listPaymentMethodsForOrganization } from '@blinkera/database/payment-methods';
import { listPayoutsForProvider } from '@blinkera/database/payouts';
import {
  listPlatformInvoicesForOrganization,
  listPlatformPaymentsForOrganization
} from '@blinkera/database/platform-billing';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { AccountFinanceWorkspace } from '@/components/finance/AccountFinanceWorkspace';
import { createPaymentMethodAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';

export default async function AccountFinancePage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated');
  }
  const active = await readActiveOrganization();
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/account');
    throw new Error('No identity');
  }
  if (identity.organizationKind === 'platform') {
    await redirectLocalized('/finance');
    throw new Error('Platform staff use /finance.');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const hasOrg = active.status === 'ready';

  const [transactions, payouts, methods, invoices, payments] = hasOrg
    ? await Promise.all([
        listCommerceTransactionsForOrganization(db, {
          userId: access.userId,
          organizationId: active.organizationId
        }),
        listPayoutsForProvider(db, {
          userId: access.userId,
          organizationId: active.organizationId
        }),
        listPaymentMethodsForOrganization(db, {
          userId: access.userId,
          organizationId: active.organizationId
        }),
        listPlatformInvoicesForOrganization(db, {
          userId: access.userId,
          organizationId: active.organizationId
        }),
        listPlatformPaymentsForOrganization(db, {
          userId: access.userId,
          organizationId: active.organizationId
        })
      ])
    : [
        { status: 'ok' as const, rows: [] },
        { status: 'ok' as const, rows: [] },
        { status: 'ok' as const, rows: [] },
        { status: 'ok' as const, rows: [] },
        { status: 'ok' as const, rows: [] }
      ];

  const txItems =
    transactions.status === 'ok'
      ? transactions.rows.map((tx) => ({
          id: tx.id,
          status: tx.status,
          agreedAmount: tx.agreedAmount,
          currency: tx.currency,
          createdAt: tx.createdAt.toISOString()
        }))
      : [];

  const invoiceItems =
    invoices.status === 'ok'
      ? invoices.rows.map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          purpose: inv.purpose,
          status: inv.status,
          totalAmount: inv.total,
          currency: inv.currency,
          issuedAt: (inv.issuedAt ?? inv.createdAt).toISOString(),
          paidAt: inv.paidAt ? inv.paidAt.toISOString() : null
        }))
      : [];

  const paymentItems =
    payments.status === 'ok'
      ? payments.rows.map((pay) => ({
          id: pay.id,
          status: pay.status,
          amount: pay.amount,
          currency: pay.currency,
          provider: pay.publicReference ?? pay.providerId ?? 'Stripe',
          createdAt: pay.createdAt.toISOString()
        }))
      : [];

  const methodItems =
    methods.status === 'ok'
      ? methods.rows.map((m) => ({
          id: m.id,
          label: m.label,
          methodType: m.methodType,
          detailsMasked: m.detailsMasked,
          isDefault: m.isDefault,
          createdAt: m.createdAt.toISOString()
        }))
      : [];

  const payoutItems =
    payouts.status === 'ok'
      ? payouts.rows.map((p) => ({
          id: p.id,
          grossAmount: p.grossAmount,
          commissionAmount: p.commissionAmount,
          netAmount: p.netAmount,
          currency: p.currency,
          status: p.status,
          createdAt: p.createdAt.toISOString()
        }))
      : [];

  return (
    <DashboardShell
      area="hub"
      title={t('accountFinanceTitle')}
      lede={t('accountFinanceLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <AccountFinanceWorkspace
        locale={locale}
        hasOrg={hasOrg}
        organizationName={identity.organizationName ?? ''}
        organizationKind={identity.organizationKind ?? 'buyer'}
        honestyNote={t('honestyPayments')}
        transactions={txItems}
        invoices={invoiceItems}
        payments={paymentItems}
        methods={methodItems}
        payouts={payoutItems}
        payoutsForbidden={payouts.status === 'forbidden'}
        createPaymentMethodAction={createPaymentMethodAction}
      />
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/account/finance');
