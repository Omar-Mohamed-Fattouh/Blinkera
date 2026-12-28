import { z } from 'zod';

/** Legacy kinds `percentage`/`fixed` retained for existing rows; prefer explicit method names for new policies. */
export const commissionPolicyKinds = [
  'percentage',
  'fixed',
  'FLAT_PERCENTAGE',
  'PROGRESSIVE_TIERS',
  'FIXED_FEE',
  'HYBRID',
  'NEGOTIATED_RATE'
] as const;
export type CommissionPolicyKind = (typeof commissionPolicyKinds)[number];

/** Who the fee is charged against when an agreement is recorded. */
export const commissionPolicyParties = ['provider', 'customer'] as const;
export type CommissionPolicyParty = (typeof commissionPolicyParties)[number];

export const ledgerEntryKinds = [
  'project_value',
  'provider_commission',
  'customer_service_fee',
  'provider_net',
  'adjustment',
  'payment_receipt',
  'payment_processing_fee',
  'refund',
  'payout',
  'tax',
  'reversal'
] as const;
export type LedgerEntryKind = (typeof ledgerEntryKinds)[number];

/** Progressive tier: upperBound in major currency units (null = open-ended). Rate as percentage points string. */
export type CommissionTier = {
  upToAmount: string | null;
  ratePercent: string;
};

export type CommissionTierBreakdownLine = {
  tierIndex: number;
  bandFrom: string;
  bandTo: string | null;
  amountInTier: string;
  ratePercent: string;
  commission: string;
};

const moneyAmountSchema = z.string().regex(/^\d+(\.\d{1,2})?$/, 'Amount must be decimal-safe with up to 2 fraction digits.');

/** Maximum supported amount: 999,999,999,999.99. Applies to budgets as well as platform fees. */
export const MAX_MONEY_MINOR_UNITS = 99_999_999_999_999;

function toMinorBigInt(whole: string, fraction: string): bigint {
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

export function normalizeMoneyAmount(value: string): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim().replace(/,/g, '');
  if (!moneyAmountSchema.safeParse(trimmed).success) {
    return null;
  }
  const [whole = '0', fraction = ''] = trimmed.split('.');
  const minor = toMinorBigInt(whole, fraction);
  if (minor > BigInt(MAX_MONEY_MINOR_UNITS) || minor > BigInt(Number.MAX_SAFE_INTEGER)) {
    return null;
  }
  return `${whole}.${fraction.padEnd(2, '0').slice(0, 2)}`;
}

/** Integer minor units (cents) to avoid floating-point money math. */
export function moneyToMinorUnits(amount: string): number | null {
  const normalized = normalizeMoneyAmount(amount);
  if (!normalized) {
    return null;
  }
  const [whole = '0', fraction = '0'] = normalized.split('.');
  const minor = Number(toMinorBigInt(whole, fraction));
  return Number.isSafeInteger(minor) && minor <= MAX_MONEY_MINOR_UNITS ? minor : null;
}

export function minorUnitsToMoney(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0 || minor > MAX_MONEY_MINOR_UNITS) {
    throw new Error('Minor units must be a non-negative safe integer within the supported money limit.');
  }
  const value = BigInt(minor);
  const whole = value / 100n;
  const fraction = String(value % 100n).padStart(2, '0');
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
  /** Required for PROGRESSIVE_TIERS — ordered ascending by upToAmount (null last). */
  tiers?: CommissionTier[];
};

export type CommissionCalculation = {
  projectValue: string;
  currency: string;
  commissionAmount: string;
  providerNetAmount: string;
  policyKind: CommissionPolicyKind;
  appliedRateOrFixed: string;
  notes: string[];
  tierBreakdown?: CommissionTierBreakdownLine[];
};

/** Experimental demo progressive tiers (EGP). Not legal terms — configurable. */
export const DEMO_PROGRESSIVE_EGP_TIERS: CommissionTier[] = [
  { upToAmount: '10000.00', ratePercent: '8.00' },
  { upToAmount: '50000.00', ratePercent: '6.00' },
  { upToAmount: '250000.00', ratePercent: '4.00' },
  { upToAmount: '1000000.00', ratePercent: '2.50' },
  { upToAmount: '5000000.00', ratePercent: '1.50' },
  { upToAmount: null, ratePercent: '0.75' }
];

/**
 * Parse progressive tiers from JSON or line-based form input.
 * Accepted JSON: [{ "upToAmount": "10000.00", "ratePercent": "8.00" }, ...]
 * Accepted lines: `10000.00|8.00` per line; use `*|rate` or `inf|rate` for open-ended.
 */
