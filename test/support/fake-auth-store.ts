import type {
  OtpRecord,
  SessionLookup,
  SessionRecord,
} from '../../src/modules/auth/auth.store.js';

interface FakeSession extends SessionRecord {
  revokedAt: number | null;
}

/**
 * 测试用的内存版 AuthStore：接口与真实实现一致（全部 async），
 * 让单测与 e2e 不依赖数据库。
 */
export class FakeAuthStore {
  readonly otps = new Map<string, OtpRecord>();
  readonly sessions = new Map<string, FakeSession>();

  async saveOtp(
    staffId: string,
    record: Omit<OtpRecord, 'createdAt'>,
  ): Promise<void> {
    this.otps.set(staffId, { ...record, createdAt: Date.now() });
  }

  async findOtp(staffId: string): Promise<OtpRecord | null> {
    const record = this.otps.get(staffId);

    if (!record) {
      return null;
    }

    if (record.expiresAt <= Date.now()) {
      this.otps.delete(staffId);
      return null;
    }

    return { ...record };
  }

  async deleteOtp(staffId: string): Promise<void> {
    this.otps.delete(staffId);
  }

  async updateOtp(
    staffId: string,
    data: { attempts?: number; usedAt?: number | null },
  ): Promise<void> {
    const record = this.otps.get(staffId);

    if (!record) {
      return;
    }

    if (data.attempts !== undefined) {
      record.attempts = data.attempts;
    }

    if (data.usedAt !== undefined) {
      record.usedAt = data.usedAt;
    }
  }

  async deleteSession(token: string): Promise<void> {
    this.sessions.delete(token);
  }

  async saveSession(token: string, record: SessionRecord): Promise<void> {
    this.sessions.set(token, { ...record, revokedAt: null });
  }

  async replaceSession(
    staffId: string,
    token: string,
    expiresAt: number,
  ): Promise<void> {
    const now = Date.now();

    for (const [key, session] of this.sessions) {
      if (session.staffId === staffId && key !== token && session.revokedAt === null) {
        session.revokedAt = now;
      }
    }

    this.sessions.set(token, { staffId, expiresAt, revokedAt: null });
  }

  async hasActiveSession(staffId: string): Promise<boolean> {
    const now = Date.now();

    for (const session of this.sessions.values()) {
      if (
        session.staffId === staffId &&
        session.revokedAt === null &&
        session.expiresAt > now
      ) {
        return true;
      }
    }

    return false;
  }

  async findSession(token: string): Promise<SessionLookup | null> {
    const record = this.sessions.get(token);

    if (!record) {
      return null;
    }

    if (record.expiresAt <= Date.now()) {
      this.sessions.delete(token);
      return { status: 'expired' };
    }

    if (record.revokedAt !== null) {
      return { status: 'revoked' };
    }

    return {
      status: 'active',
      staffId: record.staffId,
      expiresAt: record.expiresAt,
    };
  }

  /** 测试辅助：手动撤销某个 token */
  revoke(token: string): void {
    const record = this.sessions.get(token);

    if (record) {
      record.revokedAt = Date.now();
    }
  }

  onModuleDestroy(): void {}
}
