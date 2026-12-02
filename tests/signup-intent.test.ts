import { describe, expect, it } from 'vitest';
import {
  registerFormSchema,
  safePostAuthPath,
  safeWorkspacePath,
  signupIntentSchema
} from '../packages/contracts/src/auth';

describe('signup intent contracts', () => {
  it('accepts buyer and provider intents only', () => {
    expect(signupIntentSchema.parse('customer')).toBe('customer');
    expect(signupIntentSchema.parse('provider')).toBe('provider');
    expect(signupIntentSchema.safeParse('platform').success).toBe(false);
  });

  it('requires intent on registration payloads', () => {
    const parsed = registerFormSchema.safeParse({
      name: 'Omar',
      email: 'omar@example.com',
      password: 'password-12345',
      confirmPassword: 'password-12345'
    });
    expect(parsed.success).toBe(false);

    const ok = registerFormSchema.parse({
      name: 'Omar',
      email: 'omar@example.com',
      password: 'password-12345',
      confirmPassword: 'password-12345',
      intent: 'provider'
    });
    expect(ok.intent).toBe('provider');
  });

  it('allows ops and organization create destinations after auth', () => {
    expect(safeWorkspacePath('/ops')).toBe('/ops');
    expect(safeWorkspacePath('/ops/inbox')).toBe('/ops/inbox');
    expect(safeWorkspacePath('/finance')).toBe('/finance');
    expect(safeWorkspacePath('/blinkera-ceo')).toBe('/blinkera-ceo');
    expect(safeWorkspacePath('/organizations/new?kind=customer')).toBe('/organizations/new?kind=customer');
    expect(safeWorkspacePath('/organizations/new?kind=platform')).toBeNull();
    expect(safePostAuthPath('/ops')).toBe('/ops');
    expect(safePostAuthPath('/blinkera-ceo')).toBe('/blinkera-ceo');
    expect(safePostAuthPath('/finance')).toBe('/finance');
  });

  it('preserves discovery → project handoff query on safe workspace paths', () => {
    const sessionId = 'a1b2c3d4-e5f6-4789-a012-3456789abcde';
    expect(safeWorkspacePath(`/projects/new?fromDiscovery=${sessionId}`)).toBe(
      `/projects/new?fromDiscovery=${sessionId}`
    );
    expect(safeWorkspacePath('/projects/new?fromDiscovery=not-a-uuid')).toBeNull();
    expect(safeWorkspacePath('/projects/new?fromDiscovery=a1b2c3d4-e5f6-4789-a012-3456789abcde&x=1')).toBeNull();
    expect(safePostAuthPath(`/projects/new?fromDiscovery=${sessionId}`)).toBe(
      `/projects/new?fromDiscovery=${sessionId}`
    );
  });
});