export function parseCommissionTiersInput(raw: string):
  | { status: 'ok'; tiers: CommissionTier[] }
  | { status: 'invalid'; reason: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { status: 'invalid', reason: 'Tier schedule is required.' };
  }

  let candidates: unknown[] = [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!Array.isArray(parsed)) {
        return { status: 'invalid', reason: 'Tier JSON must be an array.' };
      }
      candidates = parsed;
    } catch {
      return { status: 'invalid', reason: 'Tier JSON is not valid.' };
    }
  } else {
    candidates = trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [upToRaw, rateRaw] = line.split('|').map((part) => part.trim());
        return {
          upToAmount: !upToRaw || upToRaw === '*' || upToRaw.toLowerCase() === 'inf' ? null : upToRaw,
          ratePercent: rateRaw
        };
      });
  }

  const tiers: CommissionTier[] = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const row = candidates[i];
    if (!row || typeof row !== 'object') {
      return { status: 'invalid', reason: `Tier ${i + 1} is not an object.` };
    }
    const record = row as { upToAmount?: unknown; ratePercent?: unknown };
    const ratePercent =
      typeof record.ratePercent === 'string' || typeof record.ratePercent === 'number'
        ? normalizeMoneyAmount(String(record.ratePercent))
        : null;
    if (!ratePercent) {
      return { status: 'invalid', reason: `Tier ${i + 1} ratePercent is invalid.` };
    }
    let upToAmount: string | null = null;
    if (record.upToAmount !== null && record.upToAmount !== undefined && record.upToAmount !== '') {
      const normalized = normalizeMoneyAmount(String(record.upToAmount));
      if (!normalized) {
        return { status: 'invalid', reason: `Tier ${i + 1} upToAmount is invalid.` };
      }
      upToAmount = normalized;
    }
    tiers.push({ upToAmount, ratePercent });
  }

  const validated = validateProgressiveTierSchedule(tiers);
  if (validated.status === 'invalid') {
    return validated;
  }
  return { status: 'ok', tiers };
}

export function validateProgressiveTierSchedule(
  tiers: CommissionTier[]
): { status: 'ok' } | { status: 'invalid'; reason: string } {
  const probe = calculateProgressiveCommission('1.00', tiers, 'EGP');
  if ('status' in probe) {
    return probe;
  }
  return { status: 'ok' };
}

/**
 * Marginal progressive commission (not whole-transaction cliff).
 * Tiers must be sorted ascending by upToAmount with at most one open-ended tier at the end.
 */
