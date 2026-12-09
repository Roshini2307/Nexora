import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MembershipStatus, TaskStatus, WorkspaceRole } from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AuthContextUser } from '../common/decorators/current-user.decorator';
import { generateRandomToken, sha256Hex } from '../common/utils/crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import { InviteUserDto, UpdateUserMembershipDto } from './dto/users.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  async listWorkspaceUsers(
    workspaceId: string,
    filters?: { search?: string; role?: WorkspaceRole },
  ) {
    const members = await this.prisma.workspaceMember.findMany({
      where: {
        workspaceId,
        ...(filters?.role ? { role: filters.role } : {}),
        ...(filters?.search
          ? {
              user: {
                OR: [
                  { name: { contains: filters.search, mode: 'insensitive' } },
                  { email: { contains: filters.search, mode: 'insensitive' } },
                  { jobTitle: { contains: filters.search, mode: 'insensitive' } },
                ],
              },
            }
          : {}),
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            jobTitle: true,
            isActive: true,
            createdAt: true,
            assignedTasks: {
              where: {
                workspaceId,
                archivedAt: null,
                status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
              },
              select: { id: true, status: true, dueDate: true },
            },
          },
        },
      },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
    });

    const now = Date.now();
    return members.map((m) => {
      const openTasks = m.user.assignedTasks.length;
      const overdueTasks = m.user.assignedTasks.filter(
        (t) => t.dueDate && t.dueDate.getTime() < now,
      ).length;
      const blockedTasks = m.user.assignedTasks.filter(
        (t) => t.status === TaskStatus.BLOCKED,
      ).length;

      return {
        id: m.user.id,
        membershipId: m.id,
        name: m.user.name,
        email: m.user.email,
        avatarUrl: m.user.avatarUrl,
        jobTitle: m.user.jobTitle,
        isActive: m.user.isActive,
        role: m.role,
        status: m.status,
        joinedAt: m.joinedAt,
        workload: {
          openTasks,
          overdueTasks,
          blockedTasks,
        },
      };
    });
  }

  async listPendingInvitations(workspaceId: string) {
    return this.prisma.invitation.findMany({
      where: {
        workspaceId,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        expiresAt: true,
        createdAt: true,
        invitedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async inviteUser(actor: AuthContextUser, dto: InviteUserDto) {
    const email = dto.email.trim().toLowerCase();

    const existingMember = await this.prisma.workspaceMember.findFirst({
      where: {
        workspaceId: actor.workspaceId,
        user: { email },
        status: MembershipStatus.ACTIVE,
      },
    });
    if (existingMember) {
      throw new ConflictException('User is already an active member of this workspace.');
    }

    const rawToken = generateRandomToken(24);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invitation = await this.prisma.invitation.create({
      data: {
        workspaceId: actor.workspaceId,
        email,
        name: dto.name?.trim(),
        role: dto.role,
        tokenHash: sha256Hex(rawToken),
        invitedById: actor.id,
        expiresAt,
      },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'INVITATION',
      entityId: invitation.id,
      action: 'USER_INVITED',
      afterMetadata: { email, role: dto.role },
    });

    return {
      invitation: {
        id: invitation.id,
        email: invitation.email,
        name: invitation.name,
        role: invitation.role,
        expiresAt: invitation.expiresAt,
      },
      inviteToken: rawToken,
      inviteUrl: `/register?invite=${rawToken}`,
    };
  }

  async updateUserMembership(
    actor: AuthContextUser,
    targetUserId: string,
    dto: UpdateUserMembershipDto,
  ) {
    const membership = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: actor.workspaceId,
          userId: targetUserId,
        },
      },
      include: { user: true },
    });

    if (!membership) {
      throw new NotFoundException('Workspace member not found.');
    }

    // Prevent removing the last Admin in a workspace
    if (
      membership.role === WorkspaceRole.ADMIN &&
      ((dto.role && dto.role !== WorkspaceRole.ADMIN) ||
        dto.status === MembershipStatus.INACTIVE ||
        dto.isActive === false)
    ) {
      const adminCount = await this.prisma.workspaceMember.count({
        where: {
          workspaceId: actor.workspaceId,
          role: WorkspaceRole.ADMIN,
          status: MembershipStatus.ACTIVE,
          user: { isActive: true },
        },
      });
      if (adminCount <= 1) {
        throw new BadRequestException(
          'Cannot demote or deactivate the only active Admin in the workspace.',
        );
      }
    }

    const before = {
      role: membership.role,
      status: membership.status,
      isActive: membership.user.isActive,
      jobTitle: membership.user.jobTitle,
    };

    const result = await this.prisma.$transaction(async (tx) => {
      if (dto.isActive !== undefined || dto.jobTitle !== undefined) {
        await tx.user.update({
          where: { id: targetUserId },
          data: {
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
            ...(dto.jobTitle !== undefined ? { jobTitle: dto.jobTitle.trim() } : {}),
          },
        });
      }

      if (dto.isActive === false || dto.status === MembershipStatus.INACTIVE) {
        await tx.session.updateMany({
          where: { userId: targetUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      const updatedMembership = await tx.workspaceMember.update({
        where: { id: membership.id },
        data: {
          ...(dto.role ? { role: dto.role } : {}),
          ...(dto.status ? { status: dto.status } : {}),
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              avatarUrl: true,
              jobTitle: true,
              isActive: true,
            },
          },
        },
      });

      await this.activityLogs.record(
        {
          workspaceId: actor.workspaceId,
          actorId: actor.id,
          entityType: 'USER',
          entityId: targetUserId,
          action: 'USER_MEMBERSHIP_UPDATED',
          beforeMetadata: before,
          afterMetadata: {
            role: updatedMembership.role,
            status: updatedMembership.status,
            isActive: updatedMembership.user.isActive,
            jobTitle: updatedMembership.user.jobTitle,
          },
        },
        tx,
      );

      return updatedMembership;
    });

    return {
      id: result.user.id,
      membershipId: result.id,
      name: result.user.name,
      email: result.user.email,
      avatarUrl: result.user.avatarUrl,
      jobTitle: result.user.jobTitle,
      isActive: result.user.isActive,
      role: result.role,
      status: result.status,
      joinedAt: result.joinedAt,
    };
  }
}
