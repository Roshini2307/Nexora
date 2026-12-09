import { Injectable, Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { MembershipStatus } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import { SESSION_COOKIE_NAME } from '../common/guards/session-auth.guard';
import { sha256Hex } from '../common/utils/crypto.util';
import { PrismaService } from '../prisma/prisma.service';

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      result[k] = v;
    }
  }
  return result;
}

@WebSocketGateway({
  namespace: '/realtime',
  cors: {
    origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
    credentials: true,
  },
})
@Injectable()
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server?: Server;

  constructor(private readonly prisma: PrismaService) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const cookies = parseCookieHeader(client.handshake.headers.cookie);
      const authToken =
        (client.handshake.auth?.token as string | undefined) ||
        cookies[SESSION_COOKIE_NAME];

      if (!authToken) {
        client.disconnect(true);
        return;
      }

      const session = await this.prisma.session.findUnique({
        where: { tokenHash: sha256Hex(authToken) },
        include: {
          user: {
            include: {
              memberships: {
                where: { status: MembershipStatus.ACTIVE },
                orderBy: { joinedAt: 'asc' },
              },
            },
          },
        },
      });

      if (
        !session ||
        session.revokedAt !== null ||
        session.expiresAt.getTime() <= Date.now() ||
        !session.user.isActive ||
        session.user.memberships.length === 0
      ) {
        client.disconnect(true);
        return;
      }

      const workspaceId = session.user.memberships[0].workspaceId;
      client.data.userId = session.user.id;
      client.data.workspaceId = workspaceId;

      await client.join(`user:${session.user.id}`);
      await client.join(`workspace:${workspaceId}`);
    } catch (err) {
      this.logger.warn(`Socket authentication error: ${(err as Error).message}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(): void {
    // Cleanup handled by socket.io room membership
  }

  emitToUser(userId: string, event: string, payload: unknown): void {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  emitToWorkspace(workspaceId: string, event: string, payload: unknown): void {
    this.server?.to(`workspace:${workspaceId}`).emit(event, payload);
  }
}
