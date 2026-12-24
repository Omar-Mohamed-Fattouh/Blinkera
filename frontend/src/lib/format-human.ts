/**
 * Human-readable formatting utilities for Blinkera executive UI.
 * Never display raw SCREAMING_SNAKE_CASE, snake_case enums, raw UUIDs,
 * or raw ISO-8601 timestamps directly to users.
 */

const EXACT_LABELS: Record<string, string> = {
  // Stripe / Billing readiness & modes
  LIVE_NOT_CONFIGURED: 'Test Mode Only',
  LIVE_READY: 'Live Ready',
  LIVE_DISABLED: 'Live Disabled',
  TEST_MODE: 'Test Mode',
  DISABLED: 'Disabled',
  disabled: 'Disabled',
  test: 'Test Mode',
  live: 'Live Mode',
  TEST: 'Test Mode',
  LIVE: 'Live Mode',

  // Pricing purposes & methods
  BUYER_SERVICE_FEE: 'Buyer Service Fee',
  PROVIDER_OPPORTUNITY_ACCESS: 'Provider Opportunity Access',
  PERCENTAGE_OF_REFERENCE: 'Percentage of Project Value',
  FIXED_AMOUNT: 'Fixed Fee',
  PROGRESSIVE_TIERS: 'Progressive Tiers',
  FLAT_PERCENTAGE: 'Flat Percentage',
  buyer_service_fee_default: 'Buyer Service Fee (Default)',
  provider_opportunity_access_default: 'Provider Access Fee (Default)',

  // Conversation / thread types
  PROJECT_BUYER_OPERATIONS: 'Buyer & Operations',
  PROJECT_PROVIDER_OPERATIONS: 'Provider & Operations',
  PROJECT_BUYER_PROVIDER: 'Buyer & Provider',
  INTERNAL_OPS: 'Internal Operations',
  SUPPORT_TICKET: 'Support Ticket',
  DISPUTE_THREAD: 'Dispute Resolution',
  DIRECT: 'Direct Message',

  // Payment / Payout / Reconciliation / Fee statuses
  SUCCEEDED: 'Paid',
  PENDING: 'Pending',
  PROCESSING: 'Processing',
  APPROVED: 'Approved',
  PAID: 'Paid',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
  REQUIRES_PAYMENT: 'Awaiting Payment',
  NOT_REQUIRED: 'Not Required',
  LEGACY_UNPAID: 'Legacy (Pre-Gate)',
  UNMATCHED: 'Unmatched',
  MATCHED: 'Matched',
  RESOLVED: 'Resolved',
  WRITTEN_OFF: 'Written Off',
  OPEN: 'Open',
  CLOSED: 'Closed',
  READ_ONLY: 'Read Only',
  ARCHIVED: 'Archived',

  // Project statuses
  awaiting_review: 'Awaiting Review',
  under_analysis: 'Under Analysis',
  needs_clarification: 'Needs Clarification',
  under_review: 'Under Review',
  in_progress: 'In Progress',

  // Organization & party roles
  provider: 'Provider',
  customer: 'Buyer',
  platform: 'Platform',
  owner: 'Owner',
  admin: 'Admin',
  finance: 'Finance',
  support: 'Support',
  member: 'Member',
  ceo: 'Executive',

  // Reconciliation sources
  manual: 'Manual Entry',
  bank_statement: 'Bank Statement',
  provider_report: 'Provider Report',
  other: 'Other'
};

export function humanizeCode(raw: string | null | undefined, fallback = '—'): string {
  if (!raw || !raw.trim()) return fallback;
  const trimmed = raw.trim();
  if (EXACT_LABELS[trimmed]) return EXACT_LABELS[trimmed];
  const upper = trimmed.toUpperCase();
  if (EXACT_LABELS[upper]) return EXACT_LABELS[upper];
  const lower = trimmed.toLowerCase();
  if (EXACT_LABELS[lower]) return EXACT_LABELS[lower];

  return trimmed
    .replace(/^group-/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((word) => (word.length <= 3 && word === word.toUpperCase() ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()))
    .join(' ');
}

export function formatHumanDateTime(
  value: Date | string | null | undefined,
  locale = 'en'
): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function formatMoneyBand(
  value: string | number | null | undefined,
  currency?: string
): string {
  if (value == null || value === '' || value === '∞') return '∞';
  const num = Number(value);
  if (Number.isNaN(num)) return String(value);
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  });
  return currency ? `${currency} ${formatted}` : formatted;
}

export function shortReference(id: string | null | undefined): string {
  if (!id) return '—';
  return `#${id.slice(0, 8).toUpperCase()}`;
}
