import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service.js';

export interface OtpRecord {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  usedAt: number | null;
  /** 最近一次发码时间，用于重发冷却期判定（新码覆盖旧码时刷新） */
  createdAt: number;
}

export interface SessionRecord {
  staffId: string;
  expiresAt: number;
}

/** 会话查询结果：区分「被顶掉」「自然过期」和「不存在」，方便返回不同业务码 */
export type SessionLookup =
  | { status: 'active'; staffId: string; expiresAt: number }
  | { status: 'revoked' }
  | { status: 'expired' };

const SWEEP_INTERVAL_MS = 5 * 60_000;

/**
 * 登录用的持久化存储：验证码与 token 都落在 `li_staff_otp` / `li_session`。
 *
 * 相比早期进程内存实现：
 * - 后端重启不再全员掉线；
 * - 多实例共享同一份会话（前提是共用同一个数据库）；
 * - 过期行由定时器清理，不再依赖进程存活。
 */
@Injectable()
export class AuthStore implements OnModuleDestroy {
  private readonly logger = new Logger(AuthStore.name);
  private readonly sweeper: ReturnType<typeof setInterval>;

  constructor(private readonly prisma: PrismaService) {
    this.sweeper = setInterval(() => void this.sweep(), SWEEP_INTERVAL_MS);
    this.sweeper.unref?.();
  }

  /** 同一员工只保留最近一条验证码（staffId 主键，新码覆盖旧码） */
  async saveOtp(
    staffId: string,
    record: Omit<OtpRecord, 'createdAt'>,
  ): Promise<void> {
    const expiresAt = new Date(record.expiresAt);
    const usedAt = record.usedAt === null ? null : new Date(record.usedAt);

    await this.prisma.staffOtp.upsert({
      where: { staffId },
      create: {
        staffId,
        codeHash: record.codeHash,
        expiresAt,
        attempts: record.attempts,
        usedAt,
      },
      update: {
        codeHash: record.codeHash,
        expiresAt,
        attempts: record.attempts,
        usedAt,
        createdAt: new Date(),
      },
    });
  }

  async findOtp(staffId: string): Promise<OtpRecord | null> {
    const row = await this.prisma.staffOtp.findUnique({ where: { staffId } });

    if (!row) {
      return null;
    }

    if (row.expiresAt.getTime() <= Date.now()) {
      await this.prisma.staffOtp.deleteMany({ where: { staffId } });
      return null;
    }

    return {
      codeHash: row.codeHash,
      expiresAt: row.expiresAt.getTime(),
      attempts: row.attempts,
      usedAt: row.usedAt?.getTime() ?? null,
      createdAt: row.createdAt.getTime(),
    };
  }

  async deleteOtp(staffId: string): Promise<void> {
    await this.prisma.staffOtp.deleteMany({ where: { staffId } });
  }

  /** 验证码错误次数 +1 / 核销时写 usedAt */
  async updateOtp(
    staffId: string,
    data: { attempts?: number; usedAt?: number | null },
  ): Promise<void> {
    await this.prisma.staffOtp.updateMany({
      where: { staffId },
      data: {
        ...(data.attempts === undefined ? {} : { attempts: data.attempts }),
        ...(data.usedAt === undefined
          ? {}
          : { usedAt: data.usedAt === null ? null : new Date(data.usedAt) }),
      },
    });
  }

  /** 主动登出：直接删除该 token（不需要保留 401101 语义） */
  async deleteSession(token: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { token } });
  }

  async saveSession(token: string, record: SessionRecord): Promise<void> {
    await this.prisma.session.create({
      data: {
        token,
        staffId: record.staffId,
        expiresAt: new Date(record.expiresAt),
      },
    });
  }

  /**
   * 单设备登录：把该工号其他未撤销的会话标记为 revokedAt，并创建新会话。
   * 放在同一事务里，避免并发登录时出现「两个都有效」的中间态。
   */
  async replaceSession(
    staffId: string,
    token: string,
    expiresAt: number,
  ): Promise<void> {
    const revokedAt = new Date();

    await this.prisma.$transaction([
      this.prisma.session.updateMany({
        where: { staffId, revokedAt: null, token: { not: token } },
        data: { revokedAt },
      }),
      this.prisma.session.create({
        data: { token, staffId, expiresAt: new Date(expiresAt) },
      }),
    ]);
  }

  /** 该工号是否还有有效会话（未撤销且未过期） */
  async hasActiveSession(staffId: string): Promise<boolean> {
    const count = await this.prisma.session.count({
      where: {
        staffId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    return count > 0;
  }

  async findSession(token: string): Promise<SessionLookup | null> {
    const row = await this.prisma.session.findUnique({ where: { token } });

    if (!row) {
      return null;
    }

    if (row.expiresAt.getTime() <= Date.now()) {
      await this.prisma.session.deleteMany({ where: { token } });
      return { status: 'expired' };
    }

    if (row.revokedAt !== null) {
      return { status: 'revoked' };
    }

    return {
      status: 'active',
      staffId: row.staffId,
      expiresAt: row.expiresAt.getTime(),
    };
  }

  private async sweep(): Promise<void> {
    const now = new Date();

    try {
      await this.prisma.staffOtp.deleteMany({
        where: { expiresAt: { lte: now } },
      });
      await this.prisma.session.deleteMany({
        where: { expiresAt: { lte: now } },
      });
    } catch (error) {
      // 清理失败不能影响主流程，下一轮再试
      this.logger.warn(`清理过期验证码/会话失败：${(error as Error).message}`);
    }
  }

  onModuleDestroy(): void {
    clearInterval(this.sweeper);
  }
}
