import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { nextSessionCutoff } from '../../common/http/session-window.js';
import { PrismaService } from '../../prisma/prisma.service.js';

/**
 * 部署/重启时把存量会话的到期时间压到下一个每日截点（PRD 2.3）。
 *
 * 登录时已经按截点签发，这里只处理上线前签发的旧 token（24 小时有效期）；
 * 幂等，可重复执行，多实例同时启动也不会互相影响。
 */
@Injectable()
export class SessionCutoffTask implements OnModuleInit {
  private readonly logger = new Logger(SessionCutoffTask.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    const cutoffHour = this.config.get<number>('SESSION_CUTOFF_HOUR') ?? 2;
    const cutoff = nextSessionCutoff(new Date(), cutoffHour);

    const result = await this.prisma.appSession.updateMany({
      where: { revokedAt: null, expiresAt: { gt: cutoff } },
      data: { expiresAt: cutoff },
    });

    if (result.count > 0) {
      this.logger.log(
        `Capped ${result.count} session(s) to ${cutoff.toISOString()}`,
      );
    }
  }
}
