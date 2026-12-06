export const paymentStatuses = [
  'CREATED',
  'PENDING',
  'REQUIRES_ACTION',
  'AUTHORIZED',
  'PROCESSING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'EXPIRED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
  'DISPUTED'
] as const;
export type PaymentStatus = (typeof paymentStatuses)[number];

export const paymentProviderIds = ['sandbox', 'paymob', 'stripe'] as const;
export type PaymentProviderId = (typeof paymentProviderIds)[number];

/** Platform charges only — never project budget / provider settlement. */
export const platformPaymentPurposes = [
  'BUYER_SERVICE_FEE',
  'PROVIDER_OPPORTUNITY_ACCESS',
  'PROVIDER_SUBSCRIPTION',
  'PREMIUM_PLATFORM_SERVICE',
  'OTHER_APPROVED_PLATFORM_FEE'
] as const;
export type PlatformPaymentPurpose = (typeof platformPaymentPurposes)[number];

export const stripeLiveReadinessModes = [
  'TEST_MODE',
  'LIVE_NOT_CONFIGURED',
  'LIVE_READY',
  'LIVE_DISABLED'
] as const;
export type StripeLiveReadinessMode = (typeof stripeLiveReadinessModes)[number];

export const refundStatuses = [
  'requested',
  'approved',
  'processing',
  'succeeded',
  'failed',
  'rejected'
] as const;
export type RefundStatus = (typeof refundStatuses)[number];

const paymentTransitions: Record<PaymentStatus, readonly PaymentStatus[]> = {
  CREATED: ['PENDING', 'REQUIRES_ACTION', 'CANCELLED', 'EXPIRED'],
  PENDING: ['REQUIRES_ACTION', 'AUTHORIZED', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED'],
  REQUIRES_ACTION: ['PENDING', 'AUTHORIZED', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED'],
  AUTHORIZED: ['PROCESSING', 'SUCCEEDED', 'CANCELLED', 'FAILED'],
  PROCESSING: ['SUCCEEDED', 'FAILED', 'CANCELLED'],
  SUCCEEDED: ['PARTIALLY_REFUNDED', 'REFUNDED', 'DISPUTED'],
  FAILED: [],
  CANCELLED: [],
  EXPIRED: [],
  PARTIALLY_REFUNDED: ['REFUNDED', 'DISPUTED'],
  REFUNDED: [],
  DISPUTED: ['SUCCEEDED', 'REFUNDED', 'CANCELLED']
};

export function canTransitionPayment(from: PaymentStatus, to: PaymentStatus): boolean {
  return paymentTransitions[from].includes(to);
}

export function isPaymentSettled(status: PaymentStatus): boolean {
  return status === 'SUCCEEDED' || status === 'PARTIALLY_REFUNDED' || status === 'REFUNDED';
}

/** Provider capability descriptor — methods only appear when enabled. */
export type PaymentProviderCapabilities = {
  providerId: PaymentProviderId;
  configured: boolean;
  methods: readonly string[];
  supportsSplit: boolean;
  supportsRefunds: boolean;
  supportsPayouts: boolean;
  notes: string[];
};

export const sandboxCapabilities: PaymentProviderCapabilities = {
  providerId: 'sandbox',
  configured: true,
  methods: ['sandbox_card', 'sandbox_wallet'],
  supportsSplit: false,
  supportsRefunds: true,
  supportsPayouts: false,
  notes: [
    'Sandbox only — never moves real money.',
    'Success requires verified sandbox webhook or explicit sandbox confirm API.'
  ]
};

export const paymobStubCapabilities: PaymentProviderCapabilities = {
  providerId: 'paymob',
  configured: false,
  methods: [],
  supportsSplit: false,
  supportsRefunds: false,
  supportsPayouts: false,
  notes: [
    'Paymob adapter is not_configured until marketplace eligibility and credentials are confirmed.',
    'Do not display Paymob methods as active.'
  ]
};

export const stripeCapabilitiesBase: Omit<PaymentProviderCapabilities, 'configured'> = {
  providerId: 'stripe',
  methods: ['stripe_checkout', 'stripe_payment_element'],
  supportsSplit: false,
  supportsRefunds: true,
  supportsPayouts: false,
  notes: [
    'Stripe collects Blinkera platform fees only — never Buyer↔Provider project funds.',
    'Stripe Connect / destination charges / provider payouts are out of scope.',
    'Egypt is not a Stripe-supported live country; live activation requires an eligible legal entity.',
    'Project buyer service fees use in-app Payment Element + PaymentIntent webhooks.',
    'Org-level /billing may still use Checkout Sessions for non-project fees.'
  ]
};

export function stripeCapabilities(configured: boolean): PaymentProviderCapabilities {
  return { ...stripeCapabilitiesBase, configured };
}
