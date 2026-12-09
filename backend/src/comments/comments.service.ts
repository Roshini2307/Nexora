import { Injectable } from '@nestjs/common';
import { MembershipStatus, NotificationType } from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AuthContextUser } from '../common/decorators/current-user.decorator';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { TasksService } from '../tasks/tasks.service';
import { CreateCommentDto } from './dto/comments.dto';

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
  jobTitle: true,
};

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasksService: TasksService,
    private readonly projectsService: ProjectsService,
    private readonly activityLogs: ActivityLogsService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private async resolveMentions(
    workspaceId: string,
    body: string,
    explicitMentions?: string[],
  ): Promise<string[]> {
    const members = await this.prisma.workspaceMember.findMany({
      where: { workspaceId, status: MembershipStatus.ACTIVE },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    const mentioned = new Set<string>(
      (explicitMentions ?? []).filter((id) =>
        members.some((m) => m.userId === id),
      ),
    );

    const lowerBody = body.toLowerCase();
    for (const m of members) {
      const firstName = m.user.name.split(' ')[0]?.toLowerCase();
      const handle = m.user.email.split('@')[0]?.toLowerCase();
      if (
        (firstName && lowerBody.includes(`@${firstName}`)) ||
        (handle && lowerBody.includes(`@${handle}`))
      ) {
        mentioned.add(m.userId);
      }
    }

    return Array.from(mentioned);
  }

  async listTaskComments(user: AuthContextUser, taskId: string) {
    await this.tasksService.assertTaskViewAccess(user, taskId);
    return this.prisma.comment.findMany({
      where: { workspaceId: user.workspaceId, taskId },
      include: { author: { select: USER_SELECT } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createTaskComment(
    actor: AuthContextUser,
    taskId: string,
    dto: CreateCommentDto,
  ) {
    const task = await this.tasksService.assertTaskViewAccess(actor, taskId);
    const mentions = await this.resolveMentions(
      actor.workspaceId,
      dto.body,
      dto.mentions,
    );

    const comment = await this.prisma.comment.create({
      data: {
        workspaceId: actor.workspaceId,
        taskId,
        authorId: actor.id,
        body: dto.body.trim(),
        mentions,
      },
      include: { author: { select: USER_SELECT } },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'TASK',
      entityId: taskId,
      action: 'COMMENT_ADDED',
      afterMetadata: { commentId: comment.id, mentionsCount: mentions.length },
    });

    const notified = new Set<string>();
    for (const uid of mentions) {
      if (uid !== actor.id) {
        notified.add(uid);
        await this.notifications.createAndEmit({
          workspaceId: actor.workspaceId,
          recipientId: uid,
          type: NotificationType.MENTION,
          entityType: 'TASK',
          entityId: taskId,
          payload: {
            title: 'Mentioned in task comment',
            message: `${actor.name} mentioned you on "${task.title}".`,
            link: `/tasks/${taskId}`,
          },
        });
      }
    }

    for (const uid of [task.assignedToId, task.assignedById]) {
      if (uid && uid !== actor.id && !notified.has(uid)) {
        notified.add(uid);
        await this.notifications.createAndEmit({
          workspaceId: actor.workspaceId,
          recipientId: uid,
          type: NotificationType.COMMENT_ADDED,
          entityType: 'TASK',
          entityId: taskId,
          payload: {
            title: 'New comment on task',
            message: `${actor.name} commented on "${task.title}".`,
            link: `/tasks/${taskId}`,
          },
        });
      }
    }

    this.realtime.emitToWorkspace(actor.workspaceId, 'workspace:refresh', {
      entity: 'COMMENT',
      taskId,
    });

    return comment;
  }

  async listProjectComments(user: AuthContextUser, projectId: string) {
    await this.projectsService.assertProjectAccess(user, projectId);
    return this.prisma.comment.findMany({
      where: { workspaceId: user.workspaceId, projectId },
      include: { author: { select: USER_SELECT } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createProjectComment(
    actor: AuthContextUser,
    projectId: string,
    dto: CreateCommentDto,
  ) {
    const project = await this.projectsService.assertProjectAccess(actor, projectId);
    const mentions = await this.resolveMentions(
      actor.workspaceId,
      dto.body,
      dto.mentions,
    );

    const comment = await this.prisma.comment.create({
      data: {
        workspaceId: actor.workspaceId,
        projectId,
        authorId: actor.id,
        body: dto.body.trim(),
        mentions,
      },
      include: { author: { select: USER_SELECT } },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'PROJECT',
      entityId: projectId,
      action: 'COMMENT_ADDED',
      afterMetadata: { commentId: comment.id },
    });

    for (const uid of mentions) {
      if (uid !== actor.id) {
        await this.notifications.createAndEmit({
          workspaceId: actor.workspaceId,
          recipientId: uid,
          type: NotificationType.MENTION,
          entityType: 'PROJECT',
          entityId: projectId,
          payload: {
            title: 'Mentioned in project discussion',
            message: `${actor.name} mentioned you in "${project.name}".`,
            link: `/projects/${projectId}`,
          },
        });
      }
    }

    this.realtime.emitToWorkspace(actor.workspaceId, 'workspace:refresh', {
      entity: 'COMMENT',
      projectId,
    });

    return comment;
  }
}
