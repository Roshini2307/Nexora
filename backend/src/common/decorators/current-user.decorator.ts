import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { WorkspaceRole } from '@prisma/client';

export interface AuthContextUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  preferences: Record<string, unknown>;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  role: WorkspaceRole;
  sessionId: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthContextUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user as AuthContextUser;
  },
);
