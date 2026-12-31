import { Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
  SessionExpiredException,
  SessionInvalidException,
  SessionRevokedException,
} from './business.exception.js';
import { bearerToken } from './bearer-token.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';
import type { RequestWithTrace } from './request-with-trace.js';
import { currentSessionWindowStart } from './session-window.js';
import { PrismaService } from '../../prisma/prisma.service.js';

/**
 * 会话校验：除 `@Public()` 外，所有请求都必须带 `Authorization: Bearer <token>`。
 * token 存在 `li_app_session`，只读 `mn_staff.code`，不改旧表。
 *
 * - 无/无效 token → 401100
 * - 被新登录顶掉 → 401101
 * - 自然过期 / 跨过每日截点 → 401102（顺手删除该行）
 */
@Injectable()
export class SessionGuard implements CanActivate {
  private readonly cutoffHour: number;

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.cutoffHour = config.get<number>('SESSION_CUTOFF_HOUR') ?? 2;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    // WebSocket 握手由各自的网关处理
    if (context.getType() !== 'http') {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithTrace>();
    const token = bearerToken(request.headers.authorization);

    if (!token) {
      throw new SessionInvalidException();
    }

    const session = await this.prisma.appSession.findUnique({
      where: { token },
      select: {
        staffCode: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });

    if (!session) {
      throw new SessionInvalidException();
    }

    if (session.revokedAt !== null) {
      throw new SessionRevokedException();
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      await this.expireSession(token, session.staffCode.trim());
      throw new SessionExpiredException();
    }

    // PRD 2.3：跨过最近一个每日截点的会话一律失效（兼容上线前发出的旧 token）
    const windowStart = currentSessionWindowStart(new Date(), this.cutoffHour);

    if (session.createdAt.getTime() < windowStart.getTime()) {
      await this.expireSession(token, session.staffCode.trim());
      throw new SessionExpiredException();
    }

    request.staffId = session.staffCode.trim();

    return true;
  }

  /**
   * 会话过期：删会话 + 清该工号的推送 token。
   * 否则用户已登出（失效页）但后端仍会给他推系统通知，直到下次登录才清。
   */
  private async expireSession(token: string, staffCode: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.appSession.deleteMany({ where: { token } }),
      this.prisma.appDeviceToken.deleteMany({ where: { staffCode } }),
    ]);
  }
}
