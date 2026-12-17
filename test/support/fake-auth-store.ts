import type {
  OtpRecord,
  SessionRecord,
} from '../../src/modules/auth/auth.store.js';

/**
 * 测试用的内存版 AuthStore：接口与真实实现一致（全部 async），
 * 让单测与 e2e 不依赖数据库。
 */
export class FakeAuthStore {
  readonly otps = new Map<string, OtpRecord>();
  readonly sessions = new Map<string, SessionRecord>();

  async saveOtp(staffId: string, record: OtpRecord): Promise<void> {
    this.otps.set(staffId, { ...record });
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

  async saveSession(token: string, record: SessionRecord): Promise<void> {
    this.sessions.set(token, { ...record });
  }

  async findSession(token: string): Promise<SessionRecord | null> {
    const record = this.sessions.get(token);

    if (!record) {
      return null;
    }

    if (record.expiresAt <= Date.now()) {
      this.sessions.delete(token);
      return null;
    }

    return { ...record };
  }

  onModuleDestroy(): void {}
}
