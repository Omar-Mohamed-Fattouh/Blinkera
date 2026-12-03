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

export const paymentProviderIds = ['sandbox', 'paymob'] as const;
export type PaymentProviderId = (typeof paymentProviderIds)[number];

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
