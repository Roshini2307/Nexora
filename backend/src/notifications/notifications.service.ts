import { Injectable, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

export interface CreateNotificationParams {
  workspaceId: string;
  recipientId: string;
  type: NotificationType;
  entityType: string;
  entityId: string;
  payload: {
    title: string;
    message: string;
    link?: string;
  };
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async createAndEmit(
    params: CreateNotificationParams,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? this.prisma;
    const notification = await client.notification.create({
      data: {
        workspaceId: params.workspaceId,
        recipientId: params.recipientId,
        type: params.type,
        entityType: params.entityType,
        entityId: params.entityId,
        payload: params.payload as Prisma.InputJsonValue,
      },
    });

    if (!tx) {
      this.realtime.emitToUser(params.recipientId, 'notification:new', notification);
    }

    return notification;
  }

  emitAfterCommit(recipientId: string, notification: unknown): void {
    this.realtime.emitToUser(recipientId, 'notification:new', notification);
  }

  async listForUser(workspaceId: string, userId: string) {
    return this.prisma.notification.findMany({
      where: { workspaceId, recipientId: userId },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
  }

  async markRead(workspaceId: string, userId: string, id: string) {
    const existing = await this.prisma.notification.findFirst({
      where: { id, workspaceId, recipientId: userId },
    });
    if (!existing) throw new NotFoundException('Notification not found.');

    return this.prisma.notification.update({
      where: { id },
      data: { readAt: existing.readAt ?? new Date() },
    });
  }

  async markAllRead(workspaceId: string, userId: string) {
    await this.prisma.notification.updateMany({
      where: { workspaceId, recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { message: 'All notifications marked as read.' };
  }
}
