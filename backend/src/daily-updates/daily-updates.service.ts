import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DailyUpdateReviewStatus,
  NotificationType,
  TaskStatus,
} from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AuthContextUser } from '../common/decorators/current-user.decorator';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { TasksService } from '../tasks/tasks.service';
import {
  CreateDailyUpdateDto,
  ReviewDailyUpdateDto,
} from './dto/daily-updates.dto';

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
  jobTitle: true,
};

@Injectable()
export class DailyUpdatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasksService: TasksService,
    private readonly activityLogs: ActivityLogsService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async listByTask(user: AuthContextUser, taskId: string) {
    await this.tasksService.assertTaskViewAccess(user, taskId);

    return this.prisma.dailyWorkUpdate.findMany({
      where: { workspaceId: user.workspaceId, taskId },
      include: {
        author: { select: USER_SELECT },
        reviewedBy: { select: USER_SELECT },
      },
      orderBy: [{ updateDate: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createForTask(
    actor: AuthContextUser,
    taskId: string,
    dto: CreateDailyUpdateDto,
  ) {
    const task = await this.tasksService.assertTaskEditAccess(actor, taskId);
    const updateDate = dto.updateDate ? new Date(dto.updateDate) : new Date();

    const derivedStatus =
      dto.nextStatus ??
      (dto.progress === 100
        ? TaskStatus.IN_REVIEW
        : dto.blockers?.trim()
          ? TaskStatus.BLOCKED
          : task.status === TaskStatus.TODO
            ? TaskStatus.IN_PROGRESS
            : task.status);

    const created = await this.prisma.$transaction(async (tx) => {
      const update = await tx.dailyWorkUpdate.create({
        data: {
          workspaceId: actor.workspaceId,
          taskId,
          authorId: actor.id,
          updateDate,
          progress: dto.progress,
          workCompleted: dto.workCompleted.trim(),
          remainingWork: dto.remainingWork.trim(),
          blockers: dto.blockers?.trim() || null,
        },
        include: {
          author: { select: USER_SELECT },
          reviewedBy: { select: USER_SELECT },
        },
      });

      await tx.task.update({
        where: { id: taskId },
        data: {
          progress: dto.progress,
          status: derivedStatus,
        },
      });

      await this.activityLogs.record(
        {
          workspaceId: actor.workspaceId,
          actorId: actor.id,
          entityType: 'TASK',
          entityId: taskId,
          action: 'DAILY_UPDATE_SUBMITTED',
          beforeMetadata: { progress: task.progress, status: task.status },
          afterMetadata: {
            updateId: update.id,
            progress: dto.progress,
            status: derivedStatus,
            hasBlockers: Boolean(dto.blockers?.trim()),
          },
        },
        tx,
      );

      return update;
    });

    const recipientIds = new Set<string>();
    if (task.assignedById && task.assignedById !== actor.id) {
      recipientIds.add(task.assignedById);
    }
    if (task.project?.managerId && task.project.managerId !== actor.id) {
      recipientIds.add(task.project.managerId);
    }

    for (const recipientId of recipientIds) {
      await this.notifications.createAndEmit({
        workspaceId: actor.workspaceId,
        recipientId,
        type: NotificationType.DAILY_UPDATE_SUBMITTED,
        entityType: 'TASK',
        entityId: taskId,
        payload: {
          title: 'Daily work update submitted',
          message: `${actor.name} logged ${dto.progress}% progress on "${task.title}".`,
          link: `/tasks/${taskId}`,
        },
      });
    }

    this.realtime.emitToWorkspace(actor.workspaceId, 'workspace:refresh', {
      entity: 'DAILY_UPDATE',
      taskId,
    });

    return created;
  }

  async correctUpdate(
    actor: AuthContextUser,
    updateId: string,
    dto: CreateDailyUpdateDto,
  ) {
    const original = await this.prisma.dailyWorkUpdate.findFirst({
      where: { id: updateId, workspaceId: actor.workspaceId },
    });
    if (!original) throw new NotFoundException('Daily work update not found.');

    const task = await this.tasksService.assertTaskEditAccess(actor, original.taskId);

    const correction = await this.prisma.$transaction(async (tx) => {
      const record = await tx.dailyWorkUpdate.create({
        data: {
          workspaceId: actor.workspaceId,
          taskId: original.taskId,
          authorId: actor.id,
          updateDate: dto.updateDate ? new Date(dto.updateDate) : original.updateDate,
          progress: dto.progress,
          workCompleted: dto.workCompleted.trim(),
          remainingWork: dto.remainingWork.trim(),
          blockers: dto.blockers?.trim() || null,
          correctionOfId: original.id,
        },
        include: {
          author: { select: USER_SELECT },
          reviewedBy: { select: USER_SELECT },
        },
      });

      await tx.task.update({
        where: { id: original.taskId },
        data: {
          progress: dto.progress,
          ...(dto.nextStatus ? { status: dto.nextStatus } : {}),
        },
      });

      await this.activityLogs.record(
        {
          workspaceId: actor.workspaceId,
          actorId: actor.id,
          entityType: 'DAILY_UPDATE',
          entityId: record.id,
          action: 'DAILY_UPDATE_CORRECTED',
          beforeMetadata: {
            originalId: original.id,
            progress: original.progress,
          },
          afterMetadata: {
            progress: dto.progress,
            status: dto.nextStatus ?? task.status,
          },
        },
        tx,
      );

      return record;
    });

    this.realtime.emitToWorkspace(actor.workspaceId, 'workspace:refresh', {
      entity: 'DAILY_UPDATE',
      taskId: original.taskId,
    });

    return correction;
  }

  async reviewUpdate(
    reviewer: AuthContextUser,
    updateId: string,
    dto: ReviewDailyUpdateDto,
  ) {
    if (dto.reviewStatus === DailyUpdateReviewStatus.PENDING) {
      throw new BadRequestException(
        'Review status must be ACKNOWLEDGED or CLARIFICATION_REQUESTED.',
      );
    }

    const existing = await this.prisma.dailyWorkUpdate.findFirst({
      where: { id: updateId, workspaceId: reviewer.workspaceId },
      include: { task: { select: { id: true, title: true } } },
    });
    if (!existing) throw new NotFoundException('Daily work update not found.');

    await this.tasksService.assertTaskEditAccess(reviewer, existing.taskId);

    const updated = await this.prisma.dailyWorkUpdate.update({
      where: { id: updateId },
      data: {
        reviewStatus: dto.reviewStatus,
        reviewedById: reviewer.id,
        reviewedAt: new Date(),
        reviewNote: dto.reviewNote?.trim() || null,
      },
      include: {
        author: { select: USER_SELECT },
        reviewedBy: { select: USER_SELECT },
      },
    });

    await this.activityLogs.record({
      workspaceId: reviewer.workspaceId,
      actorId: reviewer.id,
      entityType: 'DAILY_UPDATE',
      entityId: updateId,
      action:
        dto.reviewStatus === DailyUpdateReviewStatus.ACKNOWLEDGED
          ? 'DAILY_UPDATE_ACKNOWLEDGED'
          : 'CLARIFICATION_REQUESTED',
      afterMetadata: {
        taskId: existing.taskId,
        reviewStatus: dto.reviewStatus,
        reviewNote: dto.reviewNote?.trim() || null,
      },
    });

    if (existing.authorId !== reviewer.id) {
      const isClarification =
        dto.reviewStatus === DailyUpdateReviewStatus.CLARIFICATION_REQUESTED;
      await this.notifications.createAndEmit({
        workspaceId: reviewer.workspaceId,
        recipientId: existing.authorId,
        type: isClarification
          ? NotificationType.CLARIFICATION_REQUESTED
          : NotificationType.UPDATE_ACKNOWLEDGED,
        entityType: 'TASK',
        entityId: existing.taskId,
        payload: {
          title: isClarification
            ? 'Clarification requested on daily update'
            : 'Daily update acknowledged',
          message: `${reviewer.name} ${
            isClarification ? 'requested clarification' : 'acknowledged your update'
          } on "${existing.task.title}".`,
          link: `/tasks/${existing.taskId}`,
        },
      });
    }

    this.realtime.emitToWorkspace(reviewer.workspaceId, 'workspace:refresh', {
      entity: 'DAILY_UPDATE',
      taskId: existing.taskId,
    });

    return updated;
  }
}
