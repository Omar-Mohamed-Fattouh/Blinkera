import { z } from 'zod';

export const commissionPolicyKinds = ['percentage', 'fixed'] as const;
export type CommissionPolicyKind = (typeof commissionPolicyKinds)[number];

export const ledgerEntryKinds = [
  'project_value',
  'provider_commission',
  'customer_service_fee',
  'provider_net',
  'adjustment'
] as const;
export type LedgerEntryKind = (typeof ledgerEntryKinds)[number];

const moneyAmountSchema = z.string().regex(/^\d+(\.\d{1,2})?$/, 'Amount must be decimal-safe with up to 2 fraction digits.');

export function normalizeMoneyAmount(value: string): string | null {
  const trimmed = value.trim().replace(/,/g, '');
  if (!moneyAmountSchema.safeParse(trimmed).success) {
    return null;
  }
  const [whole, fraction = ''] = trimmed.split('.');
  return `${whole}.${fraction.padEnd(2, '0').slice(0, 2)}`;
}

/** Integer minor units (cents) to avoid floating-point money math. */
export function moneyToMinorUnits(amount: string): number | null {
  const normalized = normalizeMoneyAmount(amount);
  if (!normalized) {
    return null;
  }
  const [whole, fraction] = normalized.split('.');
  return Number(whole) * 100 + Number(fraction);
}

export function minorUnitsToMoney(minor: number): string {
  if (!Number.isInteger(minor) || minor < 0) {
    throw new Error('Minor units must be a non-negative integer.');
  }
  const whole = Math.floor(minor / 100);
  const fraction = String(minor % 100).padStart(2, '0');
  return `${whole}.${fraction}`;
}

export type CommissionPolicyInput = {
  kind: CommissionPolicyKind;
  /** Percentage points as decimal string, e.g. "10.00" for 10%. */
  percentageRate?: string;
  /** Fixed fee amount in the policy currency. */
  fixedAmount?: string;
  minimumFee?: string | null;
  maximumFee?: string | null;
  currency: string;
};

export type CommissionCalculation = {
  projectValue: string;
  currency: string;
  commissionAmount: string;
  providerNetAmount: string;
  policyKind: CommissionPolicyKind;
  appliedRateOrFixed: string;
  notes: string[];
};

function applyBounds(amountMinor: number, minimumFee?: string | null, maximumFee?: string | null): {
  amountMinor: number;
  notes: string[];
} {
  const notes: string[] = [];
  let result = amountMinor;
  if (minimumFee) {
    const min = moneyToMinorUnits(minimumFee);
    if (min !== null && result < min) {
      result = min;
      notes.push(`Commission raised to minimum fee ${minimumFee}.`);
    }
  }
  if (maximumFee) {
    const max = moneyToMinorUnits(maximumFee);
    if (max !== null && result > max) {
      result = max;
      notes.push(`Commission capped at maximum fee ${maximumFee}.`);
    }
  }
  return { amountMinor: result, notes };
}

/**
 * Deterministic commission calculation. Does not move money or claim payment success.
 */
export function calculateProviderCommission(
  projectValue: string,
  policy: CommissionPolicyInput
): CommissionCalculation | { status: 'invalid'; reason: string } {
  const valueMinor = moneyToMinorUnits(projectValue);
  if (valueMinor === null) {
    return { status: 'invalid', reason: 'Project value is not a decimal-safe amount.' };
  }
  if (!/^[A-Z]{3}$/.test(policy.currency)) {
    return { status: 'invalid', reason: 'Currency must be a 3-letter ISO code.' };
  }

  let commissionMinor = 0;
  let applied = '';
  const notes: string[] = [];

  if (policy.kind === 'percentage') {
    const rate = policy.percentageRate ? normalizeMoneyAmount(policy.percentageRate) : null;
    if (!rate) {
      return { status: 'invalid', reason: 'Percentage rate must be decimal-safe.' };
    }
    const rateMinor = moneyToMinorUnits(rate);
    if (rateMinor === null || rateMinor > 10000) {
      return { status: 'invalid', reason: 'Percentage rate must be between 0 and 100.00.' };
    }
    // value * rate / 100, in minor units: (valueMinor * rateMinor) / 10000
    commissionMinor = Math.floor((valueMinor * rateMinor) / 10000);
    applied = `${rate}%`;
  } else {
    const fixed = policy.fixedAmount ? normalizeMoneyAmount(policy.fixedAmount) : null;
    if (!fixed) {
      return { status: 'invalid', reason: 'Fixed fee must be decimal-safe.' };
    }
    const fixedMinor = moneyToMinorUnits(fixed);
    if (fixedMinor === null) {
      return { status: 'invalid', reason: 'Fixed fee must be decimal-safe.' };
    }
    commissionMinor = fixedMinor;
    applied = fixed;
  }

  const bounded = applyBounds(commissionMinor, policy.minimumFee, policy.maximumFee);
  commissionMinor = bounded.amountMinor;
  notes.push(...bounded.notes);

  if (commissionMinor > valueMinor) {
    return { status: 'invalid', reason: 'Commission cannot exceed project value.' };
  }

  return {
    projectValue: normalizeMoneyAmount(projectValue)!,
    currency: policy.currency,
    commissionAmount: minorUnitsToMoney(commissionMinor),
    providerNetAmount: minorUnitsToMoney(valueMinor - commissionMinor),
    policyKind: policy.kind,
    appliedRateOrFixed: applied,
    notes
  };
}
