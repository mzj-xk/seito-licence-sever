import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { OnGatewayInit } from '@nestjs/websockets';
import type { Namespace, Server, Socket } from 'socket.io';
import { bearerToken } from '../../common/http/bearer-token.js';
import { AuthStore } from '../auth/auth.store.js';
import type { JobCloudEvent } from './job-events.js';

/** 优先取握手 auth.token，其次兼容 `Authorization` 头 */
function tokenOf(client: Socket): string | null {
  const fromAuth: unknown = client.handshake.auth?.token;

  if (typeof fromAuth === 'string' && fromAuth) {
    return fromAuth;
  }

  return bearerToken(client.handshake.headers.authorization);
}

@WebSocketGateway({ namespace: 'ws', cors: { origin: true } })
export class JobsGateway implements OnGatewayInit {
  private readonly logger = new Logger(JobsGateway.name);

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly store: AuthStore,
    private readonly config: ConfigService,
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
  }

  emitJobEvent(event: JobCloudEvent): void {
    if (!this.server) {
      this.logger.warn(
        `WebSocket server not ready, dropped ${event.type} for ${event.subject}`,
      );
      return;
    }

    this.server.emit(event.type, event);
  }

  @SubscribeMessage('ping')
  handlePing(): { event: string; data: { pong: boolean; timestamp: string } } {
    return {
      event: 'pong',
      data: { pong: true, timestamp: new Date().toISOString() },
    };
  }
}
