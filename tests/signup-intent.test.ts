import { describe, expect, it } from 'vitest';
import {
  registerFormSchema,
  safePostAuthPath,
  safeWorkspacePath,
  signupIntentSchema
} from '../shared/contracts/src/auth';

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
    expect(safeWorkspacePath('/platform')).toBe('/platform');
    expect(safeWorkspacePath('/admin/platform')).toBe('/admin/platform');
    expect(safeWorkspacePath('/admin/verification')).toBe('/admin/verification');
    expect(safeWorkspacePath('/messages')).toBe('/messages');
    expect(safeWorkspacePath('/clarifications')).toBe('/clarifications');
    expect(safeWorkspacePath('/account/finance')).toBe('/account/finance');
    expect(safeWorkspacePath('/provider/overview')).toBe('/provider/overview');
    expect(safeWorkspacePath('/discover')).toBe('/discover');
    expect(safeWorkspacePath('/organizations/new?kind=customer')).toBe('/organizations/new?kind=customer');
    expect(safeWorkspacePath('/organizations/new?kind=customer&confirmTenant=1')).toBe(
      '/organizations/new?kind=customer&confirmTenant=1'
    );
    expect(safeWorkspacePath('/organizations/new?kind=platform')).toBeNull();
    expect(safePostAuthPath('/ops')).toBe('/ops');
    expect(safePostAuthPath('/platform')).toBe('/platform');
    expect(safePostAuthPath('/blinkera-ceo')).toBe('/blinkera-ceo');
    expect(safePostAuthPath('/finance')).toBe('/finance');
    expect(safePostAuthPath('/admin/platform')).toBe('/admin/platform');
  });

  it('allows safe UUID detail destinations and rejects open redirects', () => {
    const id = '4b2a8e18-8bca-4460-a2a5-4b70eb678a14';
    expect(safeWorkspacePath(`/projects/${id}`)).toBe(`/projects/${id}`);
    expect(safeWorkspacePath(`/projects/${id}/edit`)).toBe(`/projects/${id}/edit`);
    expect(safeWorkspacePath(`/admin/opportunities/${id}`)).toBe(`/admin/opportunities/${id}`);
    expect(safeWorkspacePath(`/transactions/${id}`)).toBe(`/transactions/${id}`);
    expect(safeWorkspacePath(`/disputes/${id}`)).toBe(`/disputes/${id}`);
    expect(safeWorkspacePath(`/support/${id}`)).toBe(`/support/${id}`);
    expect(safeWorkspacePath('/providers/nile-kitchen')).toBe('/providers/nile-kitchen');
    expect(safeWorkspacePath('/projects/../etc/passwd')).toBeNull();
    expect(safeWorkspacePath('//evil.example')).toBeNull();
    expect(safeWorkspacePath('/admin/platform?x=1')).toBeNull();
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

