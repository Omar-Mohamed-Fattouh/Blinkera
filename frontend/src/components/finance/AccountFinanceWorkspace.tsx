'use client';

import { useMemo, useState } from 'react';
import {
  ArrowTopRightOnSquareIcon,
  BanknotesIcon,
  BuildingLibraryIcon,
  CheckBadgeIcon,
  ClockIcon,
  CreditCardIcon,
  DocumentTextIcon,
  LifebuoyIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  ShieldCheckIcon,
  SparklesIcon,
  XMarkIcon
} from '@heroicons/react/24/outline';
import { Link } from '@/i18n/navigation';

export type FinanceTransactionItem = {
  id: string;
  status: string;
  agreedAmount: string;
  currency: string;
  createdAt: string;
};

export type FinanceInvoiceItem = {
  id: string;
  invoiceNumber: string;
  purpose: string;
  status: string;
  totalAmount: string;
  currency: string;
  issuedAt: string;
  paidAt: string | null;
};

export type FinancePaymentItem = {
  id: string;
  status: string;
  amount: string;
  currency: string;
  provider: string;
  createdAt: string;
};

export type FinanceMethodItem = {
  id: string;
  label: string;
  methodType: string;
  detailsMasked: string | null;
  isDefault: boolean;
  createdAt: string;
};

export type FinancePayoutItem = {
  id: string;
  grossAmount: string;
  commissionAmount: string;
  netAmount: string;
  currency: string;
  status: string;
  createdAt: string;
};

type TabKey = 'transactions' | 'invoices' | 'methods' | 'payouts';

