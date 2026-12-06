import { sql, type SQL } from 'drizzle-orm';
import { organization, user } from './schema';

/**
 * Labeled local/test populations that must not inflate genuine business KPIs.
 * Covers world-sim leftovers, PE-8, and demo marketplace seeds.
 */
export function isSyntheticOrganizationSql(): SQL {
  return sql`(
    ${organization.slug} like 'ws-%'
    or ${organization.slug} like 'demo-%'
    or ${organization.slug} like 'synth-%'
    or ${organization.name} like '%[SYNTH-WS]%'
    or ${organization.name} like 'Demo %'
    or ${organization.name} like '%تجريب%'
  )`;
}

export function isSyntheticUserEmailSql(): SQL {
  return sql`(
    ${user.email} like '%@blinkera-synth.test'
    or ${user.email} like '%@demo.blinkera.local'
    or ${user.email} like '%@example.invalid'
  )`;
}

export function isSyntheticOrgSlugOrName(slug: string, name: string): boolean {
  const normalizedSlug = slug.trim().toLowerCase();
  const normalizedName = name.trim();
  return (
    normalizedSlug.startsWith('ws-')
    || normalizedSlug.startsWith('demo-')
    || normalizedSlug.startsWith('synth-')
    || normalizedName.includes('[SYNTH-WS]')
    || normalizedName.startsWith('Demo ')
    || /تجريب/.test(normalizedName)
  );
}

export function isSyntheticUserEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return (
    normalized.endsWith('@blinkera-synth.test')
    || normalized.endsWith('@demo.blinkera.local')
    || normalized.endsWith('@example.invalid')
  );
}
