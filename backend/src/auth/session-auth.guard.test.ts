import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { SessionAuthGuard } from './session-auth.guard.js';

describe('SessionAuthGuard', () => {
  it('rejects requests without a Better Auth session', async () => {
    const authService = {
      getSession: vi.fn().mockResolvedValue(null)
    };
    const guard = new SessionAuthGuard(authService as never);
    const request = { headers: {} };
    const context = {
      switchToHttp: () => ({
        getRequest: () => request
      })
    };

    await expect(guard.canActivate(context as never)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(authService.getSession).toHaveBeenCalledOnce();
  });

  it('attaches the verified user when a session exists', async () => {
    const authService = {
      getSession: vi.fn().mockResolvedValue({
        user: {
          id: 'user-1',
          email: 'owner@example.test',
          name: 'Owner',
          emailVerified: true
        },
        session: {
          id: 'session-1',
          activeOrganizationId: 'org-1'
        }
      })
    };
    const guard = new SessionAuthGuard(authService as never);
    const request: Record<string, unknown> = { headers: {} };
    const context = {
      switchToHttp: () => ({
        getRequest: () => request
      })
    };

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
    expect(request.blinkeraUser).toEqual({
      id: 'user-1',
      email: 'owner@example.test',
      name: 'Owner',
      emailVerified: true
    });
    expect(request.blinkeraSession).toEqual({
      id: 'session-1',
      activeOrganizationId: 'org-1'
    });
  });
});
