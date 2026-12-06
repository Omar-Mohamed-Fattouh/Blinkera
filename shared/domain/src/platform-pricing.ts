import {
  moneyToMinorUnits,
  minorUnitsToMoney,
  normalizeMoneyAmount
} from './commerce';
import type { PlatformPaymentPurpose } from './payments';

/**
 * Extract a decimal-safe major-unit amount from free-text project budget.
 * Fails closed when no unambiguous amount is present.
 */
export function parseProjectBudgetAmount(budgetText: string): string | { error: string } {
  const trimmed = budgetText.trim();
  if (!trimmed) {
    return { error: 'Project budget is required to calculate the Blinkera service fee.' };
  }
  const match = trimmed.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
  if (!match) {
    return { error: 'Could not parse a numeric budget from the project budget field.' };
  }
  const normalized = normalizeMoneyAmount(match[1]);
  if (!normalized) {
    return { error: 'Parsed budget amount is not decimal-safe.' };
  }
  if (moneyToMinorUnits(normalized) === null || moneyToMinorUnits(normalized)! <= 0) {
    return { error: 'Project budget must be greater than zero.' };
  }
  return normalized;
}

export const platformPricingMethods = [
  'FIXED_AMOUNT',
  'PERCENTAGE_OF_REFERENCE',
  'TIERED_PERCENTAGE',
  'SUBSCRIPTION',
  'PER_QUALIFIED_OPPORTUNITY',
  'PER_CONNECTION'
] as const;
export type PlatformPricingMethod = (typeof platformPricingMethods)[number];

export type PlatformPricingRuleInput = {
  purpose: PlatformPaymentPurpose;
  method: PlatformPricingMethod;
  currency: string;
  /** Fixed fee in major units, e.g. "49.00". */
  fixedAmount?: string | null;
  /** Percentage points, e.g. "2.50" for 2.5%. Never hardcoded into callers. */
  percentageRate?: string | null;
  minimumFee?: string | null;
  maximumFee?: string | null;
  /** Optional reference amount (e.g. approved project budget) — fee base only, never charged as total. */
  referenceAmount?: string | null;
};

export type PlatformPriceQuote = {
  purpose: PlatformPaymentPurpose;
  method: PlatformPricingMethod;
  currency: string;
  amount: string;
  amountMinor: number;
  referenceAmount: string | null;
  breakdown: {
    base: string;
    minimumApplied: boolean;
    maximumApplied: boolean;
    notes: string[];
  };
  /** Immutable snapshot for invoice/payment persistence. */
  snapshot: Record<string, unknown>;
};

function parsePercent(value: string | null | undefined): number | null {
  if (!value) {
    return null;
  }
  const normalized = normalizeMoneyAmount(value);
  if (!normalized) {
    return null;
  }
  return moneyToMinorUnits(normalized);
}

/**
 * Configurable platform fee engine.
 * Never charges the full project budget — only computes a platform service fee.
 */
export function quotePlatformPrice(input: PlatformPricingRuleInput): PlatformPriceQuote | { error: string } {
  const currency = input.currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    return { error: 'Currency must be a 3-letter ISO code.' };
  }

  const notes: string[] = [
    'This quote is a Blinkera platform service fee.',
    'It is not the Buyer↔Provider project payment.'
  ];

  let amountMinor = 0;
  let baseLabel = '0.00';

  if (input.method === 'FIXED_AMOUNT' || input.method === 'SUBSCRIPTION' || input.method === 'PER_QUALIFIED_OPPORTUNITY' || input.method === 'PER_CONNECTION') {
    const fixed = normalizeMoneyAmount(input.fixedAmount ?? '');
    if (!fixed) {
      return { error: 'fixedAmount is required for this pricing method.' };
    }
    const minor = moneyToMinorUnits(fixed);
    if (minor === null) {
      return { error: 'fixedAmount is invalid.' };
    }
    amountMinor = minor;
    baseLabel = fixed;
  } else if (input.method === 'PERCENTAGE_OF_REFERENCE' || input.method === 'TIERED_PERCENTAGE') {
    const reference = normalizeMoneyAmount(input.referenceAmount ?? '');
    if (!reference) {
      return { error: 'referenceAmount is required for percentage-based platform fees.' };
    }
    const ratePoints = parsePercent(input.percentageRate);
    if (ratePoints === null) {
      return { error: 'percentageRate is required for percentage-based platform fees.' };
    }
    const referenceMinor = moneyToMinorUnits(reference);
    if (referenceMinor === null) {
      return { error: 'referenceAmount is invalid.' };
    }
    // ratePoints is percent * 100 (e.g. 2.50 → 250). Fee = reference * rate / 10000.
    amountMinor = Math.floor((referenceMinor * ratePoints) / 10_000);
    baseLabel = minorUnitsToMoney(amountMinor);
    notes.push(`Calculated from reference ${reference} ${currency} at ${input.percentageRate}% — reference is not charged.`);
  } else {
    return { error: 'Unsupported pricing method.' };
  }

  let minimumApplied = false;
  let maximumApplied = false;
  const min = input.minimumFee ? moneyToMinorUnits(normalizeMoneyAmount(input.minimumFee) ?? '') : null;
  const max = input.maximumFee ? moneyToMinorUnits(normalizeMoneyAmount(input.maximumFee) ?? '') : null;
  if (min !== null && amountMinor < min) {
    amountMinor = min;
    minimumApplied = true;
    notes.push('Minimum platform fee applied.');
  }
  if (max !== null && amountMinor > max) {
    amountMinor = max;
    maximumApplied = true;
    notes.push('Maximum platform fee applied.');
  }

  if (amountMinor <= 0) {
    return { error: 'Quoted platform fee must be greater than zero.' };
  }

  const amount = minorUnitsToMoney(amountMinor);
  const snapshot = {
    purpose: input.purpose,
    method: input.method,
    currency,
    fixedAmount: input.fixedAmount ?? null,
    percentageRate: input.percentageRate ?? null,
    minimumFee: input.minimumFee ?? null,
    maximumFee: input.maximumFee ?? null,
    referenceAmount: input.referenceAmount ?? null,
    quotedAmount: amount,
    quotedAmountMinor: amountMinor,
    quotedAt: new Date().toISOString()
  };

  return {
    purpose: input.purpose,
    method: input.method,
    currency,
    amount,
    amountMinor,
    referenceAmount: input.referenceAmount ? normalizeMoneyAmount(input.referenceAmount) : null,
    breakdown: {
      base: baseLabel,
      minimumApplied,
      maximumApplied,
      notes
    },
    snapshot
  };
}
