export type TranslateFn = {
  (key: string, values?: Record<string, string | number | Date>): string;
  has: (key: string) => boolean;
};

function cleanOpportunitySubject(raw: string): string {
  const value = raw.trim();
  // Preserve project names and locations separated by dashes.
  if (!value.includes(': ')) return value;
  // Legacy deterministic titles: "Category: English role — Project name"
  const dashSplit = value.split(/\s+[—–-]\s+/);
  if (dashSplit.length >= 2) {
    return dashSplit[dashSplit.length - 1]!.trim() || value;
  }
  // "Category: English role" without project suffix
  if (value.includes(': ')) {
    return value.slice(0, value.indexOf(': ')).trim() || value;
  }
  return value;
}

function extractSubject(body: string): string {
  const received = body.match(/^(.*?)\s+received a new proposal\.?\s*$/i);
  if (received?.[1]) {
    return cleanOpportunitySubject(received[1]);
  }
  const matches = body.match(/^(.*?)\s+matches your listed capabilities\.?\s*$/i);
  if (matches?.[1]) {
    return cleanOpportunitySubject(matches[1]);
  }
  const live = body.match(/^(.*?)\s+is live and eligible providers can respond\.?\s*$/i);
  if (live?.[1]) {
    return cleanOpportunitySubject(live[1]);
  }
  // Newer rows store the subject alone (sentence is built from notification kind in UI).
  return cleanOpportunitySubject(body);
}

export function notificationTitle(t: TranslateFn, kind: string, fallbackTitle: string): string {
  const key = `kinds.${kind}`;
  return t.has(key) ? t(key) : fallbackTitle;
}

export function notificationBody(t: TranslateFn, kind: string, body: string): string {
  const subject = extractSubject(body);
  const key = `bodies.${kind}`;
  if (t.has(key)) {
    return t(key, { subject, detail: body });
  }
  return t.has('bodies.fallback') ? t('bodies.fallback', { detail: body, subject }) : body;
}
