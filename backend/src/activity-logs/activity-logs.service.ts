import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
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

  async list(
    workspaceId: string,
    filters?: { entityType?: string; entityId?: string; limit?: number },
  ) {
    return this.prisma.activityLog.findMany({
      where: {
        workspaceId,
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
