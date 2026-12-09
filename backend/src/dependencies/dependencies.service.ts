import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DependencyType } from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AuthContextUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { TasksService } from '../tasks/tasks.service';
import { CreateDependencyDto } from './dto/dependencies.dto';

@Injectable()
export class DependenciesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasksService: TasksService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  private async hasPath(startTaskId: string, targetTaskId: string): Promise<boolean> {
    const visited = new Set<string>();
    const queue = [startTaskId];
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current === targetTaskId) return true;
      if (visited.has(current)) continue;
      visited.add(current);

      const deps = await this.prisma.taskDependency.findMany({
        where: { taskId: current },
        select: { dependsOnTaskId: true },
      });
      for (const d of deps) {
        if (!visited.has(d.dependsOnTaskId)) {
          queue.push(d.dependsOnTaskId);
        }
      }
    }
    return false;
  }

  async addDependency(
    actor: AuthContextUser,
    taskId: string,
    dto: CreateDependencyDto,
  ) {
    if (taskId === dto.dependsOnTaskId) {
      throw new BadRequestException('A task cannot depend on itself.');
    }

    await this.tasksService.assertTaskViewAccess(actor, taskId);
    await this.tasksService.assertTaskViewAccess(actor, dto.dependsOnTaskId);

    const existing = await this.prisma.taskDependency.findUnique({
      where: {
        taskId_dependsOnTaskId: {
          taskId,
          dependsOnTaskId: dto.dependsOnTaskId,
        },
      },
    });
    if (existing) {
      throw new ConflictException('Dependency already exists.');
    }

    if (await this.hasPath(dto.dependsOnTaskId, taskId)) {
      throw new BadRequestException('Circular task dependency detected.');
    }

    const dep = await this.prisma.taskDependency.create({
      data: {
        taskId,
        dependsOnTaskId: dto.dependsOnTaskId,
        dependencyType: dto.dependencyType ?? DependencyType.BLOCKS,
      },
      include: {
        dependsOnTask: {
          select: { id: true, title: true, status: true, priority: true },
        },
      },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'TASK',
      entityId: taskId,
      action: 'DEPENDENCY_ADDED',
      afterMetadata: {
        dependsOnTaskId: dto.dependsOnTaskId,
        dependencyType: dep.dependencyType,
      },
    });

    return dep;
  }

  async removeDependency(actor: AuthContextUser, id: string) {
    const dep = await this.prisma.taskDependency.findFirst({
      where: { id, task: { workspaceId: actor.workspaceId } },
    });
    if (!dep) throw new NotFoundException('Dependency not found.');

    await this.prisma.taskDependency.delete({ where: { id } });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'TASK',
      entityId: dep.taskId,
      action: 'DEPENDENCY_REMOVED',
      beforeMetadata: { dependsOnTaskId: dep.dependsOnTaskId },
    });

    return { message: 'Dependency removed.' };
  }
}
