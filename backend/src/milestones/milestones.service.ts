import { Injectable, NotFoundException } from '@nestjs/common';
import { TaskStatus } from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AuthContextUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { CreateMilestoneDto, UpdateMilestoneDto } from './dto/milestones.dto';

@Injectable()
export class MilestonesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projectsService: ProjectsService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  async listByProject(user: AuthContextUser, projectId: string) {
    await this.projectsService.assertProjectAccess(user, projectId);

    const milestones = await this.prisma.milestone.findMany({
      where: { projectId },
      include: {
        tasks: {
          where: { archivedAt: null },
          select: { id: true, status: true, progress: true },
        },
      },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
    });

    return milestones.map((m) => {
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
      const { tasks: _tasks, ...rest } = m;
      return {
        ...rest,
        totalTasks,
        completedTasks,
        computedProgress,
      };
    });
  }

  async create(
    actor: AuthContextUser,
    projectId: string,
    dto: CreateMilestoneDto,
  ) {
    await this.projectsService.assertProjectManageAccess(actor, projectId);

    const milestone = await this.prisma.milestone.create({
      data: {
        projectId,
        name: dto.name.trim(),
        description: dto.description?.trim() ?? null,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        status: dto.status,
      },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'MILESTONE',
      entityId: milestone.id,
      action: 'MILESTONE_CREATED',
      afterMetadata: { projectId, name: milestone.name },
    });

    return {
      ...milestone,
      totalTasks: 0,
      completedTasks: 0,
      computedProgress: 0,
    };
  }

  async update(
    actor: AuthContextUser,
    id: string,
    dto: UpdateMilestoneDto,
  ) {
    const milestone = await this.prisma.milestone.findFirst({
      where: { id, project: { workspaceId: actor.workspaceId } },
    });
    if (!milestone) throw new NotFoundException('Milestone not found.');
    await this.projectsService.assertProjectManageAccess(actor, milestone.projectId);

    const updated = await this.prisma.milestone.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() ?? null }
          : {}),
        ...(dto.startDate !== undefined
          ? { startDate: dto.startDate ? new Date(dto.startDate) : null }
          : {}),
        ...(dto.dueDate !== undefined
          ? { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }
          : {}),
        ...(dto.status ? { status: dto.status } : {}),
      },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'MILESTONE',
      entityId: id,
      action: 'MILESTONE_UPDATED',
      afterMetadata: { name: updated.name, status: updated.status },
    });

    return updated;
  }

  async delete(actor: AuthContextUser, id: string) {
    const milestone = await this.prisma.milestone.findFirst({
      where: { id, project: { workspaceId: actor.workspaceId } },
    });
    if (!milestone) throw new NotFoundException('Milestone not found.');
    await this.projectsService.assertProjectManageAccess(actor, milestone.projectId);

    await this.prisma.milestone.delete({ where: { id } });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'MILESTONE',
      entityId: id,
      action: 'MILESTONE_DELETED',
      beforeMetadata: { name: milestone.name },
    });

    return { message: 'Milestone deleted.' };
  }
}
