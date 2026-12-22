import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MembershipStatus,
  NotificationType,
  ProjectRole,
  ProjectStatus,
  TaskStatus,
  WorkspaceRole,
} from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AuthContextUser } from '../common/decorators/current-user.decorator';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  AddProjectMemberDto,
  CreateProjectDto,
  UpdateProjectDto,
} from './dto/projects.dto';

export type ProjectHealth = 'ON_TRACK' | 'AT_RISK' | 'OFF_TRACK';

export function computeProjectMetrics(
  project: { status: ProjectStatus; dueDate: Date | null; progress: number },
  tasks: Array<{ status: TaskStatus; dueDate: Date | null; progress: number }>,
) {
  const now = Date.now();
  const activeTasks = tasks.filter((t) => t.status !== TaskStatus.CANCELLED);
  const totalTasks = activeTasks.length;
  const completedTasks = activeTasks.filter((t) => t.status === TaskStatus.DONE).length;
  const overdueTasks = activeTasks.filter(
    (t) =>
      t.dueDate &&
      t.dueDate.getTime() < now &&
      t.status !== TaskStatus.DONE,
  ).length;
  const blockedTasks = activeTasks.filter(
    (t) => t.status === TaskStatus.BLOCKED,
  ).length;

  const computedProgress =
    totalTasks > 0
      ? Math.round(
          activeTasks.reduce((acc, t) => acc + t.progress, 0) / totalTasks,
        )
      : project.progress;

  let health: ProjectHealth = 'ON_TRACK';
  const projectPastDue =
    project.dueDate &&
    project.dueDate.getTime() < now &&
    project.status !== ProjectStatus.COMPLETED &&
    project.status !== ProjectStatus.ARCHIVED;

  if (
    projectPastDue ||
    (totalTasks > 0 && (overdueTasks + blockedTasks) / totalTasks > 0.3)
  ) {
    health = 'OFF_TRACK';
  } else if (overdueTasks > 0 || blockedTasks > 0) {
    health = 'AT_RISK';
  }

  return {
    health,
    stats: {
      totalTasks,
      completedTasks,
      overdueTasks,
      blockedTasks,
      computedProgress,
    },
  };
}

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityLogs: ActivityLogsService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private async ensureWorkspaceUsers(workspaceId: string, userIds: string[]) {
    if (userIds.length === 0) return;
    const count = await this.prisma.workspaceMember.count({
      where: {
        workspaceId,
        userId: { in: userIds },
        status: MembershipStatus.ACTIVE,
      },
    });
    if (count !== new Set(userIds).size) {
      throw new BadRequestException(
        'One or more specified users are not active members of this workspace.',
      );
    }
  }

  async list(
    user: AuthContextUser,
    filters?: {
      status?: ProjectStatus;
      search?: string;
      includeArchived?: boolean;
      sortBy?: 'name' | 'dueDate' | 'updatedAt' | 'createdAt';
      sortOrder?: 'asc' | 'desc';
      page?: number;
      limit?: number;
    },
  ) {
    const isAdmin = user.role === WorkspaceRole.ADMIN;
    const sortBy = filters?.sortBy ?? 'updatedAt';
    const sortOrder = filters?.sortOrder ?? 'desc';
    const take = filters?.limit ? Math.min(Math.max(filters.limit, 1), 100) : undefined;
    const skip =
      filters?.page && take ? Math.max(filters.page - 1, 0) * take : undefined;

    const projects = await this.prisma.project.findMany({
      where: {
        workspaceId: user.workspaceId,
        ...(filters?.status
          ? { status: filters.status }
          : filters?.includeArchived
            ? {}
            : { status: { not: ProjectStatus.ARCHIVED }, archivedAt: null }),
        ...(filters?.search
          ? {
              OR: [
                { name: { contains: filters.search, mode: 'insensitive' } },
                { description: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(!isAdmin
          ? {
              OR: [
                { managerId: user.id },
                { members: { some: { userId: user.id } } },
                { tasks: { some: { assignedToId: user.id, archivedAt: null } } },
              ],
            }
          : {}),
      },
      include: {
        manager: {
          select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true },
        },
        tasks: {
          where: { archivedAt: null },
          select: { status: true, dueDate: true, progress: true },
        },
        _count: {
          select: { tasks: true, milestones: true, members: true },
        },
      },
      orderBy: [{ [sortBy]: sortOrder }],
      ...(take !== undefined ? { take } : {}),
      ...(skip !== undefined ? { skip } : {}),
    });

    return projects.map((p) => {
      const { health, stats } = computeProjectMetrics(p, p.tasks);
      const { tasks: _tasks, ...rest } = p;
      return {
        ...rest,
        progress: stats.computedProgress,
        health,
        stats,
      };
    });
  }

  async create(actor: AuthContextUser, dto: CreateProjectDto) {
    const managerId = dto.managerId ?? actor.id;
    const memberIds = Array.from(new Set([...(dto.memberIds ?? []), managerId]));
    await this.ensureWorkspaceUsers(actor.workspaceId, memberIds);

    if (dto.startDate && dto.dueDate && new Date(dto.dueDate) < new Date(dto.startDate)) {
      throw new BadRequestException('Project due date cannot precede start date.');
    }

    const project = await this.prisma.$transaction(async (tx) => {
      const created = await tx.project.create({
        data: {
          workspaceId: actor.workspaceId,
          name: dto.name.trim(),
          description: dto.description?.trim() ?? null,
          managerId,
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          status: dto.status ?? ProjectStatus.ACTIVE,
        },
      });

      await tx.projectMember.createMany({
        data: memberIds.map((uid) => ({
          projectId: created.id,
          userId: uid,
          projectRole: uid === managerId ? ProjectRole.OWNER : ProjectRole.EDITOR,
        })),
      });

      await this.activityLogs.record(
        {
          workspaceId: actor.workspaceId,
          actorId: actor.id,
          entityType: 'PROJECT',
          entityId: created.id,
          action: 'PROJECT_CREATED',
          afterMetadata: { name: created.name, managerId, status: created.status },
        },
        tx,
      );

      return created;
    });

    for (const uid of memberIds) {
      if (uid !== actor.id) {
        await this.notifications.createAndEmit({
          workspaceId: actor.workspaceId,
          recipientId: uid,
          type: NotificationType.PROJECT_MEMBER_ADDED,
          entityType: 'PROJECT',
          entityId: project.id,
          payload: {
            title: 'Added to project',
            message: `${actor.name} added you to project "${project.name}".`,
            link: `/projects/${project.id}`,
          },
        });
      }
    }

    this.realtime.emitToWorkspace(actor.workspaceId, 'workspace:refresh', {
      entity: 'PROJECT',
      id: project.id,
    });

    return this.getById(actor, project.id);
  }

  async assertProjectAccess(user: AuthContextUser, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, workspaceId: user.workspaceId },
      include: {
        members: true,
      },
    });
    if (!project) {
      throw new NotFoundException('Project not found.');
    }

    if (user.role !== WorkspaceRole.ADMIN) {
      const isMember =
        project.managerId === user.id ||
        project.members.some((m) => m.userId === user.id);
      if (!isMember) {
        const hasTask = await this.prisma.task.count({
          where: {
            projectId,
            workspaceId: user.workspaceId,
            assignedToId: user.id,
            archivedAt: null,
          },
        });
        if (hasTask === 0) {
          throw new ForbiddenException('You do not have access to this project.');
        }
      }
    }

    return project;
  }

  async assertProjectManageAccess(user: AuthContextUser, projectId: string) {
    const project = await this.assertProjectAccess(user, projectId);
    if (user.role === WorkspaceRole.ADMIN) return project;
    if (user.role === WorkspaceRole.MANAGER) {
      const member = project.members.find((m) => m.userId === user.id);
      if (
        project.managerId === user.id ||
        member?.projectRole === ProjectRole.OWNER ||
        member?.projectRole === ProjectRole.EDITOR
      ) {
        return project;
      }
    }
    throw new ForbiddenException(
      'You can only manage projects assigned to your responsibility.',
    );
  }

  async getById(user: AuthContextUser, id: string) {
    await this.assertProjectAccess(user, id);

    const project = await this.prisma.project.findFirst({
      where: { id, workspaceId: user.workspaceId },
      include: {
        manager: {
          select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true },
        },
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true },
            },
          },
          orderBy: { addedAt: 'asc' },
        },
        milestones: {
          include: {
            tasks: {
              where: { archivedAt: null },
              select: { id: true, status: true, progress: true },
            },
          },
          orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
        },
        tasks: {
          where: { archivedAt: null },
          select: { status: true, dueDate: true, progress: true },
        },
        attachments: {
          include: {
            uploader: {
              select: { id: true, name: true, email: true, avatarUrl: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!project) throw new NotFoundException('Project not found.');

    const { health, stats } = computeProjectMetrics(project, project.tasks);
    const milestones = project.milestones.map((m) => {
      const activeTasks = m.tasks.filter((t) => t.status !== TaskStatus.CANCELLED);
      const totalTasks = activeTasks.length;
      const completedTasks = activeTasks.filter(
        (t) => t.status === TaskStatus.DONE,
      ).length;
      const computedProgress =
        totalTasks > 0
          ? Math.round(
              activeTasks.reduce((acc, t) => acc + t.progress, 0) / totalTasks,
            )
          : 0;
      const { tasks: _mt, ...rest } = m;
      return {
        ...rest,
        totalTasks,
        completedTasks,
        computedProgress,
      };
    });

    const { tasks: _pt, ...restProject } = project;
    return {
      ...restProject,
      progress: stats.computedProgress,
      health,
      stats,
      milestones,
    };
  }

  async update(actor: AuthContextUser, id: string, dto: UpdateProjectDto) {
    const existing = await this.assertProjectManageAccess(actor, id);

    const nextStart =
      dto.startDate !== undefined
        ? dto.startDate
          ? new Date(dto.startDate)
          : null
        : existing.startDate;
    const nextDue =
      dto.dueDate !== undefined
        ? dto.dueDate
          ? new Date(dto.dueDate)
          : null
        : existing.dueDate;
    if (nextStart && nextDue && nextDue < nextStart) {
      throw new BadRequestException('Project due date cannot precede start date.');
    }

    if (dto.managerId) {
      await this.ensureWorkspaceUsers(actor.workspaceId, [dto.managerId]);
    }

    const updated = await this.prisma.project.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() ?? null }
          : {}),
        ...(dto.managerId ? { managerId: dto.managerId } : {}),
        ...(dto.startDate !== undefined
          ? { startDate: dto.startDate ? new Date(dto.startDate) : null }
          : {}),
        ...(dto.dueDate !== undefined
          ? { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }
          : {}),
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.progress !== undefined ? { progress: dto.progress } : {}),
      },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'PROJECT',
      entityId: id,
      action: 'PROJECT_UPDATED',
      beforeMetadata: { name: existing.name, status: existing.status },
      afterMetadata: { name: updated.name, status: updated.status },
    });

    this.realtime.emitToWorkspace(actor.workspaceId, 'workspace:refresh', {
      entity: 'PROJECT',
      id,
    });

    return this.getById(actor, id);
  }

  async archive(actor: AuthContextUser, id: string) {
    await this.assertProjectManageAccess(actor, id);

    await this.prisma.project.update({
      where: { id },
      data: { status: ProjectStatus.ARCHIVED, archivedAt: new Date() },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'PROJECT',
      entityId: id,
      action: 'PROJECT_ARCHIVED',
    });

    return { message: 'Project archived.' };
  }

  async addMember(
    actor: AuthContextUser,
    projectId: string,
    dto: AddProjectMemberDto,
  ) {
    const project = await this.assertProjectManageAccess(actor, projectId);

    await this.ensureWorkspaceUsers(actor.workspaceId, [dto.userId]);

    const member = await this.prisma.projectMember.upsert({
      where: {
        projectId_userId: { projectId, userId: dto.userId },
      },
      create: {
        projectId,
        userId: dto.userId,
        projectRole: dto.projectRole ?? ProjectRole.EDITOR,
      },
      update: {
        projectRole: dto.projectRole ?? ProjectRole.EDITOR,
      },
      include: {
        user: {
          select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true },
        },
      },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'PROJECT',
      entityId: projectId,
      action: 'PROJECT_MEMBER_UPSERTED',
      afterMetadata: { userId: dto.userId, projectRole: member.projectRole },
    });

    if (dto.userId !== actor.id) {
      await this.notifications.createAndEmit({
        workspaceId: actor.workspaceId,
        recipientId: dto.userId,
        type: NotificationType.PROJECT_MEMBER_ADDED,
        entityType: 'PROJECT',
        entityId: projectId,
        payload: {
          title: 'Added to project',
          message: `${actor.name} added you to "${project.name}" (${member.projectRole}).`,
          link: `/projects/${projectId}`,
        },
      });
    }

    return member;
  }

  async removeMember(actor: AuthContextUser, projectId: string, userId: string) {
    const project = await this.assertProjectManageAccess(actor, projectId);
    if (project.managerId === userId) {
      throw new BadRequestException('Cannot remove the project manager.');
    }

    await this.prisma.projectMember.deleteMany({
      where: { projectId, userId },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'PROJECT',
      entityId: projectId,
      action: 'PROJECT_MEMBER_REMOVED',
      afterMetadata: { userId },
    });

    return { message: 'Member removed from project.' };
  }
}
