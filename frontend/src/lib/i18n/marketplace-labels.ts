type TranslateFn = {
  (key: string): string;
  has: (key: string) => boolean;
};

export function opportunityStatusLabel(t: TranslateFn, status: string): string {
  const key = `opportunity.${status}`;
  return t.has(key) ? t(key) : status;
}

export function proposalStatusLabel(t: TranslateFn, status: string): string {
  const key = `proposal.${status}`;
  return t.has(key) ? t(key) : status.replaceAll('_', ' ');
}

export function negotiationStatusLabel(t: TranslateFn, status: string): string {
  const key = `negotiation.${status}`;
  return t.has(key) ? t(key) : status.replaceAll('_', ' ');
}

export function agreementStatusLabel(t: TranslateFn, status: string): string {
  const key = `agreement.${status}`;
  return t.has(key) ? t(key) : status.replaceAll('_', ' ');
}

export function authorKindLabel(t: TranslateFn, kind: string): string {
  // DB stores ops authors as `platform`; UI copy historically used `staff`.
  const normalized = kind === 'platform' ? 'staff' : kind;
  const key = `author.${normalized}`;
  if (t.has(key)) {
    return t(key);
  }
  const platformKey = `author.${kind}`;
  return t.has(platformKey) ? t(platformKey) : kind.replaceAll('_', ' ');
}

const CANONICAL_INTERMEDIARY_DISCLOSURE =
  'Blinkera records this agreement as an intermediary marketplace record. Contracting parties and legal effect must be confirmed separately; this record is not an electronic signature product.';

export function intermediaryDisclosureLabel(t: TranslateFn, disclosure: string): string {
  if (
    disclosure.trim() === CANONICAL_INTERMEDIARY_DISCLOSURE &&
    t.has('intermediaryDisclosure')
  ) {
    return t('intermediaryDisclosure');
  }
  return disclosure;
}

export function matchStatusLabel(t: TranslateFn, status: string): string {
  const key = `match.${status}`;
  return t.has(key) ? t(key) : status.replaceAll('_', ' ');
}

export function providerProfileStatusLabel(t: TranslateFn, status: string): string {
  const key = `providerProfile.${status}`;
  return t.has(key) ? t(key) : status.replaceAll('_', ' ');
}

export function projectStatusLabel(t: TranslateFn, status: string): string {
  const key = `project.${status}`;
  return t.has(key) ? t(key) : status.replaceAll('_', ' ');
}

export function requirementStatusLabel(t: TranslateFn, status: string): string {
  const key = `requirement.${status}`;
  return t.has(key) ? t(key) : status.replaceAll('_', ' ');
}

const ELIGIBILITY_REASON_KEYS: Record<string, string> = {
  'Listed provider with matching category.': 'eligibility.listedMatch',
  'Customer organization cannot match itself as a provider.': 'eligibility.selfMatch',
  'Provider profile is not listed.': 'eligibility.notListed',
  'Opportunity has no category for matching.': 'eligibility.noCategory',
  'Provider categories do not include the opportunity category.': 'eligibility.categoryMiss'
};

export function eligibilityReasonLabel(t: TranslateFn, reason: string): string {
  const key = ELIGIBILITY_REASON_KEYS[reason.trim()];
  if (key && t.has(key)) {
    return t(key);
  }
  if (reason.startsWith('Listed provider category match:')) {
    return t.has('eligibility.listedMatch') ? t('eligibility.listedMatch') : reason;
  }
  return reason;
}

export function categoryLabel(t: TranslateFn, slug: string | null | undefined, fallback = '—'): string {
  if (!slug) {
    return fallback;
  }
  const key = `category.${slug}`;
  return t.has(key) ? t(key) : slug.replaceAll('-', ' ');
}

export function categoryRoleLabel(t: TranslateFn, slug: string | null | undefined): string {
  if (!slug) {
    return t.has('role.fallback') ? t('role.fallback') : '';
  }
  const key = `role.${slug}`;
  return t.has(key) ? t(key) : (t.has('role.fallback') ? t('role.fallback') : '');
}
