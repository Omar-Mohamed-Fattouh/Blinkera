import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Load root `.env` into a plain map without printing values. */
export function loadRootEnv(
  cwd = process.cwd()
): Record<string, string | undefined> {
  const envPath = resolve(cwd, '..', '.env');
  const out: Record<string, string | undefined> = { ...process.env };
  try {
    for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"'))
        || (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      out[key] = value;
    }
  } catch {
    // Keep process.env only when root .env is absent.
  }
  return out;
}
