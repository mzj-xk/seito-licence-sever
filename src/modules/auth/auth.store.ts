import { Injectable, OnModuleDestroy } from '@nestjs/common';

export interface OtpRecord {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  usedAt: number | null;
}

export interface SessionRecord {
  staffId: string;
  expiresAt: number;
}

const SWEEP_INTERVAL_MS = 5 * 60_000;

/**
 * 登录用的临时存储：验证码与 token 都只放在进程内存里。
 *
 * 当前阶段刻意不建表（本地 `prisma dev` 的迁移流程不可靠，先不引入 schema 变更）：
 * - 重启即失效，多实例部署需要换成 Redis 或数据库；
 * - 后续接入鉴权时，把这里的读写替换成持久化实现即可，接口不用改。
 */
@Injectable()
export class AuthStore implements OnModuleDestroy {
  /** staffId → 该员工最近一次验证码（新码覆盖旧码） */
  private readonly otps = new Map<string, OtpRecord>();
  /** token → 会话 */
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly sweeper: ReturnType<typeof setInterval>;

  constructor() {
    this.sweeper = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS);
    this.sweeper.unref?.();
  }

  saveOtp(staffId: string, record: OtpRecord): void {
    this.otps.set(staffId, record);
  }

  findOtp(staffId: string): OtpRecord | null {
    const record = this.otps.get(staffId);

    if (!record) {
      return null;
    }

    if (record.expiresAt <= Date.now()) {
      this.otps.delete(staffId);
      return null;
    }

    return record;
  }

  deleteOtp(staffId: string): void {
    this.otps.delete(staffId);
  }

  saveSession(token: string, record: SessionRecord): void {
    this.sessions.set(token, record);
  }

  /** 供后续鉴权使用；当前没有接口调用 */
  findSession(token: string): SessionRecord | null {
    const record = this.sessions.get(token);

    if (!record) {
      return null;
    }

    if (record.expiresAt <= Date.now()) {
      this.sessions.delete(token);
      return null;
    }

    return record;
  }

  private sweep(): void {
    const now = Date.now();

    for (const [staffId, record] of this.otps) {
      if (record.expiresAt <= now) {
        this.otps.delete(staffId);
      }
    }

    for (const [token, record] of this.sessions) {
      if (record.expiresAt <= now) {
        this.sessions.delete(token);
      }
    }
  }

  onModuleDestroy(): void {
    clearInterval(this.sweeper);
  }
}
