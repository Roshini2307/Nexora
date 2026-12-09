import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AuthContextUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { UpdateWorkspaceDto } from './dto/workspaces.dto';

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  async getCurrent(workspaceId: string) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: {
        id: true,
        name: true,
        slug: true,
        settings: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!workspace) throw new NotFoundException('Workspace not found.');
    return workspace;
  }

  async updateCurrent(actor: AuthContextUser, dto: UpdateWorkspaceDto) {
    const existing = await this.getCurrent(actor.workspaceId);
    const mergedSettings = dto.settings
      ? {
          ...((existing.settings as Record<string, unknown>) ?? {}),
          ...dto.settings,
        }
      : undefined;

    const updated = await this.prisma.workspace.update({
      where: { id: actor.workspaceId },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(mergedSettings
          ? { settings: mergedSettings as Prisma.InputJsonValue }
          : {}),
      },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'WORKSPACE',
      entityId: actor.workspaceId,
      action: 'WORKSPACE_UPDATED',
      beforeMetadata: { name: existing.name },
      afterMetadata: { name: updated.name },
    });

    return updated;
  }

  async getCurrentMembers(workspaceId: string) {
    return this.usersService.listWorkspaceUsers(workspaceId);
  }
}
