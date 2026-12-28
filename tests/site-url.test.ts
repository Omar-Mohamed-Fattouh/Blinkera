import { describe, expect, it } from 'vitest';
import { readSiteOrigin } from '../frontend/src/lib/site-url';

describe('readSiteOrigin', () => {
  it('prefers BETTER_AUTH_URL origin', () => {
    expect(readSiteOrigin({
      BETTER_AUTH_URL: 'https://app.blinkera.example/path'
    })).toBe('https://app.blinkera.example');
  });

  it('uses VERCEL_URL when auth URL missing', () => {
    expect(readSiteOrigin({
      VERCEL_URL: 'blinkera.vercel.app'
    })).toBe('https://blinkera.vercel.app');
  });

  it('falls back to local Next origin', () => {
    expect(readSiteOrigin({})).toBe('http://localhost:3000');
  });
});
