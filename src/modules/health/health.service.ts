import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service.js';

export interface HealthResult {
  status: 'ok' | 'degraded';
  /** 进程存活时间（秒），用于确认是否刚重启 */
  uptimeSec: number;
  db: 'up' | 'down';
  serverTime: string;
}

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  /** 轻量探活：只做一次 `SELECT 1`，不查业务表 */
  async check(): Promise<HealthResult> {
    let db: 'up' | 'down' = 'up';

    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      db = 'down';
    }

    return {
      status: db === 'up' ? 'ok' : 'degraded',
      uptimeSec: Math.round(process.uptime()),
      db,
      serverTime: new Date().toISOString(),
    };
  }
}
