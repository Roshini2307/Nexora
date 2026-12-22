import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DependencyType,
  MembershipStatus,
  NotificationType,
  ProjectRole,
  TaskPriority,
  TaskStatus,
  TaskType,
  WorkspaceRole,
} from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AuthContextUser } from '../common/decorators/current-user.decorator';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  AssignTaskDto,
  CreateSubtaskDto,
  CreateTaskDto,
  UpdateSubtaskDto,
  UpdateTaskDto,
  UpdateTaskStatusDto,
} from './dto/tasks.dto';

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
  jobTitle: true,
};

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityLogs: ActivityLogsService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private async verifyWorkspaceMember(workspaceId: string, userId: string) {
    const member = await this.prisma.workspaceMember.findFirst({
      where: {
        workspaceId,
        userId,
        status: MembershipStatus.ACTIVE,
        user: { isActive: true },
      },
    });
    if (!member) {
      throw new BadRequestException(
        'Assignee must be an active member of this workspace.',
      );
    }
    return member;
  }

  async assertTaskViewAccess(user: AuthContextUser, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, workspaceId: user.workspaceId, archivedAt: null },
      include: {
        project: {
          include: { members: true },
        },
      },
    });

    if (!task) {
      throw new NotFoundException('Task not found.');
    }

    if (user.role === WorkspaceRole.ADMIN) return task;

    if (task.assignedToId === user.id || task.assignedById === user.id) {
      return task;
    }

    if (
      task.project &&
      (task.project.managerId === user.id ||
        task.project.members.some((m) => m.userId === user.id))
    ) {
      return task;
    }

    throw new ForbiddenException('You do not have permission to view this task.');
  }

  async assertTaskEditAccess(user: AuthContextUser, taskId: string) {
    const task = await this.assertTaskViewAccess(user, taskId);
    if (user.role === WorkspaceRole.ADMIN) return task;

    if (user.role === WorkspaceRole.MANAGER) {
      const canManageProject =
        task.project &&
        (task.project.managerId === user.id ||
          task.project.members.some(
            (m) => m.userId === user.id && m.projectRole !== ProjectRole.VIEWER,
          ));
      if (
        task.assignedById === user.id ||
        task.assignedToId === user.id ||
        canManageProject
      ) {
        return task;
      }
      throw new ForbiddenException(
        'Managers can only update tasks within their assigned projects or responsibilities.',
      );
    }

    if (task.assignedToId !== user.id) {
      throw new ForbiddenException(
        'Only assigned owners or managers can update this task.',
      );
    }

    if (task.project) {
      const membership = task.project.members.find((m) => m.userId === user.id);
      if (membership?.projectRole === ProjectRole.VIEWER) {
        throw new ForbiddenException(
          'Project viewers have read-only access to project tasks.',
        );
      }
    }

    return task;
  }

  async list(
    user: AuthContextUser,
    filters: {
      type?: TaskType;
      projectId?: string;
      milestoneId?: string;
      status?: TaskStatus;
      priority?: TaskPriority;
      assignedToId?: string;
      mine?: boolean;
      overdue?: boolean;
      search?: string;
      sortBy?: 'dueDate' | 'priority' | 'status' | 'progress' | 'updatedAt' | 'createdAt' | 'title';
      sortOrder?: 'asc' | 'desc';
      page?: number;
      limit?: number;
    },
  ) {
    const isAdmin = user.role === WorkspaceRole.ADMIN;

    const now = new Date();
    const sortBy = filters.sortBy ?? 'dueDate';
    const sortOrder = filters.sortOrder ?? 'asc';
    const take = filters.limit ? Math.min(Math.max(filters.limit, 1), 100) : undefined;
    const skip =
      filters.page && take ? Math.max(filters.page - 1, 0) * take : undefined;

    return this.prisma.task.findMany({
      where: {
        workspaceId: user.workspaceId,
        archivedAt: null,
        ...(filters.type ? { taskType: filters.type } : {}),
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
        ...(filters.milestoneId ? { milestoneId: filters.milestoneId } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.priority ? { priority: filters.priority } : {}),
        ...(filters.mine
          ? { assignedToId: user.id }
          : filters.assignedToId
            ? { assignedToId: filters.assignedToId }
            : {}),
        ...(filters.overdue
          ? {
              dueDate: { lt: now },
              status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
            }
          : {}),
        ...(filters.search
          ? {
              OR: [
                { title: { contains: filters.search, mode: 'insensitive' } },
                { description: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(!isAdmin
          ? {
              OR: [
                { assignedToId: user.id },
                { assignedById: user.id },
                {
                  project: {
                    OR: [
                      { managerId: user.id },
                      { members: { some: { userId: user.id } } },
                    ],
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        assignedBy: { select: USER_SELECT },
        assignedTo: { select: USER_SELECT },
        project: { select: { id: true, name: true, status: true } },
        milestone: { select: { id: true, name: true, status: true } },
        _count: {
          select: {
            subtasks: true,
            dailyUpdates: true,
            comments: true,
            attachments: true,
          },
        },
      },
      orderBy:
        sortBy === 'dueDate'
          ? [{ dueDate: sortOrder }, { updatedAt: 'desc' }]
          : [{ [sortBy]: sortOrder }],
      ...(take !== undefined ? { take } : {}),
      ...(skip !== undefined ? { skip } : {}),
    });
  }

  async create(actor: AuthContextUser, dto: CreateTaskDto) {
    const projectId = dto.projectId ?? null;
    const milestoneId = dto.milestoneId ?? null;

    if (!projectId && milestoneId) {
      throw new BadRequestException(
        'Independent tasks cannot be linked to a milestone.',
      );
    }

    const derivedType = projectId ? TaskType.PROJECT : TaskType.INDEPENDENT;
    if (dto.taskType && dto.taskType !== derivedType) {
      throw new BadRequestException(
        `taskType (${dto.taskType}) is inconsistent with projectId.`,
      );
    }

    if (projectId) {
      const project = await this.prisma.project.findFirst({
        where: { id: projectId, workspaceId: actor.workspaceId },
        include: { members: true },
      });
      if (!project) throw new NotFoundException('Target project not found.');
      if (actor.role === WorkspaceRole.MANAGER) {
        const member = project.members.find((m) => m.userId === actor.id);
        if (
          project.managerId !== actor.id &&
          member?.projectRole !== ProjectRole.OWNER &&
          member?.projectRole !== ProjectRole.EDITOR
        ) {
          throw new ForbiddenException(
            'Managers can only create tasks in projects assigned to their responsibility.',
          );
        }
      }
    }

    if (milestoneId && projectId) {
      const milestone = await this.prisma.milestone.findFirst({
        where: { id: milestoneId, projectId },
      });
      if (!milestone) {
        throw new BadRequestException(
          'Milestone must belong to the selected project.',
        );
      }
    }

    if (dto.assignedToId) {
      await this.verifyWorkspaceMember(actor.workspaceId, dto.assignedToId);
    }

    if (dto.startDate && dto.dueDate && new Date(dto.dueDate) < new Date(dto.startDate)) {
      throw new BadRequestException('Due date cannot precede start date.');
    }

    const initialStatus = dto.status ?? TaskStatus.TODO;
    const initialProgress =
      initialStatus === TaskStatus.DONE ? 100 : (dto.progress ?? 0);

    const created = await this.prisma.$transaction(async (tx) => {
      if (projectId && dto.assignedToId) {
        await tx.projectMember.upsert({
          where: {
            projectId_userId: { projectId, userId: dto.assignedToId },
          },
          create: {
            projectId,
            userId: dto.assignedToId,
            projectRole: ProjectRole.EDITOR,
          },
          update: {},
        });
      }

      const task = await tx.task.create({
        data: {
          workspaceId: actor.workspaceId,
          projectId,
          milestoneId,
          taskType: derivedType,
          title: dto.title.trim(),
          description: dto.description?.trim() ?? null,
          assignedById: actor.id,
          assignedToId: dto.assignedToId ?? null,
          status: initialStatus,
          priority: dto.priority ?? TaskPriority.MEDIUM,
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          progress: initialProgress,
        },
      });

      await this.activityLogs.record(
        {
          workspaceId: actor.workspaceId,
          actorId: actor.id,
          entityType: 'TASK',
          entityId: task.id,
          action: 'TASK_CREATED',
          afterMetadata: {
            title: task.title,
            taskType: task.taskType,
            projectId: task.projectId,
            assignedToId: task.assignedToId,
          },
        },
        tx,
      );

      return task;
    });

    if (created.assignedToId && created.assignedToId !== actor.id) {
      await this.notifications.createAndEmit({
        workspaceId: actor.workspaceId,
        recipientId: created.assignedToId,
        type: NotificationType.TASK_ASSIGNED,
        entityType: 'TASK',
        entityId: created.id,
        payload: {
          title:
            created.taskType === TaskType.PROJECT
              ? 'New project task assigned'
              : 'New independent task assigned',
          message: `${actor.name} assigned "${created.title}" to you.`,
          link: `/tasks/${created.id}`,
        },
      });
    }

    this.realtime.emitToWorkspace(actor.workspaceId, 'workspace:refresh', {
      entity: 'TASK',
      id: created.id,
    });

    return this.getById(actor, created.id);
  }

  async getById(user: AuthContextUser, id: string) {
    await this.assertTaskViewAccess(user, id);

    const task = await this.prisma.task.findFirst({
      where: { id, workspaceId: user.workspaceId, archivedAt: null },
      include: {
        assignedBy: { select: USER_SELECT },
        assignedTo: { select: USER_SELECT },
        project: { select: { id: true, name: true, status: true } },
        milestone: { select: { id: true, name: true, status: true } },
        subtasks: {
          include: { assignee: { select: USER_SELECT } },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
        dailyUpdates: {
          include: {
            author: { select: USER_SELECT },
            reviewedBy: { select: USER_SELECT },
          },
          orderBy: [{ updateDate: 'desc' }, { createdAt: 'desc' }],
        },
        comments: {
          include: { author: { select: USER_SELECT } },
          orderBy: { createdAt: 'asc' },
        },
        attachments: {
          include: { uploader: { select: USER_SELECT } },
          orderBy: { createdAt: 'desc' },
        },
        dependencies: {
          include: {
            dependsOnTask: {
              select: { id: true, title: true, status: true, priority: true },
            },
          },
        },
        dependents: {
          include: {
            task: {
              select: { id: true, title: true, status: true, priority: true },
            },
          },
        },
      },
    });

    if (!task) throw new NotFoundException('Task not found.');
    return task;
  }

  private async ensureNoBlockingDependencies(taskId: string, nextStatus: TaskStatus) {
    if (nextStatus !== TaskStatus.DONE) return;
    const blockers = await this.prisma.taskDependency.findMany({
      where: {
        taskId,
        dependencyType: DependencyType.BLOCKS,
        dependsOnTask: { status: { not: TaskStatus.DONE }, archivedAt: null },
      },
      include: { dependsOnTask: { select: { title: true } } },
    });
    if (blockers.length > 0) {
      throw new BadRequestException(
        `Cannot complete task while blocked by: ${blockers
          .map((b) => b.dependsOnTask.title)
          .join(', ')}`,
      );
    }
  }

  async update(actor: AuthContextUser, id: string, dto: UpdateTaskDto) {
    const existing = await this.assertTaskEditAccess(actor, id);
    const isPrivileged =
      actor.role === WorkspaceRole.ADMIN || actor.role === WorkspaceRole.MANAGER;

    // Employees can update status & progress, not reassign milestones or core specs
    if (
      !isPrivileged &&
      (dto.title !== undefined ||
        dto.description !== undefined ||
        dto.priority !== undefined ||
        dto.milestoneId !== undefined ||
        dto.startDate !== undefined ||
        dto.dueDate !== undefined)
    ) {
      throw new ForbiddenException(
        'Employees can update task status and progress; managers edit scope and dates.',
      );
    }

    if (dto.milestoneId !== undefined && dto.milestoneId !== null) {
      if (!existing.projectId) {
        throw new BadRequestException(
          'Independent tasks cannot be linked to a milestone.',
        );
      }
      const milestone = await this.prisma.milestone.findFirst({
        where: { id: dto.milestoneId, projectId: existing.projectId },
      });
      if (!milestone) {
        throw new BadRequestException(
          'Milestone must belong to the task project.',
        );
      }
    }

    if (dto.status) {
      await this.ensureNoBlockingDependencies(id, dto.status);
    }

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
      throw new BadRequestException('Due date cannot precede start date.');
    }

    const nextProgress =
      dto.status === TaskStatus.DONE
        ? 100
        : dto.progress !== undefined
          ? dto.progress
          : undefined;

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() ?? null }
          : {}),
        ...(dto.milestoneId !== undefined ? { milestoneId: dto.milestoneId } : {}),
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.priority ? { priority: dto.priority } : {}),
        ...(dto.startDate !== undefined
          ? { startDate: dto.startDate ? new Date(dto.startDate) : null }
          : {}),
        ...(dto.dueDate !== undefined
          ? { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }
          : {}),
        ...(nextProgress !== undefined ? { progress: nextProgress } : {}),
      },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'TASK',
      entityId: id,
      action: 'TASK_UPDATED',
      beforeMetadata: {
        status: existing.status,
        progress: existing.progress,
        priority: existing.priority,
      },
      afterMetadata: {
        status: updated.status,
        progress: updated.progress,
        priority: updated.priority,
      },
    });

    if (
      dto.status &&
      dto.status !== existing.status &&
      existing.assignedById !== actor.id
    ) {
      await this.notifications.createAndEmit({
        workspaceId: actor.workspaceId,
        recipientId: existing.assignedById,
        type: NotificationType.TASK_STATUS_CHANGED,
        entityType: 'TASK',
        entityId: id,
        payload: {
          title: 'Task status updated',
          message: `${actor.name} moved "${existing.title}" to ${dto.status}.`,
          link: `/tasks/${id}`,
        },
      });
    }

    this.realtime.emitToWorkspace(actor.workspaceId, 'workspace:refresh', {
      entity: 'TASK',
      id,
    });

    return this.getById(actor, id);
  }

  async assign(actor: AuthContextUser, id: string, dto: AssignTaskDto) {
    const existing = await this.assertTaskEditAccess(actor, id);

    if (dto.assignedToId) {
      await this.verifyWorkspaceMember(actor.workspaceId, dto.assignedToId);
    }

    await this.prisma.$transaction(async (tx) => {
      if (existing.projectId && dto.assignedToId) {
        await tx.projectMember.upsert({
          where: {
            projectId_userId: {
              projectId: existing.projectId,
              userId: dto.assignedToId,
            },
          },
          create: {
            projectId: existing.projectId,
            userId: dto.assignedToId,
            projectRole: ProjectRole.EDITOR,
          },
          update: {},
        });
      }

      await tx.task.update({
        where: { id },
        data: { assignedToId: dto.assignedToId ?? null },
      });

      await this.activityLogs.record(
        {
          workspaceId: actor.workspaceId,
          actorId: actor.id,
          entityType: 'TASK',
          entityId: id,
          action: 'TASK_REASSIGNED',
          beforeMetadata: { assignedToId: existing.assignedToId },
          afterMetadata: { assignedToId: dto.assignedToId ?? null },
        },
        tx,
      );
    });

    if (dto.assignedToId && dto.assignedToId !== actor.id) {
      await this.notifications.createAndEmit({
        workspaceId: actor.workspaceId,
        recipientId: dto.assignedToId,
        type: NotificationType.TASK_ASSIGNED,
        entityType: 'TASK',
        entityId: id,
        payload: {
          title: 'Task assigned to you',
          message: `${actor.name} assigned "${existing.title}" to you.`,
          link: `/tasks/${id}`,
        },
      });
    }

    this.realtime.emitToWorkspace(actor.workspaceId, 'workspace:refresh', {
      entity: 'TASK',
      id,
    });

    return this.getById(actor, id);
  }

  async updateStatus(
    actor: AuthContextUser,
    id: string,
    dto: UpdateTaskStatusDto,
  ) {
    return this.update(actor, id, {
      status: dto.status,
      progress: dto.progress,
    });
  }

  async archive(actor: AuthContextUser, id: string) {
    const existing = await this.assertTaskEditAccess(actor, id);
    await this.prisma.task.update({
      where: { id },
      data: { archivedAt: new Date() },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'TASK',
      entityId: id,
      action: 'TASK_ARCHIVED',
      beforeMetadata: { title: existing.title },
    });

    this.realtime.emitToWorkspace(actor.workspaceId, 'workspace:refresh', {
      entity: 'TASK',
      id,
    });

    return { message: 'Task archived.' };
  }

  async addSubtask(
    actor: AuthContextUser,
    taskId: string,
    dto: CreateSubtaskDto,
  ) {
    await this.assertTaskEditAccess(actor, taskId);
    if (dto.assigneeId) {
      await this.verifyWorkspaceMember(actor.workspaceId, dto.assigneeId);
    }

    const maxOrder = await this.prisma.subtask.aggregate({
      where: { parentTaskId: taskId },
      _max: { sortOrder: true },
    });

    const subtask = await this.prisma.subtask.create({
      data: {
        parentTaskId: taskId,
        title: dto.title.trim(),
        assigneeId: dto.assigneeId ?? null,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        sortOrder: (maxOrder._max.sortOrder ?? 0) + 1,
      },
      include: { assignee: { select: USER_SELECT } },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'SUBTASK',
      entityId: subtask.id,
      action: 'SUBTASK_CREATED',
      afterMetadata: { parentTaskId: taskId, title: subtask.title },
    });

    return subtask;
  }

  async updateSubtask(
    actor: AuthContextUser,
    subtaskId: string,
    dto: UpdateSubtaskDto,
  ) {
    const subtask = await this.prisma.subtask.findFirst({
      where: {
        id: subtaskId,
        parentTask: { workspaceId: actor.workspaceId },
      },
    });
    if (!subtask) throw new NotFoundException('Subtask not found.');

    await this.assertTaskEditAccess(actor, subtask.parentTaskId);

    return this.prisma.subtask.update({
      where: { id: subtaskId },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.assigneeId !== undefined ? { assigneeId: dto.assigneeId } : {}),
        ...(dto.dueDate !== undefined
          ? { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }
          : {}),
      },
      include: { assignee: { select: USER_SELECT } },
    });
  }

  async deleteSubtask(actor: AuthContextUser, subtaskId: string) {
    const subtask = await this.prisma.subtask.findFirst({
      where: {
        id: subtaskId,
        parentTask: { workspaceId: actor.workspaceId },
      },
    });
    if (!subtask) throw new NotFoundException('Subtask not found.');

    await this.assertTaskEditAccess(actor, subtask.parentTaskId);
    await this.prisma.subtask.delete({ where: { id: subtaskId } });
    return { message: 'Subtask deleted.' };
  }
}
