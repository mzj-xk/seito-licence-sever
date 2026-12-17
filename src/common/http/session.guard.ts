import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';

import { AuthStore } from '../../modules/auth/auth.store.js';
import { bearerToken } from './bearer-token.js';
import {
  SessionExpiredException,
  SessionInvalidException,
  SessionRevokedException,
} from './business.exception.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';
import type { RequestWithTrace } from './request-with-trace.js';

/**
 * 全局登录校验：除 `@Public()` 标记的接口外，都要求携带有效 token。
 *
 * `AUTH_ENFORCE=false` 时只记录日志、不拦截，用于灰度：
 * 先观察哪些客户端还没带 token，等 App 端跟进后再切 true。
 */
@Injectable()
export class SessionGuard implements CanActivate {
  private readonly logger = new Logger(SessionGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly store: AuthStore,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // WebSocket 的握手鉴权在 RealtimeGateway.afterInit 的中间件里做
    if (context.getType() !== 'http') {
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithTrace>();
    const token = bearerToken(request.headers.authorization);
    const session = token ? await this.store.findSession(token) : null;

    if (session?.status === 'active') {
      request.staffId = session.staffId;
      return true;
    }

    if (!this.config.get<boolean>('AUTH_ENFORCE')) {
      this.logger.warn(
        `未携带有效 token：${request.method} ${request.originalUrl}（AUTH_ENFORCE=false，放行）`,
      );
      return true;
    }

    // 被新登录顶掉 / 自然过期 / 无效，分别返回不同业务码
    if (session?.status === 'revoked') {
      throw new SessionRevokedException();
    }

    if (session?.status === 'expired') {
      throw new SessionExpiredException();
    }

    throw new SessionInvalidException();
  }
}