export function calculateProgressiveCommission(
  projectValue: string,
  tiers: CommissionTier[],
  currency: string
): CommissionCalculation | { status: 'invalid'; reason: string } {
  const valueMinor = moneyToMinorUnits(projectValue);
  if (valueMinor === null) {
    return { status: 'invalid', reason: 'Project value is not a decimal-safe amount.' };
  }
  if (!/^[A-Z]{3}$/.test(currency)) {
    return { status: 'invalid', reason: 'Currency must be a 3-letter ISO code.' };
  }
  if (!tiers.length) {
    return { status: 'invalid', reason: 'Progressive policy requires at least one tier.' };
  }

  let previousCapCheck = 0;
  for (let i = 0; i < tiers.length; i += 1) {
    const tier = tiers[i]!;
    if (tier.upToAmount === null) {
      if (i !== tiers.length - 1) {
        return { status: 'invalid', reason: 'Only the final progressive tier may be open-ended.' };
      }
      continue;
    }
    const capMinor = moneyToMinorUnits(tier.upToAmount);
    if (capMinor === null) {
      return { status: 'invalid', reason: `Tier ${i + 1} upper bound is invalid.` };
    }
    if (capMinor <= previousCapCheck) {
      return { status: 'invalid', reason: 'Tiers must be strictly ascending by upToAmount.' };
    }
    previousCapCheck = capMinor;
  }

  let remaining = valueMinor;
  let previousCap = 0;
  let commissionMinor = 0;
  const breakdown: CommissionTierBreakdownLine[] = [];
  const notes: string[] = [
    'Progressive marginal calculation. Experimental business assumption — not a legal fee schedule.'
  ];

  for (let i = 0; i < tiers.length; i += 1) {
    if (remaining <= 0) {
      break;
    }
    const tier = tiers[i]!;
    const rate = normalizeMoneyAmount(tier.ratePercent);
    if (!rate) {
      return { status: 'invalid', reason: `Tier ${i + 1} rate is invalid.` };
    }
    const rateMinor = moneyToMinorUnits(rate);
    if (rateMinor === null || rateMinor > 10000) {
      return { status: 'invalid', reason: `Tier ${i + 1} rate must be between 0 and 100.00.` };
    }

    let capMinor: number | null = null;
    if (tier.upToAmount !== null) {
      capMinor = moneyToMinorUnits(tier.upToAmount);
      if (capMinor === null) {
        return { status: 'invalid', reason: `Tier ${i + 1} upper bound is invalid.` };
      }
    }

    const bandWidth = capMinor === null ? remaining : Math.max(0, capMinor - previousCap);
    const amountInTier = Math.min(remaining, bandWidth);
    const tierCommission = Math.floor((amountInTier * rateMinor) / 10000);
    commissionMinor += tierCommission;
    breakdown.push({
      tierIndex: i,
      bandFrom: minorUnitsToMoney(previousCap),
      bandTo: capMinor === null ? null : minorUnitsToMoney(capMinor),
      amountInTier: minorUnitsToMoney(amountInTier),
      ratePercent: rate,
      commission: minorUnitsToMoney(tierCommission)
    });
    remaining -= amountInTier;
    if (capMinor !== null) {
      previousCap = capMinor;
    }
  }

  if (remaining > 0) {
    return { status: 'invalid', reason: 'Tiers do not cover the full transaction value.' };
  }

  if (commissionMinor > valueMinor) {
    return { status: 'invalid', reason: 'Commission cannot exceed project value.' };
  }

  return {
    projectValue: normalizeMoneyAmount(projectValue)!,
    currency,
    commissionAmount: minorUnitsToMoney(commissionMinor),
    providerNetAmount: minorUnitsToMoney(valueMinor - commissionMinor),
    policyKind: 'PROGRESSIVE_TIERS',
    appliedRateOrFixed: 'progressive',
    notes,
    tierBreakdown: breakdown
  };
}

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

  if (policy.kind === 'PROGRESSIVE_TIERS') {
    if (!policy.tiers?.length) {
      return { status: 'invalid', reason: 'Progressive policy requires tiers.' };
    }
    const progressive = calculateProgressiveCommission(projectValue, policy.tiers, policy.currency);
    if ('status' in progressive) {
      return progressive;
    }
    const bounded = applyBounds(
      moneyToMinorUnits(progressive.commissionAmount) ?? 0,
      policy.minimumFee,
      policy.maximumFee
    );
    const commissionMinor = bounded.amountMinor;
    return {
      ...progressive,
      commissionAmount: minorUnitsToMoney(commissionMinor),
      providerNetAmount: minorUnitsToMoney(valueMinor - commissionMinor),
      notes: [...progressive.notes, ...bounded.notes]
    };
  }

  let commissionMinor = 0;
  let applied = '';
  const notes: string[] = [];
  const flatKinds = new Set<CommissionPolicyKind>(['percentage', 'FLAT_PERCENTAGE', 'NEGOTIATED_RATE', 'HYBRID']);
  const fixedKinds = new Set<CommissionPolicyKind>(['fixed', 'FIXED_FEE']);

  if (flatKinds.has(policy.kind)) {
    const rate = policy.percentageRate ? normalizeMoneyAmount(policy.percentageRate) : null;
    if (!rate) {
      return { status: 'invalid', reason: 'Percentage rate must be decimal-safe.' };
    }
    const rateMinor = moneyToMinorUnits(rate);
    if (rateMinor === null || rateMinor > 10000) {
      return { status: 'invalid', reason: 'Percentage rate must be between 0 and 100.00.' };
    }
    commissionMinor = Math.floor((valueMinor * rateMinor) / 10000);
    applied = `${rate}%`;
    if (policy.kind === 'HYBRID' && policy.fixedAmount) {
      const fixed = normalizeMoneyAmount(policy.fixedAmount);
      const fixedMinor = fixed ? moneyToMinorUnits(fixed) : null;
      if (fixedMinor === null) {
        return { status: 'invalid', reason: 'Hybrid fixed component must be decimal-safe.' };
      }
      commissionMinor += fixedMinor;
      applied = `${rate}% + ${fixed}`;
    }
  } else if (fixedKinds.has(policy.kind)) {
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
  } else {
    return { status: 'invalid', reason: `Unsupported commission kind: ${policy.kind}` };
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

export type CustomerServiceFeeCalculation = {
  projectValue: string;
  currency: string;
  feeAmount: string;
  policyKind: CommissionPolicyKind;
  appliedRateOrFixed: string;
  notes: string[];
};

/**
 * Optional buyer managed-service / success fee.
 * Additive platform revenue — does not reduce provider net.
 * Does not move money or claim payment success.
 */
export function calculateCustomerServiceFee(
  projectValue: string,
  policy: CommissionPolicyInput
): CustomerServiceFeeCalculation | { status: 'invalid'; reason: string } {
  const valueMinor = moneyToMinorUnits(projectValue);
  if (valueMinor === null) {
    return { status: 'invalid', reason: 'Project value is not a decimal-safe amount.' };
  }
  if (!/^[A-Z]{3}$/.test(policy.currency)) {
    return { status: 'invalid', reason: 'Currency must be a 3-letter ISO code.' };
  }

  let feeMinor = 0;
  let applied = '';
  const notes: string[] = [
    'Customer service fee is additive platform revenue (buyer side). Not a payment capture.'
  ];

  if (policy.kind === 'percentage' || policy.kind === 'FLAT_PERCENTAGE' || policy.kind === 'NEGOTIATED_RATE') {
    const rate = policy.percentageRate ? normalizeMoneyAmount(policy.percentageRate) : null;
    if (!rate) {
      return { status: 'invalid', reason: 'Percentage rate must be decimal-safe.' };
    }
    const rateMinor = moneyToMinorUnits(rate);
    if (rateMinor === null || rateMinor > 10000) {
      return { status: 'invalid', reason: 'Percentage rate must be between 0 and 100.00.' };
    }
    feeMinor = Math.floor((valueMinor * rateMinor) / 10000);
    applied = `${rate}%`;
  } else if (policy.kind === 'fixed' || policy.kind === 'FIXED_FEE') {
    const fixed = policy.fixedAmount ? normalizeMoneyAmount(policy.fixedAmount) : null;
    if (!fixed) {
      return { status: 'invalid', reason: 'Fixed fee must be decimal-safe.' };
    }
    const fixedMinor = moneyToMinorUnits(fixed);
    if (fixedMinor === null) {
      return { status: 'invalid', reason: 'Fixed fee must be decimal-safe.' };
    }
    feeMinor = fixedMinor;
    applied = fixed;
  } else {
    return { status: 'invalid', reason: `Customer fee does not support kind ${policy.kind}.` };
  }

  const bounded = applyBounds(feeMinor, policy.minimumFee, policy.maximumFee);
  feeMinor = bounded.amountMinor;
  notes.push(...bounded.notes);

  return {
    projectValue: normalizeMoneyAmount(projectValue)!,
    currency: policy.currency,
    feeAmount: minorUnitsToMoney(feeMinor),
    policyKind: policy.kind,
    appliedRateOrFixed: applied,
    notes
  };
}

/** Combined preview for ops/buyer honesty panels. */
export function previewPlatformTake({
  projectValue,
  providerPolicy,
  customerPolicy
}: {
  projectValue: string;
  providerPolicy: CommissionPolicyInput | null;
  customerPolicy: CommissionPolicyInput | null;
}): {
  status: 'ok' | 'invalid';
  providerCommission: string | null;
  providerNet: string | null;
  customerFee: string | null;
  platformTotal: string | null;
  currency: string | null;
  notes: string[];
  reason?: string;
} {
  const notes: string[] = [];
  let providerCommissionMinor = 0;
  let providerNetMinor: number | null = null;
  let customerFeeMinor = 0;
  let currency: string | null = null;

  if (providerPolicy) {
    const provider = calculateProviderCommission(projectValue, providerPolicy);
    if ('status' in provider) {
      return {
        status: 'invalid',
        providerCommission: null,
        providerNet: null,
        customerFee: null,
        platformTotal: null,
        currency: null,
        notes,
        reason: provider.reason
      };
    }
    providerCommissionMinor = moneyToMinorUnits(provider.commissionAmount) ?? 0;
    providerNetMinor = moneyToMinorUnits(provider.providerNetAmount);
    currency = provider.currency;
    notes.push(...provider.notes);
  }

  if (customerPolicy) {
    const customer = calculateCustomerServiceFee(projectValue, customerPolicy);
    if ('status' in customer) {
      return {
        status: 'invalid',
        providerCommission: null,
        providerNet: null,
        customerFee: null,
        platformTotal: null,
        currency: null,
        notes,
        reason: customer.reason
      };
    }
    customerFeeMinor = moneyToMinorUnits(customer.feeAmount) ?? 0;
    currency = currency ?? customer.currency;
    notes.push(...customer.notes);
  }

  if (!currency) {
    return {
      status: 'invalid',
      providerCommission: null,
      providerNet: null,
      customerFee: null,
      platformTotal: null,
      currency: null,
      notes,
      reason: 'At least one fee policy is required for a preview.'
    };
  }

  return {
    status: 'ok',
    providerCommission: providerPolicy ? minorUnitsToMoney(providerCommissionMinor) : null,
    providerNet: providerNetMinor === null ? null : minorUnitsToMoney(providerNetMinor),
    customerFee: customerPolicy ? minorUnitsToMoney(customerFeeMinor) : null,
    platformTotal: minorUnitsToMoney(providerCommissionMinor + customerFeeMinor),
    currency,
    notes
  };
}
