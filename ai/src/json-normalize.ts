/** Clip helpers for live LLM JSON before Zod validation. */

export function clipText(value: unknown, max: number, fallback = ''): string {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : fallback;
  if (!text) return fallback;
  return text.length <= max ? text : text.slice(0, max);
}

export function clipStringArray(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((row) => clipText(row, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === 'yes' || normalized === '1') return true;
    if (normalized === 'false' || normalized === 'no' || normalized === '0') return false;
  }
  return fallback;
}

export function deepMergeRecords(
  base: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (
      value
      && typeof value === 'object'
      && !Array.isArray(value)
      && out[key]
      && typeof out[key] === 'object'
      && !Array.isArray(out[key])
    ) {
      out[key] = deepMergeRecords(
        out[key] as Record<string, unknown>,
        value as Record<string, unknown>
      );
      continue;
    }
    if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}