function humanizeStatus(raw: string): string {
  return raw
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function statusPillClasses(raw: string): string {
  const s = raw.toUpperCase();
  if (
    s.includes('PAID') ||
    s.includes('COMPLET') ||
    s.includes('SETTLED') ||
    s.includes('SUCCEEDED') ||
    s === 'ACTIVE'
  ) {
    return 'bg-emerald-50 text-emerald-800 border-emerald-200/80';
  }
  if (s.includes('PENDING') || s.includes('ISSUED') || s.includes('DRAFT') || s.includes('INITIATED')) {
    return 'bg-amber-50 text-amber-800 border-amber-200/80';
  }
  if (s.includes('FAIL') || s.includes('CANCEL') || s.includes('DISPUT') || s.includes('VOID')) {
    return 'bg-rose-50 text-rose-700 border-rose-200/80';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200/80';
}

function sumByCurrency(items: Array<{ amount: string; currency: string }>): string {
  if (items.length === 0) return '0.00';
  const totals = new Map<string, number>();
  for (const item of items) {
    const val = Number.parseFloat(item.amount);
    if (!Number.isFinite(val)) continue;
    const cur = (item.currency || 'EGP').toUpperCase();
    totals.set(cur, (totals.get(cur) ?? 0) + val);
  }
  if (totals.size === 0) return '0.00';
  return Array.from(totals.entries())
    .map(([cur, total]) =>
      `${cur} ${total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    )
    .join(' · ');
}

function formatMoney(amount: string, currency: string): string {
  const val = Number.parseFloat(amount);
  const formatted = Number.isFinite(val)
    ? val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : amount;
  return `${(currency || 'EGP').toUpperCase()} ${formatted}`;
}

function formatDate(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

function methodTypeLabel(raw: string, isAr: boolean): string {
  const lower = raw.toLowerCase();
  if (lower.includes('bank') || lower.includes('wire') || lower.includes('iban')) {
    return isAr ? 'تحويل بنكي' : 'Bank Transfer';
  }
  if (lower.includes('card')) {
    return isAr ? 'بطاقة بنكية' : 'Corporate Card';
  }
  if (lower.includes('wallet') || lower.includes('instapay')) {
    return isAr ? 'محفظة / إنستاباي' : 'Wallet / InstaPay';
  }
  return humanizeStatus(raw);
}

export function AccountFinanceWorkspace({
  locale,
  hasOrg,
  organizationName,
  organizationKind,
  honestyNote,
  transactions,
  invoices,
  payments,
  methods,
  payouts,
  payoutsForbidden,
  createPaymentMethodAction
}: {
  locale: string;
  hasOrg: boolean;
  organizationName: string;
  organizationKind: string;
  honestyNote: string;
  transactions: FinanceTransactionItem[];
  invoices: FinanceInvoiceItem[];
  payments: FinancePaymentItem[];
  methods: FinanceMethodItem[];
  payouts: FinancePayoutItem[];
  payoutsForbidden: boolean;
  createPaymentMethodAction: (formData: FormData) => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const [activeTab, setActiveTab] = useState<TabKey>('transactions');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed' | 'pending'>('all');
  const [showAddMethod, setShowAddMethod] = useState(false);

  const totalDealVolume = useMemo(
    () =>
      sumByCurrency(
        transactions.map((tx) => ({ amount: tx.agreedAmount, currency: tx.currency }))
      ),
    [transactions]
  );

  const paidInvoices = useMemo(
    () => invoices.filter((inv) => inv.status.toUpperCase() === 'PAID'),
    [invoices]
  );

  const pendingInvoices = useMemo(
    () => invoices.filter((inv) => inv.status.toUpperCase() !== 'PAID' && inv.status.toUpperCase() !== 'VOID'),
    [invoices]
  );

  const totalFeesPaid = useMemo(
    () =>
      sumByCurrency(
        paidInvoices.map((inv) => ({ amount: inv.totalAmount, currency: inv.currency }))
      ),
    [paidInvoices]
  );

  const totalPayoutNet = useMemo(
    () =>
      sumByCurrency(
        payouts.map((p) => ({ amount: p.netAmount, currency: p.currency }))
      ),
    [payouts]
  );

  const defaultMethod = useMemo(
    () => methods.find((m) => m.isDefault) ?? methods[0] ?? null,
    [methods]
  );

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      const s = tx.status.toUpperCase();
      if (statusFilter === 'completed' && !s.includes('COMPLET') && !s.includes('SETTLED')) {
        return false;
      }
      if (statusFilter === 'pending' && !s.includes('PENDING') && !s.includes('DRAFT') && !s.includes('INITIATED')) {
        return false;
      }
      if (statusFilter === 'active' && (s.includes('COMPLET') || s.includes('CANCEL'))) {
        return false;
      }
      if (!q) return true;
      return (
        tx.id.toLowerCase().includes(q) ||
        tx.status.toLowerCase().includes(q) ||
        tx.agreedAmount.toLowerCase().includes(q) ||
        tx.currency.toLowerCase().includes(q)
      );
    });
  }, [transactions, search, statusFilter]);

  const tabs: Array<{ key: TabKey; label: string; count: number }> = [
    {
      key: 'transactions',
      label: isAr ? 'المعاملات التجارية' : 'Transactions',
      count: transactions.length
    },
    {
      key: 'invoices',
      label: isAr ? 'الفواتير والمدفوعات' : 'Invoices & Payments',
      count: invoices.length + payments.length
    },
    {
      key: 'methods',
      label: isAr ? 'وسائل الدفع' : 'Payment Methods',
      count: methods.length
    },
    {
      key: 'payouts',
      label: isAr ? 'التحويلات المستحقة' : 'Payouts',
      count: payouts.length
    }
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* ─── EXECUTIVE HERO BANNER + 4 REAL KPI CARDS ─────────────────────── */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a1c] via-[#153c28] to-[#1d5036] p-5 sm:p-7 text-white shadow-lg">
        {/* Subtle decorative emerald glow */}
        <div
          aria-hidden
          className="pointer-events-none absolute -end-20 -top-20 h-64 w-64 rounded-full bg-emerald-400/15 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -start-16 -bottom-24 h-56 w-56 rounded-full bg-emerald-300/10 blur-3xl"
        />

        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-emerald-100 backdrop-blur-sm border border-white/10">
              <SparklesIcon className="h-3.5 w-3.5 text-emerald-300" />
              <span>
                {hasOrg
                  ? organizationName
                  : isAr
                    ? 'حساب شخصي — لم يتم ربط شركة بعد'
                    : 'Personal Account · No Company Linked Yet'}
              </span>
            </div>
            <h2 className="m-0 text-xl sm:text-2xl font-bold tracking-tight text-white">
              {isAr ? 'المركز المالي الخاص بك' : 'Executive Financial Overview'}
            </h2>
            <p className="m-0 max-w-2xl text-xs sm:text-[13.5px] text-emerald-100/80 leading-relaxed">
              {isAr
                ? 'تابع معاملاتك التجارية، فواتير رسوم المنصة، وسائل الدفع المسجّلة، والتحويلات المالية في مكان واحد.'
                : 'Track your commercial deal transactions, Blinkera platform fee invoices, saved payment methods, and payouts in one place.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/billing"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#143a27] no-underline shadow-sm hover:bg-emerald-50 transition"
            >
              <DocumentTextIcon className="h-4 w-4" />
              <span>{isAr ? 'الفوترة وقواعد الرسوم' : 'Billing & Fee Rules'}</span>
            </Link>
            <Link
              href="/support/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/15 px-3.5 py-2 text-xs font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              <LifebuoyIcon className="h-4 w-4" />
              <span>{isAr ? 'دعم مالي' : 'Finance Support'}</span>
            </Link>
            {!hasOrg ? (
              <Link
                href="/projects/new"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400/20 border border-emerald-300/40 px-3.5 py-2 text-xs font-semibold text-emerald-100 no-underline hover:bg-emerald-400/30 transition"
              >
                <PlusIcon className="h-4 w-4" />
                <span>{isAr ? 'أنشئ أول مشروع' : 'Start First Project'}</span>
              </Link>
            ) : null}
          </div>
        </div>

        {/* 4 Real KPI Cards */}
        <div className="relative z-10 mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl bg-white/[0.08] border border-white/12 p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between text-[11.5px] font-medium text-emerald-100/80">
              <span>{isAr ? 'إجمالي حجم المعاملات' : 'Commercial Deal Volume'}</span>
              <BanknotesIcon className="h-4 w-4 text-emerald-300" />
            </div>
            <div className="mt-2 text-lg sm:text-xl font-bold tracking-tight text-white truncate">
              {totalDealVolume}
            </div>
            <div className="mt-1 text-[11px] text-emerald-200/75">
              {isAr
                ? `${transactions.length} معاملة مسجّلة`
                : `${transactions.length} recorded ${transactions.length === 1 ? 'transaction' : 'transactions'}`}
            </div>
          </div>

          <div className="rounded-2xl bg-white/[0.08] border border-white/12 p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between text-[11.5px] font-medium text-emerald-100/80">
              <span>{isAr ? 'رسوم المنصة المدفوعة' : 'Platform Fees Paid'}</span>
              <CheckBadgeIcon className="h-4 w-4 text-emerald-300" />
            </div>
            <div className="mt-2 text-lg sm:text-xl font-bold tracking-tight text-white truncate">
              {totalFeesPaid}
            </div>
            <div className="mt-1 text-[11px] text-emerald-200/75">
              {isAr
                ? `${paidInvoices.length} فاتورة مدفوعة · ${pendingInvoices.length} قيد الانتظار`
                : `${paidInvoices.length} paid · ${pendingInvoices.length} open`}
            </div>
          </div>

          <div className="rounded-2xl bg-white/[0.08] border border-white/12 p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between text-[11.5px] font-medium text-emerald-100/80">
              <span>{isAr ? 'وسائل الدفع المحفوظة' : 'Saved Payment Methods'}</span>
              <CreditCardIcon className="h-4 w-4 text-emerald-300" />
            </div>
            <div className="mt-2 text-lg sm:text-xl font-bold tracking-tight text-white">
              {methods.length}
            </div>
            <div className="mt-1 text-[11px] text-emerald-200/75 truncate">
              {defaultMethod
                ? `${isAr ? 'الافتراضي:' : 'Default:'} ${defaultMethod.label}`
                : isAr
                  ? 'لم يتم إضافة وسيلة دفع بعد'
                  : 'No saved methods yet'}
            </div>
          </div>

          <div className="rounded-2xl bg-white/[0.08] border border-white/12 p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between text-[11.5px] font-medium text-emerald-100/80">
              <span>
                {organizationKind === 'provider'
                  ? isAr ? 'صافي التحويلات المستحقة' : 'Net Provider Payouts'
                  : isAr ? 'الفواتير المفتوحة' : 'Open Fee Invoices'}
              </span>
              <ClockIcon className="h-4 w-4 text-emerald-300" />
            </div>
            <div className="mt-2 text-lg sm:text-xl font-bold tracking-tight text-white truncate">
              {organizationKind === 'provider'
                ? totalPayoutNet
                : pendingInvoices.length === 0
                  ? isAr ? 'لا توجد مستحقات' : 'All Clear'
                  : sumByCurrency(
                      pendingInvoices.map((inv) => ({
                        amount: inv.totalAmount,
                        currency: inv.currency
                      }))
                    )}
            </div>
            <div className="mt-1 text-[11px] text-emerald-200/75">
              {organizationKind === 'provider'
                ? isAr
                  ? `${payouts.length} دفعة تحويل`
                  : `${payouts.length} payout records`
                : isAr
                  ? `${pendingInvoices.length} فاتورة غير مدفوعة`
                  : `${pendingInvoices.length} pending ${pendingInvoices.length === 1 ? 'invoice' : 'invoices'}`}
            </div>
          </div>
        </div>
      </section>

      {/* ─── TRANSPARENCY & CUSTODY BANNER ────────────────────────────────── */}
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-900/12 bg-[#f5faf7] px-4 py-3.5 text-xs sm:text-[13px] text-slate-700">
        <ShieldCheckIcon className="h-5 w-5 shrink-0 text-[#18442e] mt-0.5" />
        <div className="space-y-0.5">
          <div className="font-bold text-[#143a27]">
            {isAr ? 'شفافية المدفوعات والسجلات المالية' : 'Payment Transparency & Recordkeeping'}
          </div>
          <p className="m-0 leading-relaxed text-slate-600">{honestyNote}</p>
        </div>
      </div>

      {/* ─── INTERACTIVE TAB BAR ──────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/80 pb-3">
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-[13px] font-semibold transition ${
                  active
                    ? 'bg-[#18442e] text-white shadow-xs'
                    : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <Link
          href="/account/preferences"
          className="text-xs font-semibold text-slate-500 hover:text-[#18442e] no-underline self-start sm:self-auto"
        >
          {isAr ? 'تفضيلات الحساب ←' : 'Account preferences →'}
        </Link>
      </div>

      {/* ─── TAB 1: COMMERCIAL TRANSACTIONS ───────────────────────────────── */}
      {activeTab === 'transactions' ? (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-sm">
              <MagnifyingGlassIcon className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isAr ? 'ابحث برقم المعاملة أو الحالة أو المبلغ...' : 'Search transaction ID, status, or amount...'}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 ps-9 pe-3 text-xs sm:text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-[#18442e] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'all', label: isAr ? 'الكل' : 'All' },
                  { key: 'active', label: isAr ? 'نشطة' : 'Active' },
                  { key: 'pending', label: isAr ? 'قيد الانتظار' : 'Pending' },
                  { key: 'completed', label: isAr ? 'مكتملة' : 'Completed' }
                ] as const
              ).map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setStatusFilter(chip.key)}
                  className={`rounded-full px-3 py-1 text-[11.5px] font-semibold border transition ${
                    statusFilter === chip.key
                      ? 'border-[#18442e] bg-[#e8f5ee] text-[#18442e]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white border border-slate-200/80 text-[#18442e] shadow-2xs">
                <BanknotesIcon className="h-6 w-6" />
              </div>
              <h3 className="mt-3 mb-1 text-sm font-bold text-slate-900">
                {transactions.length === 0
                  ? isAr ? 'لا توجد معاملات تجارية حتى الآن' : 'No commercial transactions yet'
                  : isAr ? 'لا توجد نتائج مطابقة للبحث' : 'No matching transactions'}
              </h3>
              <p className="mx-auto max-w-md text-xs text-slate-500 m-0">
                {transactions.length === 0
                  ? isAr
                    ? 'بمجرد تسجيل اتفاقية مشروعك مع مزود الخدمة، ستظهر تفاصيل المعاملة والمراحل المالية هنا تلقائياً.'
                    : 'Once a project agreement is recorded with a vetted provider, your deal transaction and payment milestones will appear here automatically.'
                  : isAr
                    ? 'جرّب تغيير كلمات البحث أو فلتر الحالة.'
                    : 'Try clearing your search query or switching the status filter.'}
              </p>
              {transactions.length === 0 ? (
                <div className="mt-4 flex justify-center gap-2">
                  <Link
                    href="/projects/new"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#18442e] px-4 py-2 text-xs font-semibold text-white no-underline hover:bg-[#123523] transition"
                  >
                    <PlusIcon className="h-4 w-4" />
                    <span>{isAr ? 'ابدأ مشروع جديد' : 'Create a project'}</span>
                  </Link>
                  <Link
                    href="/billing"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 transition"
                  >
                    <span>{isAr ? 'عرض رسوم المنصة' : 'View fee rules'}</span>
                  </Link>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-start text-xs sm:text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-3 text-start">{isAr ? 'مرجع المعاملة' : 'Transaction Ref'}</th>
                      <th className="px-4 py-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                      <th className="px-4 py-3 text-start">{isAr ? 'القيمة المتفق عليها' : 'Agreed Amount'}</th>
                      <th className="px-4 py-3 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                      <th className="px-4 py-3 text-end">{isAr ? 'التفاصيل' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-700">
                          #{tx.id.slice(0, 8).toUpperCase()}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusPillClasses(tx.status)}`}
                          >
                            {humanizeStatus(tx.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-bold text-slate-900">
                          {formatMoney(tx.agreedAmount, tx.currency)}
                        </td>
                        <td className="px-4 py-3.5 text-slate-500">
                          {formatDate(tx.createdAt, locale)}
                        </td>
                        <td className="px-4 py-3.5 text-end">
                          <Link
                            href={`/transactions/${tx.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-[#18442e] no-underline hover:bg-[#f2f8f4] transition"
                          >
                            <span>{isAr ? 'عرض' : 'Inspect'}</span>
                            <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="divide-y divide-slate-100 md:hidden">
                {filteredTransactions.map((tx) => (
                  <div key={tx.id} className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-700">
                        #{tx.id.slice(0, 8).toUpperCase()}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusPillClasses(tx.status)}`}
                      >
                        {humanizeStatus(tx.status)}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-base font-bold text-slate-900">
                        {formatMoney(tx.agreedAmount, tx.currency)}
                      </span>
                      <span className="text-[11.5px] text-slate-500">
                        {formatDate(tx.createdAt, locale)}
                      </span>
                    </div>
                    <Link
                      href={`/transactions/${tx.id}`}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-[#18442e] no-underline hover:bg-slate-50"
                    >
                      <span>{isAr ? 'عرض تفاصيل المعاملة' : 'Inspect transaction'}</span>
                      <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* ─── TAB 2: PLATFORM INVOICES & RECORDED PAYMENTS ─────────────────── */}
      {activeTab === 'invoices' ? (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Invoices Panel */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="m-0 text-sm font-bold text-slate-900">
                  {isAr ? 'فواتير رسوم بلينكرا' : 'Blinkera Platform Invoices'}
                </h3>
                <p className="m-0 text-xs text-slate-500 mt-0.5">
                  {isAr ? 'سجل فواتير رسوم الخدمة وفتح الفرص' : 'Service fee and opportunity access invoices'}
                </p>
              </div>
              <Link
                href="/billing"
                className="text-xs font-semibold text-[#18442e] no-underline hover:underline"
              >
                {isAr ? 'إدارة الفوترة' : 'Open Billing'}
              </Link>
            </div>

            {invoices.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-xs text-slate-500">
                {isAr ? 'لا توجد فواتير منصة حتى الآن.' : 'No platform invoices issued yet.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-3.5 hover:bg-slate-50/70 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-800">
                          {inv.invoiceNumber}
                        </span>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${statusPillClasses(inv.status)}`}
                        >
                          {humanizeStatus(inv.status)}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500 truncate">
                        {humanizeStatus(inv.purpose)} · {formatDate(inv.issuedAt, locale)}
                      </div>
                    </div>
                    <div className="text-end shrink-0">
                      <div className="text-sm font-bold text-slate-900">
                        {formatMoney(inv.totalAmount, inv.currency)}
                      </div>
                      {inv.paidAt ? (
                        <div className="text-[10.5px] text-emerald-700">
                          {isAr ? 'مدفوعة' : 'Paid'} {formatDate(inv.paidAt, locale)}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recorded Payments Panel */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs space-y-4">
            <div>
              <h3 className="m-0 text-sm font-bold text-slate-900">
                {isAr ? 'المدفوعات المسجّلة' : 'Recorded Payments'}
              </h3>
              <p className="m-0 text-xs text-slate-500 mt-0.5">
                {isAr ? 'المدفوعات المؤكدة عبر Stripe أو السجلات المعتمدة' : 'Confirmed Stripe and verified platform payment events'}
              </p>
            </div>

            {payments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-xs text-slate-500">
                {isAr ? 'لا توجد مدفوعات مسجّلة حتى الآن.' : 'No recorded payments yet.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {payments.map((pay) => (
                  <div
                    key={pay.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-3.5 hover:bg-slate-50/70 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800">
                          {humanizeStatus(pay.provider)}
                        </span>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${statusPillClasses(pay.status)}`}
                        >
                          {humanizeStatus(pay.status)}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {formatDate(pay.createdAt, locale)}
                      </div>
                    </div>
                    <div className="text-sm font-bold text-slate-900 shrink-0">
                      {formatMoney(pay.amount, pay.currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* ─── TAB 3: PAYMENT METHODS WALLET + ADD FORM ─────────────────────── */}
      {activeTab === 'methods' ? (
        <section className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="m-0 text-sm font-bold text-slate-900">
                {isAr ? 'محفظة وسائل الدفع المحفوظة' : 'Saved Payment Methods'}
              </h3>
              <p className="m-0 text-xs text-slate-500 mt-0.5">
                {isAr
                  ? 'بيانات مرجعية محفوظة لحساب شركتك (مقنّعة للخصوصية).'
                  : 'Masked billing and settlement references saved on your company profile.'}
              </p>
            </div>
            <button
              type="button"
              disabled={!hasOrg}
              onClick={() => setShowAddMethod((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition self-start sm:self-auto ${
                hasOrg
                  ? 'bg-[#18442e] text-white hover:bg-[#123523]'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              {showAddMethod ? <XMarkIcon className="h-4 w-4" /> : <PlusIcon className="h-4 w-4" />}
              <span>
                {showAddMethod
                  ? isAr ? 'إغلاق النموذج' : 'Close form'
                  : isAr ? 'إضافة وسيلة دفع' : 'Add payment method'}
              </span>
            </button>
          </div>

          {!hasOrg ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3.5 text-xs text-amber-900">
              {isAr
                ? 'لإضافة وسيلة دفع لشركتك، أنشئ مشروعك الأول أو أكمل ملف الشركة أولاً.'
                : 'To save a company payment method, create your first project or complete your company profile first.'}
            </div>
          ) : null}

          {showAddMethod && hasOrg ? (
            <form
              action={createPaymentMethodAction}
              className="rounded-2xl border border-emerald-900/15 bg-[#f8fbf9] p-5 shadow-xs space-y-4"
            >
              <div className="text-sm font-bold text-[#143a27]">
                {isAr ? 'تسجيل وسيلة دفع جديدة' : 'Save a New Payment Method'}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label htmlFor="label" className="block text-xs font-semibold text-slate-700">
                    {isAr ? 'اسم الوسيلة' : 'Method Label'}
                  </label>
                  <input
                    id="label"
                    name="label"
                    required
                    placeholder={isAr ? 'مثال: الحساب البنكي الرئيسي' : 'e.g. Primary Corporate Bank'}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-[13px] text-slate-800 focus:border-[#18442e] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="methodType" className="block text-xs font-semibold text-slate-700">
                    {isAr ? 'النوع' : 'Method Type'}
                  </label>
                  <select
                    id="methodType"
                    name="methodType"
                    defaultValue="bank_transfer"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-[13px] text-slate-800 focus:border-[#18442e] focus:outline-none"
                  >
                    <option value="bank_transfer">{isAr ? 'تحويل بنكي (IBAN)' : 'Bank Transfer (IBAN)'}</option>
                    <option value="corporate_card">{isAr ? 'بطاقة شركات' : 'Corporate Card'}</option>
                    <option value="instapay_wallet">{isAr ? 'إنستاباي / محفظة' : 'InstaPay / Wallet'}</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="detailsMasked" className="block text-xs font-semibold text-slate-700">
                    {isAr ? 'آخر 4 أرقام أو مرجع مقنّع' : 'Masked Reference'}
                  </label>
                  <input
                    id="detailsMasked"
                    name="detailsMasked"
                    placeholder="•••• 4242"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-[13px] text-slate-800 focus:border-[#18442e] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    name="isDefault"
                    value="1"
                    defaultChecked
                    className="h-4 w-4 rounded border-slate-300 text-[#18442e]"
                  />
                  <span>{isAr ? 'تعيين كوسيلة الدفع الافتراضية' : 'Set as default payment method'}</span>
                </label>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#18442e] px-5 py-2 text-xs font-semibold text-white hover:bg-[#123523] transition"
                >
                  <CheckBadgeIcon className="h-4 w-4" />
                  <span>{isAr ? 'حفظ وسيلة الدفع' : 'Save payment method'}</span>
                </button>
              </div>
            </form>
          ) : null}

          {methods.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white border border-slate-200/80 text-[#18442e] shadow-2xs">
                <CreditCardIcon className="h-6 w-6" />
              </div>
              <h4 className="mt-3 mb-1 text-sm font-bold text-slate-900">
                {isAr ? 'لا توجد وسائل دفع محفوظة' : 'No saved payment methods'}
              </h4>
              <p className="m-0 text-xs text-slate-500">
                {isAr
                  ? 'أضف حسابك البنكي أو بطاقة شركتك لتسهيل المراجع المالية.'
                  : 'Add a bank transfer reference or corporate card for streamlined recordkeeping.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {methods.map((method) => {
                const isBank = method.methodType.toLowerCase().includes('bank');
                return (
                  <div
                    key={method.id}
                    className={`relative rounded-2xl border p-4 transition ${
                      method.isDefault
                        ? 'border-[#18442e]/35 bg-gradient-to-br from-[#f4faf6] to-white shadow-xs'
                        : 'border-slate-200/80 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#18442e]/10 text-[#18442e]">
                        {isBank ? (
                          <BuildingLibraryIcon className="h-5 w-5" />
                        ) : (
                          <CreditCardIcon className="h-5 w-5" />
                        )}
                      </div>
                      {method.isDefault ? (
                        <span className="rounded-full bg-[#18442e] px-2.5 py-0.5 text-[10.5px] font-bold text-white">
                          {isAr ? 'الافتراضية' : 'Default'}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-3 font-bold text-sm text-slate-900 truncate">
                      {method.label}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {methodTypeLabel(method.methodType, isAr)}
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11.5px]">
                      <span className="font-mono font-semibold text-slate-700">
                        {method.detailsMasked || '••••'}
                      </span>
                      <span className="text-slate-400">
                        {formatDate(method.createdAt, locale)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* ─── TAB 4: PROVIDER PAYOUTS ──────────────────────────────────────── */}
      {activeTab === 'payouts' ? (
        <section className="space-y-4">
          {payoutsForbidden ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <BuildingLibraryIcon className="h-6 w-6" />
              </div>
              <h4 className="mt-3 mb-1 text-sm font-bold text-slate-900">
                {isAr ? 'التحويلات مخصصة لحسابات مزودي الخدمة' : 'Payouts are for Provider Organizations'}
              </h4>
              <p className="mx-auto max-w-md m-0 text-xs text-slate-500">
                {isAr
                  ? 'حسابك الحالي مسجّل كمشتري. يمكنك متابعة مدفوعاتك وفواتيرك من تبويب المعاملات والفواتير.'
                  : 'Your current workspace is a buyer account. Track your commercial deals and fee invoices under Transactions and Invoices & Payments.'}
              </p>
            </div>
          ) : payouts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white border border-slate-200/80 text-[#18442e]">
                <BanknotesIcon className="h-6 w-6" />
              </div>
              <h4 className="mt-3 mb-1 text-sm font-bold text-slate-900">
                {isAr ? 'لا توجد تحويلات مستحقة بعد' : 'No payouts recorded yet'}
              </h4>
              <p className="m-0 text-xs text-slate-500">
                {isAr
                  ? 'ستظهر هنا تفاصيل المبلغ الإجمالي وعمولة المنصة وصافي التحويل لكل مشروع مكتمل.'
                  : 'Gross amount, platform commission, and net payout breakdowns will appear here once settlements are scheduled.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {payouts.map((payout) => (
                <div
                  key={payout.id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-600">
                      #{payout.id.slice(0, 8).toUpperCase()}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusPillClasses(payout.status)}`}
                    >
                      {humanizeStatus(payout.status)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                    <div>
                      <div className="text-[10.5px] text-slate-500">{isAr ? 'الإجمالي' : 'Gross'}</div>
                      <div className="mt-0.5 text-xs font-bold text-slate-800">
                        {formatMoney(payout.grossAmount, payout.currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-slate-500">{isAr ? 'العمولة' : 'Commission'}</div>
                      <div className="mt-0.5 text-xs font-bold text-amber-700">
                        {formatMoney(payout.commissionAmount, payout.currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-slate-500">{isAr ? 'الصافي' : 'Net Payout'}</div>
                      <div className="mt-0.5 text-xs font-bold text-[#18442e]">
                        {formatMoney(payout.netAmount, payout.currency)}
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 text-end">
                    {formatDate(payout.createdAt, locale)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
