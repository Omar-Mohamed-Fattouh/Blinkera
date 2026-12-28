import {
  MAX_MONEY_MINOR_UNITS,
  moneyToMinorUnits,
  minorUnitsToMoney,
  normalizeMoneyAmount
} from './commerce';
import type { PlatformPaymentPurpose } from './payments';

function normalizeBudgetText(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069\u064b-\u0652\u0640]/g, '')
    .replace(/٬/g, ',')
    .replace(/٫/g, '.')
    .replace(/[أإآ]/g, 'ا')
    .trim();
}

const currencyPatterns: ReadonlyArray<readonly [string, RegExp]> = [
  ['GBP', /جنيه(?:ات)?\s*(?:ا|إ)?سترليني|جنيه\s*استرليني|استرليني|سترليني|£|\bGBP\b|\bpounds?\s+sterling\b/i],
  ['EGP', /\bEGP\b|\bL\.?E\.?(?![a-z])|ج\s*\.\s*م|جنيه|جنيهات|جنية|جنيها|egyptian\s+pounds?/i],
  ['USD', /\bUSD\b|\bUS\s*\$|\$|\bdollars?\b|دولار|دولارات/i],
  ['EUR', /\bEUR\b|€|\beuros?\b|يورو/i],
  ['SAR', /\bSAR\b|ريال\s*سعودي|ريالات\s*سعودية|saudi\s+riyals?/i],
  ['AED', /\bAED\b|درهم\s*(?:ا|إ)?ماراتي|\bدرهم\b|\bdirhams?\b/i],
  ['QAR', /\bQAR\b|ريال\s*قطري/i],
  ['CAD', /\bCAD\b/],
  ['AUD', /\bAUD\b/],
  ['CHF', /\bCHF\b/],
  ['CNY', /\bCNY\b|يوان/i],
  ['TRY', /\bTRY\b|ليرة\s*تركية/],
  ['KWD', /\bKWD\b|دينار\s*كويتي/i],
  ['BHD', /\bBHD\b/],
  ['OMR', /\bOMR\b/],
  ['JOD', /\bJOD\b|دينار\s*اردني/i],
  ['JPY', /\bJPY\b/]
];

const unsupportedPrecisionCurrencies = new Set(['KWD', 'BHD', 'OMR', 'JOD', 'JPY']);

export function parseProjectBudgetCurrency(budgetText: string): { currency: string | null } | { error: string } {
  let text = normalizeBudgetText(budgetText);
  const found = new Set<string>();
  for (const [currency, pattern] of currencyPatterns) {
    const global = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
    if (global.test(text)) {
      found.add(currency);
      text = text.replace(global, ' ');
    }
  }
  if (/ريال/.test(text)) found.add('SAR');
  if (found.size > 1) {
    return { error: 'The project budget mentions more than one currency. Enter the total budget in a single currency.' };
  }
  const currency = [...found][0] ?? null;
  if (currency && unsupportedPrecisionCurrencies.has(currency)) {
    return { error: 'This currency is not supported for the Blinkera service fee. Enter the budget in EGP, USD, or EUR.' };
  }
  return { currency };
}

const multiplierPattern = /^\s*(الف|الاف|الفا|thousand|k|مليون|ملايين|ملايين|million|مليونين)(?![\p{L}\p{N}])/iu;

function multiplierFor(word: string): bigint {
  return /^(مليون|ملايين|million|مليونين)$/i.test(word) ? 1_000_000n : 1_000n;
}

/**
 * Extract a decimal-safe major-unit amount from free-text project budget.
 * Fails closed when no unambiguous amount is present.
 */
export function parseProjectBudgetAmount(budgetText: string): string | { error: string } {
  const trimmed = normalizeBudgetText(budgetText);
  if (!trimmed) {
    return { error: 'Project budget is required to calculate the Blinkera service fee.' };
  }
  const text = trimmed.replace(/,/g, '');
  const match = text.match(/(\d+(?:\.\d{1,2})?)/);
  if (!match) {
    return { error: 'Could not parse a numeric budget from the project budget field.' };
  }
  const before = text.slice(0, match.index ?? 0);
  if (/[-−]\s*$/.test(before)) {
    return { error: 'Project budget must be greater than zero.' };
  }
  const rest = text.slice((match.index ?? 0) + match[1]!.length);
  let multiplier = multiplierPattern.exec(rest);
  if (!multiplier) {
    // A range such as 80–120 ألف shares the multiplier written after its upper end.
    const shared = rest.match(/^\s*(?:-|–|—|to|الى|إلى)\s*\d+(?:\.\d{1,2})?(.*)$/isu);
    if (shared) multiplier = multiplierPattern.exec(shared[1] ?? '');
  }
  let normalized = normalizeMoneyAmount(match[1]);
  if (normalized && multiplier) {
    const [whole = '0', fraction = ''] = match[1]!.split('.');
    const scale = 10n ** BigInt(fraction.length);
    const numerator = BigInt(whole + fraction) * multiplierFor(multiplier[1]!) * 100n;
    if (numerator % scale !== 0n) {
      return { error: 'Parsed budget amount is not decimal-safe.' };
    }
    const minor = numerator / scale;
    normalized = normalizeMoneyAmount(`${minor / 100n}.${String(minor % 100n).padStart(2, '0')}`);
  }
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
  let cappedBeforeConversion = false;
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
    let calculated = (BigInt(referenceMinor) * BigInt(ratePoints)) / 10_000n;
    if (calculated > BigInt(MAX_MONEY_MINOR_UNITS) && input.maximumFee) {
      const cap = moneyToMinorUnits(input.maximumFee);
      if (cap !== null) {
        calculated = BigInt(cap);
        cappedBeforeConversion = true;
      }
    }
    if (calculated > BigInt(MAX_MONEY_MINOR_UNITS)) {
      return { error: 'Quoted platform fee exceeds the supported money limit.' };
    }
    amountMinor = Number(calculated);
    baseLabel = minorUnitsToMoney(amountMinor);
    notes.push(`Calculated from reference ${reference} ${currency} at ${input.percentageRate}% — reference is not charged.`);
  } else {
    return { error: 'Unsupported pricing method.' };
  }

  let minimumApplied = false;
  let maximumApplied = false;
  const min = input.minimumFee ? moneyToMinorUnits(normalizeMoneyAmount(input.minimumFee) ?? '') : null;
  const max = input.maximumFee ? moneyToMinorUnits(normalizeMoneyAmount(input.maximumFee) ?? '') : null;
  if ((input.minimumFee && min === null) || (input.maximumFee && max === null)) {
    return { error: 'Minimum or maximum platform fee is invalid.' };
  }
  if (min !== null && amountMinor < min) {
    amountMinor = min;
    minimumApplied = true;
    notes.push('Minimum platform fee applied.');
  }
  if (max !== null && (amountMinor > max || cappedBeforeConversion)) {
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
