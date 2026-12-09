import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MembershipStatus } from '@prisma/client';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { IS_PUBLIC_KEY, SKIP_CSRF_KEY } from '../decorators/auth.decorator';
import { AuthContextUser } from '../decorators/current-user.decorator';
import { sha256Hex } from '../utils/crypto.util';

export const SESSION_COOKIE_NAME = 'nexora_session';
export const CSRF_COOKIE_NAME = 'nexora_csrf';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<Request & { user?: AuthContextUser }>();
    const bearerHeader = req.headers.authorization;
    const bearerToken =
      typeof bearerHeader === 'string' && bearerHeader.startsWith('Bearer ')
        ? bearerHeader.slice(7).trim()
        : undefined;
    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const rawToken = bearerToken || cookieToken;

    if (!rawToken) {
      throw new UnauthorizedException('Authentication required.');
    }

    const tokenHash = sha256Hex(rawToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            memberships: {
              where: { status: MembershipStatus.ACTIVE },
              include: { workspace: true },
              orderBy: { joinedAt: 'asc' },
            },
          },
        },
      },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException('Session is invalid or expired.');
    }

    if (!session.user.isActive) {
      throw new UnauthorizedException('User account is deactivated.');
    }

    const activeMembership = session.user.memberships[0];
    if (!activeMembership) {
      throw new ForbiddenException('No active workspace membership found.');
    }

    // Enforce CSRF check on state-changing requests authenticated via cookie
    const method = req.method.toUpperCase();
    const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);
    const skipCsrf = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!bearerToken && cookieToken && isMutating && !skipCsrf) {
      const csrfHeader = req.headers['x-csrf-token'];
      const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME];
      if (
        typeof csrfHeader !== 'string' ||
        !csrfHeader ||
        csrfHeader !== session.csrfToken ||
        (csrfCookie && csrfCookie !== csrfHeader)
      ) {
        throw new ForbiddenException('Invalid or missing CSRF token.');
      }
    }

    req.user = {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      avatarUrl: session.user.avatarUrl,
      jobTitle: session.user.jobTitle,
      preferences: (session.user.preferences as Record<string, unknown>) ?? {},
      workspaceId: activeMembership.workspaceId,
      workspaceName: activeMembership.workspace.name,
      workspaceSlug: activeMembership.workspace.slug,
      role: activeMembership.role,
      sessionId: session.id,
    };

    return true;
  }
}
