export const DISCOVERY_STORAGE_KEY = 'blinkera.discovery.profile.v1';

export type DiscoveryProfile = {
  capital?: string;
  capitalCustom?: string;
  country?: string;
  city?: string;
  interests: string[];
  experience?: string;
  time?: string;
  risk?: string;
  goal?: string;
  updatedAt: string;
};

/** Stable empty snapshot for `useSyncExternalStore` getServerSnapshot / client fallback. */
export const EMPTY_DISCOVERY_PROFILE: DiscoveryProfile = Object.freeze({
  interests: Object.freeze([]) as unknown as string[],
  updatedAt: '1970-01-01T00:00:00.000Z'
});

/** Fresh mutable empty profile for edits (do not use as a store snapshot). */
export const emptyDiscoveryProfile = (): DiscoveryProfile => ({
  interests: [],
  updatedAt: new Date().toISOString()
});

let cachedRaw: string | null | undefined;
let cachedProfile: DiscoveryProfile | null = null;

function parseDiscoveryProfile(raw: string): DiscoveryProfile | null {
  try {
    const parsed = JSON.parse(raw) as Partial<DiscoveryProfile>;
    return {
      capital: parsed.capital,
      capitalCustom: parsed.capitalCustom,
      country: parsed.country,
      city: parsed.city,
      interests: Array.isArray(parsed.interests) ? parsed.interests.filter((item) => typeof item === 'string') : [],
      experience: parsed.experience,
      time: parsed.time,
      risk: parsed.risk,
      goal: parsed.goal,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString()
    };
  } catch {
    return null;
  }
}

export function readDiscoveryProfile(): DiscoveryProfile | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const raw = window.localStorage.getItem(DISCOVERY_STORAGE_KEY);
  if (raw === cachedRaw) {
    return cachedProfile;
  }
  cachedRaw = raw;
  cachedProfile = raw ? parseDiscoveryProfile(raw) : null;
  return cachedProfile;
}

/** Stable store snapshot for `useSyncExternalStore` (same reference until storage changes). */
export function getDiscoveryStoreSnapshot(): DiscoveryProfile {
  return readDiscoveryProfile() ?? EMPTY_DISCOVERY_PROFILE;
}

export function writeDiscoveryProfile(profile: DiscoveryProfile) {
  if (typeof window === 'undefined') {
    return;
  }
  const next = JSON.stringify({ ...profile, updatedAt: new Date().toISOString() });
  window.localStorage.setItem(DISCOVERY_STORAGE_KEY, next);
  cachedRaw = next;
  cachedProfile = parseDiscoveryProfile(next);
  window.dispatchEvent(new Event('blinkera-discovery-profile'));
}

export function composeDiscoveryBrief(profile: DiscoveryProfile, labels: Record<string, string>): string {
  const capital =
    profile.capitalCustom?.trim() ||
    (profile.capital ? labels[profile.capital] ?? profile.capital : labels.summaryEmpty);
  const location = [profile.country, profile.city].filter(Boolean).join(' / ') || labels.summaryEmpty;
  const interests =
    profile.interests.length > 0
      ? profile.interests.map((item) => labels[item] ?? item).join(', ')
      : labels.summaryEmpty;
  const experience = profile.experience?.trim() || labels.summaryEmpty;
  const time = profile.time ? labels[profile.time] ?? profile.time : labels.summaryEmpty;
  const risk = profile.risk ? labels[profile.risk] ?? profile.risk : labels.summaryEmpty;
  const goal = profile.goal ? labels[profile.goal] ?? profile.goal : labels.summaryEmpty;

  return [
    'Beginner business discovery profile (guided flow — not a live AI recommendation).',
    `Capital: ${capital}`,
    `Location: ${location}`,
    `Interests: ${interests}`,
    `Experience: ${experience}`,
    `Time commitment: ${time}`,
    `Risk preference: ${risk}`,
    `Main goal: ${goal}`
  ].join('\n');
}
