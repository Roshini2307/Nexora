import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MembershipStatus, Prisma, WorkspaceRole } from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AuthContextUser } from '../common/decorators/current-user.decorator';
import {
  generateRandomToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from '../common/utils/crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  AcceptInviteDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterWorkspaceDto,
  ResetPasswordDto,
  UpdateProfileDto,
} from './dto/auth.dto';

export interface SessionIssueResult {
  rawToken: string;
  csrfToken: string;
  expiresAt: Date;
  user: {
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
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  private getSessionTtlMs(): number {
    const hours = this.config.get<number>('SESSION_TTL_HOURS') ?? 168;
    return hours * 60 * 60 * 1000;
  }

  private async issueSession(
    userId: string,
    meta?: { userAgent?: string; ipAddress?: string },
  ): Promise<SessionIssueResult> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberships: {
          where: { status: MembershipStatus.ACTIVE },
          include: { workspace: true },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });

    if (!user || !user.isActive || user.memberships.length === 0) {
      throw new UnauthorizedException('Account is inactive or has no workspace.');
    }

    const membership = user.memberships[0];
    const rawToken = generateRandomToken(32);
    const csrfToken = generateRandomToken(24);
    const expiresAt = new Date(Date.now() + this.getSessionTtlMs());

    await this.prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: sha256Hex(rawToken),
        csrfToken,
        userAgent: meta?.userAgent?.slice(0, 250),
        ipAddress: meta?.ipAddress?.slice(0, 64),
        expiresAt,
      },
    });

    return {
      rawToken,
      csrfToken,
      expiresAt,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
        jobTitle: user.jobTitle,
        preferences: (user.preferences as Record<string, unknown>) ?? {},
        workspaceId: membership.workspaceId,
        workspaceName: membership.workspace.name,
        workspaceSlug: membership.workspace.slug,
        role: membership.role,
      },
    };
  }

  async login(
    dto: LoginDto,
    meta?: { userAgent?: string; ipAddress?: string },
  ): Promise<SessionIssueResult> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || !verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account has been deactivated.');
    }

    const issued = await this.issueSession(user.id, meta);

    if (dto.portal === 'ADMIN' && issued.user.role === WorkspaceRole.EMPLOYEE) {
      await this.logoutByToken(issued.rawToken);
      throw new ForbiddenException(
        'Employee accounts must sign in through Employee Login.',
      );
    }

    if (
      dto.portal === 'EMPLOYEE' &&
      (issued.user.role === WorkspaceRole.ADMIN ||
        issued.user.role === WorkspaceRole.MANAGER)
    ) {
      await this.logoutByToken(issued.rawToken);
      throw new ForbiddenException(
        'Administrator and management accounts must sign in through Admin Login.',
      );
    }

    await this.activityLogs.record({
      workspaceId: issued.user.workspaceId,
      actorId: user.id,
      entityType: 'SESSION',
      entityId: user.id,
      action: 'USER_SIGNED_IN',
      afterMetadata: dto.portal ? { portal: dto.portal } : undefined,
    });

    return issued;
  }

  private async logoutByToken(rawToken: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { tokenHash: sha256Hex(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async registerWorkspace(
    dto: RegisterWorkspaceDto,
    meta?: { userAgent?: string; ipAddress?: string },
  ): Promise<SessionIssueResult> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with that email already exists.');
    }

    const baseSlug = dto.workspaceName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'workspace';
    const slug = `${baseSlug}-${generateRandomToken(3)}`;

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: dto.name.trim(),
          email,
          passwordHash: hashPassword(dto.password),
          jobTitle: 'Workspace Administrator',
          preferences: { theme: 'dark', compactMode: false },
        },
      });

      const workspace = await tx.workspace.create({
        data: {
          name: dto.workspaceName.trim(),
          slug,
          createdById: user.id,
          settings: { tagline: 'Work smarter. Move forward.' },
        },
      });

      await tx.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: user.id,
          role: WorkspaceRole.ADMIN,
          status: MembershipStatus.ACTIVE,
        },
      });

      await this.activityLogs.record(
        {
          workspaceId: workspace.id,
          actorId: user.id,
          entityType: 'WORKSPACE',
          entityId: workspace.id,
          action: 'WORKSPACE_CREATED',
          afterMetadata: { name: workspace.name },
        },
        tx,
      );

      return user;
    });

    return this.issueSession(createdUser.id, meta);
  }

  async getInvitePreview(token: string) {
    const invite = await this.prisma.invitation.findUnique({
      where: { tokenHash: sha256Hex(token) },
      include: { workspace: { select: { id: true, name: true } } },
    });

    if (!invite || invite.acceptedAt || invite.expiresAt.getTime() <= Date.now()) {
      throw new NotFoundException('Invitation is invalid or expired.');
    }

    return {
      email: invite.email,
      name: invite.name,
      role: invite.role,
      workspaceName: invite.workspace.name,
      expiresAt: invite.expiresAt,
    };
  }

  async acceptInvite(
    dto: AcceptInviteDto,
    meta?: { userAgent?: string; ipAddress?: string },
  ): Promise<SessionIssueResult> {
    const tokenHash = sha256Hex(dto.token);
    const invite = await this.prisma.invitation.findUnique({
      where: { tokenHash },
    });

    if (!invite || invite.acceptedAt || invite.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('Invitation is invalid or expired.');
    }

    const userId = await this.prisma.$transaction(async (tx) => {
      let user = await tx.user.findUnique({ where: { email: invite.email } });
      if (user) {
        user = await tx.user.update({
          where: { id: user.id },
          data: {
            name: dto.name.trim(),
            passwordHash: hashPassword(dto.password),
            jobTitle: dto.jobTitle?.trim() || user.jobTitle,
            isActive: true,
          },
        });
      } else {
        user = await tx.user.create({
          data: {
            name: dto.name.trim(),
            email: invite.email,
            passwordHash: hashPassword(dto.password),
            jobTitle: dto.jobTitle?.trim() || 'Team Member',
            preferences: { theme: 'dark' },
          },
        });
      }

      await tx.workspaceMember.upsert({
        where: {
          workspaceId_userId: {
            workspaceId: invite.workspaceId,
            userId: user.id,
          },
        },
        create: {
          workspaceId: invite.workspaceId,
          userId: user.id,
          role: invite.role,
          status: MembershipStatus.ACTIVE,
        },
        update: {
          role: invite.role,
          status: MembershipStatus.ACTIVE,
        },
      });

      await tx.invitation.update({
        where: { id: invite.id },
        data: { acceptedAt: new Date() },
      });

      await this.activityLogs.record(
        {
          workspaceId: invite.workspaceId,
          actorId: user.id,
          entityType: 'USER',
          entityId: user.id,
          action: 'INVITATION_ACCEPTED',
          afterMetadata: { email: user.email, role: invite.role },
        },
        tx,
      );

      return user.id;
    });

    return this.issueSession(userId, meta);
  }

  async logout(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    let devResetToken: string | undefined;
    if (user && user.isActive) {
      const rawToken = generateRandomToken(24);
      await this.prisma.passwordReset.create({
        data: {
          userId: user.id,
          tokenHash: sha256Hex(rawToken),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      if (this.config.get<string>('NODE_ENV') !== 'production') {
        devResetToken = rawToken;
      }
    }

    return {
      message:
        'If an account exists for that email, password reset instructions have been issued.',
      ...(devResetToken ? { resetToken: devResetToken } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = sha256Hex(dto.token);
    const record = await this.prisma.passwordReset.findUnique({
      where: { tokenHash },
    });

    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('Reset token is invalid or expired.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash: hashPassword(dto.newPassword) },
      });

      await tx.passwordReset.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });

      await tx.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    return { message: 'Password has been reset successfully. Please sign in.' };
  }

  async updateProfile(user: AuthContextUser, dto: UpdateProfileDto) {
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.jobTitle !== undefined ? { jobTitle: dto.jobTitle.trim() } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
        ...(dto.preferences
          ? {
              preferences: {
                ...user.preferences,
                ...dto.preferences,
              } as Prisma.InputJsonValue,
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        jobTitle: true,
        preferences: true,
      },
    });

    return {
      ...updated,
      workspaceId: user.workspaceId,
      workspaceName: user.workspaceName,
      workspaceSlug: user.workspaceSlug,
      role: user.role,
    };
  }

  async changePassword(user: AuthContextUser, dto: ChangePasswordDto) {
    const dbUser = await this.prisma.user.findUnique({ where: { id: user.id } });
    if (!dbUser || !verifyPassword(dto.currentPassword, dbUser.passwordHash)) {
      throw new BadRequestException('Current password is incorrect.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: hashPassword(dto.newPassword) },
      });

      await tx.session.updateMany({
        where: {
          userId: user.id,
          id: { not: user.sessionId },
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
    });

    return { message: 'Password updated successfully.' };
  }
}
