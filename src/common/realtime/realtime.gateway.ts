import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { OnGatewayConnection, OnGatewayInit } from '@nestjs/websockets';
import type { Namespace, Server, Socket } from 'socket.io';
import { bearerToken } from '../http/bearer-token.js';
import { AuthStore } from '../../modules/auth/auth.store.js';
import {
  buildSessionRevokedEvent,
  SessionEvents,
} from '../../modules/auth/session-events.js';

/** 只要求事件带 type，具体载荷由各业务模块自己定义 */
export interface RealtimeEvent {
  type: string;
}

/** 每个工号一个房间，用于定向推送（如会话被顶掉） */
export function staffRoom(staffId: string): string {
  return `staff:${staffId}`;
}

/** 优先取握手 auth.token，其次兼容 `Authorization` 头 */
function tokenOf(client: Socket): string | null {
  const fromAuth: unknown = client.handshake.auth?.token;

  if (typeof fromAuth === 'string' && fromAuth) {
    return fromAuth;
  }

  return bearerToken(client.handshake.headers.authorization);
}

/**
 * 通用实时通道（namespace `/ws`）：只负责握手鉴权、房间与广播，
 * 不包含任何业务事件。业务模块通过自己的 `XxxRealtime` 调用 emitToAll / emitToStaff。
 */
@WebSocketGateway({ namespace: 'ws', cors: { origin: true } })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly store: AuthStore,
    private readonly config: ConfigService,
    private readonly sessionEvents: SessionEvents,
  ) {}

  /**
   * 握手鉴权：用命名空间中间件在建立连接前拒绝，
   * 这样未授权的客户端拿到的是 connect_error，而不是「连上又立刻断开」。
   * `AUTH_ENFORCE=false` 时只记录，不拒绝。
   */
  afterInit(server: Server): void {
    // 声明了 namespace 的网关注入的是 Namespace（有 use()），不是顶层 Server
    const namespace = server as unknown as Namespace;

    namespace.use(async (client, next) => {
      const token = tokenOf(client);
      const session = token ? await this.store.findSession(token) : null;

      if (session?.status === 'active') {
        // 记下工号，连接建立后据此加入房间
        client.data.staffId = session.staffId;
        next();
        return;
      }

      if (!this.config.get<boolean>('AUTH_ENFORCE')) {
        this.logger.warn(
          `WS 握手未携带有效 token（AUTH_ENFORCE=false，放行）sid=${client.id}`,
        );
        next();
        return;
      }

      this.logger.warn(`WS 握手鉴权失败，拒绝 sid=${client.id}`);
      next(new Error('unauthorized'));
    });

    // 会话被顶掉 → 只推给该工号的连接
    this.sessionEvents.onRevoked((payload) => {
      this.emitToStaff(payload.staffId, buildSessionRevokedEvent(payload));
    });
  }

  handleConnection(client: Socket): void {
    const staffId: unknown = client.data.staffId;

    if (typeof staffId === 'string' && staffId) {
      void client.join(staffRoom(staffId));
    }
  }

  /** 广播给所有连接（job.* 这类需要所有人刷新列表的事件） */
  emitToAll(event: RealtimeEvent): void {
    if (!this.server) {
      this.logger.warn(`WebSocket server not ready, dropped ${event.type}`);
      return;
    }

    this.server.emit(event.type, event);
  }

  /** 定向推送给某个工号的所有连接（会话被顶掉等） */
  emitToStaff(staffId: string, event: RealtimeEvent): void {
    if (!this.server) {
      this.logger.warn(`WebSocket server not ready, dropped ${event.type}`);
      return;
    }

    this.server.to(staffRoom(staffId)).emit(event.type, event);
  }

  @SubscribeMessage('ping')
  handlePing(): { event: string; data: { pong: boolean; timestamp: string } } {
    return {
      event: 'pong',
      data: { pong: true, timestamp: new Date().toISOString() },
    };
  }
}
