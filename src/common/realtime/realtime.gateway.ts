import { Logger } from '@nestjs/common';
import {
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { OnGatewayConnection, OnGatewayInit } from '@nestjs/websockets';
import type { Namespace, Server, Socket } from 'socket.io';
import { bearerToken } from '../http/bearer-token.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  buildSessionExpiredEvent,
  buildSessionRevokedEvent,
  SessionEvents,
} from '../../modules/auth/session-events.js';

interface RealtimeEvent {
  type: string;
}

function tokenOf(client: Socket): string | null {
  const fromAuth: unknown = client.handshake.auth?.token;

  if (typeof fromAuth === 'string' && fromAuth) {
    return fromAuth;
  }

  return bearerToken(client.handshake.headers.authorization);
}

export function staffRoom(staffCode: string): string {
  return `staff:${staffCode}`;
}

/**
 * 通用实时通道（namespace `/ws`）：握手用 `li_app_session` 校验，
 * 连接后加入 `staff:<staffCode>` 房间，用于定向推送（session.revoked / job.*）；
 * `session.expired` 是全局广播（每日截点，所有在线连接）。
 */
@WebSocketGateway({ namespace: 'ws', cors: { origin: true } })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionEvents: SessionEvents,
  ) {}

  afterInit(server: Server): void {
    const namespace = server as unknown as Namespace;

    namespace.use(async (client, next) => {
      const token = tokenOf(client);

      if (!token) {
        this.logger.warn(`WS 握手缺少 token，拒绝 sid=${client.id}`);
        next(new Error('unauthorized'));
        return;
      }

      const session = await this.prisma.appSession.findUnique({
        where: { token },
        select: { staffCode: true, expiresAt: true, revokedAt: true },
      });

      if (
        !session ||
        session.revokedAt !== null ||
        session.expiresAt.getTime() <= Date.now()
      ) {
        this.logger.warn(`WS 握手 token 无效，拒绝 sid=${client.id}`);
        next(new Error('unauthorized'));
        return;
      }

      client.data.staffCode = session.staffCode.trim();
      next();
    });

    this.sessionEvents.onRevoked((payload) => {
      this.emitToStaff(payload.staffId, buildSessionRevokedEvent(payload));
    });

    this.sessionEvents.onExpired((payload) => {
      this.emitToAll(buildSessionExpiredEvent(payload));
    });
  }

  handleConnection(client: Socket): void {
    const staffCode: unknown = client.data.staffCode;

    if (typeof staffCode === 'string' && staffCode) {
      void client.join(staffRoom(staffCode));
    }
  }

  emitToStaff(staffCode: string, event: RealtimeEvent): void {
    if (!this.server) {
      this.logger.warn(`WebSocket server not ready, dropped ${event.type}`);
      return;
    }

    this.server.to(staffRoom(staffCode)).emit(event.type, event);
    this.logger.log(`ws.emit ${event.type} → staff:${staffCode}`);
  }

  /** 全局广播（session.expired）：所有在线连接都会收到 */
  emitToAll(event: RealtimeEvent): void {
    if (!this.server) {
      this.logger.warn(`WebSocket server not ready, dropped ${event.type}`);
      return;
    }

    this.server.emit(event.type, event);
    this.logger.log(`ws.broadcast ${event.type}`);
  }

  @SubscribeMessage('ping')
  handlePing(): { event: string; data: { pong: boolean; timestamp: string } } {
    return {
      event: 'pong',
      data: { pong: true, timestamp: new Date().toISOString() },
    };
  }
}
