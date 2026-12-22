import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, WorkspaceRole } from '@prisma/client';
import { AuthContextUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';

export interface RecordActivityParams {
  workspaceId: string;
  actorId?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  beforeMetadata?: Record<string, unknown> | null;
  afterMetadata?: Record<string, unknown> | null;
}

@Injectable()
export class ActivityLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async record(
    params: RecordActivityParams,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? this.prisma;
    return client.activityLog.create({
      data: {
        workspaceId: params.workspaceId,
        actorId: params.actorId ?? null,
        entityType: params.entityType,
        entityId: params.entityId,
        action: params.action,
        beforeMetadata: (params.beforeMetadata as Prisma.InputJsonValue) ?? Prisma.DbNull,
        afterMetadata: (params.afterMetadata as Prisma.InputJsonValue) ?? Prisma.DbNull,
      },
    });
  }

  async listForUser(
    user: AuthContextUser,
    filters?: { entityType?: string; entityId?: string; limit?: number },
  ) {
    const isOrgAdmin = user.role === WorkspaceRole.ADMIN;

    if (!isOrgAdmin && filters?.entityType === 'TASK' && filters.entityId) {
      const task = await this.prisma.task.findFirst({
        where: { id: filters.entityId, workspaceId: user.workspaceId, archivedAt: null },
        include: { project: { include: { members: true } } },
      });
      if (!task) throw new NotFoundException('Task not found.');
      const permitted =
        task.assignedToId === user.id ||
        task.assignedById === user.id ||
        (task.project &&
          (task.project.managerId === user.id ||
            task.project.members.some((m) => m.userId === user.id)));
      if (!permitted) {
        throw new ForbiddenException('You do not have access to this task activity.');
      }
    } else if (!isOrgAdmin && filters?.entityType === 'PROJECT' && filters.entityId) {
      const project = await this.prisma.project.findFirst({
        where: { id: filters.entityId, workspaceId: user.workspaceId },
        include: { members: true },
      });
      if (!project) throw new NotFoundException('Project not found.');
      const permitted =
        project.managerId === user.id ||
        project.members.some((m) => m.userId === user.id);
      if (!permitted) {
        throw new ForbiddenException('You do not have access to this project activity.');
      }
    } else if (!isOrgAdmin && !filters?.entityId) {
      // Non-admin unfiltered queries only return logs acted by the user
      return this.prisma.activityLog.findMany({
        where: {
          workspaceId: user.workspaceId,
          actorId: user.id,
          ...(filters?.entityType ? { entityType: filters.entityType } : {}),
        },
        include: {
          actor: {
            select: { id: true, name: true, email: true, avatarUrl: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: Math.min(filters?.limit ?? 50, 200),
      });
    }

    return this.prisma.activityLog.findMany({
      where: {
        workspaceId: user.workspaceId,
        ...(filters?.entityType ? { entityType: filters.entityType } : {}),
        ...(filters?.entityId ? { entityId: filters.entityId } : {}),
      },
      include: {
        actor: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(filters?.limit ?? 50, 200),
    });
  }
}
