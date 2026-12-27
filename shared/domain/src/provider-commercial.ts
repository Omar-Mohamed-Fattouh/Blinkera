import { z } from 'zod';

const text = (max = 2000) => z.string().trim().max(max);
const list = z.array(z.string().trim().min(1).max(500)).max(40).default([]);
const money = z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Enter a valid amount with up to two decimals.');
const quantity = z.string().trim().regex(/^\d{1,10}(\.\d{1,3})?$/, 'Enter a valid quantity.');
const currency = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/);

export const opportunityCriteriaSchema = z.object({
  buyerIndustry: text(120).default(''),
  requiredProducts: list,
  requiredCapabilities: list,
  specifications: list,
  quantity: quantity.nullable().default(null),
  quantityUnit: text(60).default(''),
  scope: text(2000).default(''),
  location: text(160).default(''),
  country: text(80).default(''),
  remote: z.boolean().default(false),
  timeline: text(300).default(''),
  maxLeadTimeDays: z.number().int().min(0).max(3650).nullable().default(null),
  requiredCertifications: list,
  deliveryRequirements: list,
  mandatoryConstraints: list,
  budgetMin: money.nullable().default(null),
  budgetMax: money.nullable().default(null),
  currency: z.union([currency, z.literal('')]).default(''),
  budgetVisible: z.boolean().default(false),
  proposalDeadline: z.string().datetime({ offset: true }).nullable().default(null),
  constraints: list,
  responseInformation: text(2000).default(''),
  urgent: z.boolean().default(false),
  publicSummary: text(2000).default('')
}).strict().superRefine((value, ctx) => {
  if (value.budgetMin !== null && value.budgetMax !== null && Number(value.budgetMin) > Number(value.budgetMax)) {
    ctx.addIssue({ code: 'custom', path: ['budgetMax'], message: 'Maximum budget must be at least the minimum budget.' });
  }
  if ((value.budgetMin !== null || value.budgetMax !== null) && !value.currency) {
    ctx.addIssue({ code: 'custom', path: ['currency'], message: 'Currency is required for a budget.' });
  }
});

export const proposalLineSchema = z.object({
  offeringId: z.uuid().nullable().default(null),
  description: text(500).min(2),
  quantity: quantity.refine((v) => Number(v) > 0, 'Quantity must be greater than zero.'),
  unit: text(60).default(''),
  unitPrice: money
}).strict();

export const structuredProposalSchema = z.object({
  opportunityId: z.uuid(),
  title: text(160).min(3),
  summary: text(1200).min(10),
  understanding: text(3000).min(10),
  solution: text(3000).min(10),
  technicalSpecifications: text(3000).default(''),
  lines: z.array(proposalLineSchema).min(1).max(50),
  currency,
  deliveryCost: money.default('0.00'),
  taxAmount: money.default('0.00'),
  leadTimeDays: z.number().int().min(0).max(3650),
  deliverySchedule: text(2000).min(2),
  paymentTerms: text(2000).min(2),
  warranty: text(1000).default(''),
  assumptions: text(2000).default(''),
  exclusions: text(2000).default(''),
  alternatives: text(2000).default(''),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  questions: list,
  submit: z.boolean().default(false),
  expectedVersion: z.number().int().min(1).optional(),
  expectedLatestVersion: z.number().int().min(1).optional(),
  revisionReason: text(1000).default('')
}).strict();

export type StructuredProposalInput = z.input<typeof structuredProposalSchema>;
export type StructuredProposal = z.output<typeof structuredProposalSchema>;

const draftMoney = z.union([money, z.literal('')]);

export const proposalDraftSchema = structuredProposalSchema.extend({
  title: text(160).default(''),
  summary: text(1200).default(''),
  understanding: text(3000).default(''),
  solution: text(3000).default(''),
  lines: z.array(z.object({
    offeringId: z.uuid().nullable().default(null),
    description: text(500).default(''),
    quantity: z.union([quantity, z.literal('')]).default(''),
    unit: text(60).default(''),
    unitPrice: draftMoney.default('')
  }).strict()).max(50).default([]),
  currency: z.union([currency, z.literal('')]).default(''),
  deliveryCost: draftMoney.default('0.00'),
  taxAmount: draftMoney.default('0.00'),
  leadTimeDays: z.number().int().min(0).max(3650).nullable().default(null),
  deliverySchedule: text(2000).default(''),
  paymentTerms: text(2000).default(''),
  validUntil: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal('')]).default(''),
  submit: z.literal(false).default(false)
}).strict();

export function calculateDraftProposalTotals(input: z.output<typeof proposalDraftSchema>) {
  return calculateProposalTotals({
    lines: input.lines.map((line) => ({
      quantity: line.quantity || '0',
      unitPrice: line.unitPrice || '0'
    })),
    deliveryCost: input.deliveryCost || '0',
    taxAmount: input.taxAmount || '0'
  });
}

function scaled(value: string, decimals: number): bigint {
  const [whole = '0', fraction = ''] = value.split('.');
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, '0').slice(0, decimals) || '0');
}
function formatCents(cents: bigint): string {
  const whole = cents / 100n;
  const fraction = (cents % 100n).toString().padStart(2, '0');
  return `${whole}.${fraction}`;
}

export function calculateProposalTotals(input: {
  lines: Array<{ quantity: string; unitPrice: string }>;
  deliveryCost: string;
  taxAmount: string;
}) {
  const lines = input.lines.map((line) => {
    const product = scaled(line.quantity, 3) * scaled(line.unitPrice, 2);
    // Round each line to the nearest cent, half up.
    return (product + 500n) / 1000n;
  });
  const subtotal = lines.reduce((a, b) => a + b, 0n);
  const delivery = scaled(input.deliveryCost || '0', 2);
  const tax = scaled(input.taxAmount || '0', 2);
  const total = subtotal + delivery + tax;
  if (total >= 10n ** 16n) throw new Error('Proposal total is too large.');
  return {
    lines: lines.map(formatCents),
    subtotal: formatCents(subtotal),
    deliveryCost: formatCents(delivery),
    taxAmount: formatCents(tax),
    total: formatCents(total)
  };
}

/** Remove direct contact details and internal analysis from provider-facing briefs. */
export function sanitizeOpportunityText(value: string, options: { hideBudget?: boolean } = {}): string {
  const visible: string[] = [];
  for (const line of value.split(/\r?\n/)) {
    // Legacy generated briefs appended internal analysis as their final section.
    if (/^\s*(ملاحظة تحليل داخلية|internal analysis|internal note)\s*:/i.test(line)) break;
    if (options.hideBudget && /^\s*(الميزانية|budget)\s*:/i.test(line)) continue;
    visible.push(line);
  }
  return visible
    .join('\n')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[contact hidden]')
    .replace(/(?:\+|00)?\d[\d\s().-]{7,}\d/g, (match) => {
      const digits = match.replace(/\D/g, '');
      return digits.length >= 9 ? '[contact hidden]' : match;
    })
    .trim();
}
