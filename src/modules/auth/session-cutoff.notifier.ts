import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { nextSessionCutoff } from '../../common/http/session-window.js';
import { SessionEvents } from './session-events.js';

/**
 * 每日截点广播：到 `SESSION_CUTOFF_HOUR`（默认 02:00，香港时间）时，
 * 通过 `SessionEvents` 通知 RealtimeGateway 向所有在线客户端推 `session.expired`，
 * 让 App 立刻清 token、显示重新登录，而不用等下一次请求的 401102。
 *
 * - 只发通知，不改库：会话的 `expiresAt` 登录时就是截点，SessionGuard 也会拦截
 * - 多实例部署时每个实例都会发一次，客户端做幂等处理
 * - 定时器不阻塞进程退出（unref）；进程重启会重新排下一次
 */
@Injectable()
export class SessionCutoffNotifier implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SessionCutoffNotifier.name);
  private readonly cutoffHour: number;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly events: SessionEvents,
    config: ConfigService,
  ) {
    this.cutoffHour = config.get<number>('SESSION_CUTOFF_HOUR') ?? 2;
  }

  onModuleInit(): void {
    this.schedule();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private schedule(): void {
    const now = new Date();
    const cutoff = nextSessionCutoff(now, this.cutoffHour);

    this.timer = setTimeout(
      () => {
        this.events.expired(cutoff);
        this.logger.log(
          `Broadcast session.expired (cutoff ${cutoff.toISOString()})`,
        );
        this.schedule();
      },
      Math.max(cutoff.getTime() - now.getTime(), 0),
    );

    this.timer.unref?.();
    this.logger.log(`session.expired scheduled at ${cutoff.toISOString()}`);
  }
}
