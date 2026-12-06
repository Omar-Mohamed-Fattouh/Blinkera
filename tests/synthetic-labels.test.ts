import { describe, expect, it } from 'vitest';
import {
  isSyntheticOrgSlugOrName,
  isSyntheticUserEmail
} from '../database/src/synthetic';

describe('synthetic / demo labeling helpers', () => {
  it('recognizes demo marketplace and PE-8 identities', () => {
    expect(isSyntheticOrgSlugOrName('demo-buyer-org-1', 'Demo Buyer Co 1')).toBe(true);
    expect(isSyntheticOrgSlugOrName('synth-buyer-3', 'مشتري تجريبي 3')).toBe(true);
    expect(isSyntheticOrgSlugOrName('ws-buyer-9', 'Buyer [SYNTH-WS]')).toBe(true);
    expect(isSyntheticUserEmail('buyer1@demo.blinkera.local')).toBe(true);
    expect(isSyntheticUserEmail('synth.buyer.0@example.invalid')).toBe(true);
  });

  it('does not mark genuine platform or customer orgs as synthetic', () => {
    expect(isSyntheticOrgSlugOrName('blinkera-platform', 'Blinkera Platform')).toBe(false);
    expect(isSyntheticOrgSlugOrName('nile-kitchen', 'Nile Kitchen')).toBe(false);
    expect(isSyntheticUserEmail('omar@blinkera.local')).toBe(false);
  });
});
