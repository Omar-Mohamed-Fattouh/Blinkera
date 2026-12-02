import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';

export type AuthenticatedRequest = Request & {
  blinkeraUser?: {
    id: string;
    email: string;
    name: string;
    emailVerified: boolean;
  };
  blinkeraSession?: {
    id: string;
    activeOrganizationId?: string | null;
  };
};

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const session = await this.authService.getSession(request);
    if (!session) {
      throw new UnauthorizedException('Sign in required.');
    }

    request.blinkeraUser = {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      emailVerified: session.user.emailVerified
    };
    request.blinkeraSession = {
      id: session.session.id,
      activeOrganizationId: session.session.activeOrganizationId ?? null
    };
    return true;
  }
}
