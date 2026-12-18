import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BusinessException } from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { MailService } from '../mail/mail.service.js';
import { AuthService } from './auth.service.js';
import { AuthStore } from './auth.store.js';
import { FakeAuthStore } from '../../../test/support/fake-auth-store.js';
import { hashOtp } from './otp.js';
import type { SessionEvents } from './session-events.js';

const staff = {
  staffId: '0001018',
  name: 'Mike',
  nameEn: null,
  position: '現場支援工程師',
  initials: 'M',
  email: 'mikemai@seitopos.com',
  entraOid: null,
  active: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

/** 用独立的 spy 搭 Prisma，避免在断言里引用类方法（unbound-method） */
function createService() {
  const staffFind = vi.fn().mockResolvedValue(staff);
  const prisma = {
    staff: { findUnique: staffFind },
  } as unknown as PrismaService;

  const mailSend = vi.fn().mockResolvedValue('<id@seito.online>');
  const mail = { enabled: true, send: mailSend } as unknown as MailService;

  const store = new FakeAuthStore();
  const sessionEvents = {
    revoked: vi.fn(),
    onRevoked: vi.fn(),
  };

  const config = new ConfigService({
    OTP_TTL_MINUTES: 10,
    OTP_MAX_ATTEMPTS: 5,
    SESSION_TTL_HOURS: 24,
  });

  return {
    sessionEvents,
    service: new AuthService(
      prisma,
      mail,
      store as unknown as AuthStore,
      config,
      sessionEvents as unknown as SessionEvents,
    ),
    store,
    staffFind,
    mailSend,
  };
}

async function expectBusinessError(
  promise: Promise<unknown>,
  code: number,
): Promise<void> {
  await expect(promise).rejects.toBeInstanceOf(BusinessException);
  await expect(promise).rejects.toMatchObject({ code });
}

describe('AuthService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('sendOtp', () => {
    it('员工不存在时返回 404104', async () => {
      const ctx = createService();
      ctx.staffFind.mockResolvedValue(null);

      await expectBusinessError(
        ctx.service.sendOtp('9999999'),
        ErrorCode.STAFF_NOT_FOUND,
      );
    });

    it('员工停用时同样视为不存在', async () => {
      const ctx = createService();
      ctx.staffFind.mockResolvedValue({ ...staff, active: false });

      await expectBusinessError(
        ctx.service.sendOtp('0001018'),
        ErrorCode.STAFF_NOT_FOUND,
      );
    });

    it('员工没绑邮箱时返回 400102', async () => {
      const ctx = createService();
      ctx.staffFind.mockResolvedValue({ ...staff, email: null });

      await expectBusinessError(
        ctx.service.sendOtp('0001018'),
        ErrorCode.STAFF_EMAIL_MISSING,
      );
    });

    it('发码成功：内存里存哈希、邮件里带 6 位码、返回脱敏邮箱', async () => {
      const ctx = createService();

      const result = await ctx.service.sendOtp('0001018');

      const record = await ctx.store.findOtp('0001018');
      expect(record).not.toBeNull();
      expect(record?.codeHash).toMatch(/^[0-9a-f]{64}$/);
      expect(record?.attempts).toBe(0);
      expect(record?.usedAt).toBeNull();

      expect(ctx.mailSend).toHaveBeenCalledTimes(1);

      const sent = ctx.mailSend.mock.calls[0]?.[0] as unknown as {
        to: string;
        html: string;
        subject: string;
      };
      expect(sent.to).toBe('mikemai@seitopos.com');
      expect(sent.html).toContain('font-weight:700');
      expect(sent.subject).toMatch(/\d{6}/);

      expect(result.emailMasked).toBe('m***@seitopos.com');
      expect(Date.parse(result.cooldownEndsAt)).toBeGreaterThan(Date.now());
    });

    it.each([
      ['en', 'sign-in code', 'Your Seito Licence sign-in code'],
      ['zh-CN', '登录验证码', '你的 Seito Licence 登录验证码'],
      ['zh-TW', '登入驗證碼', '你的 Seito Licence 登入驗證碼'],
    ] as const)('language=%s 时按该语言发邮件', async (language, subjectPart, lead) => {
      const ctx = createService();

      await ctx.service.sendOtp('0001018', language);

      const sent = ctx.mailSend.mock.calls[0]?.[0] as unknown as {
        subject: string;
        text: string;
      };
      expect(sent.subject).toContain(subjectPart);
      expect(sent.text).toContain(lead);
    });

    it.each([[undefined], [''], ['fr'], ['zh']])(
      'language=%s 无法识别时回退繁中',
      async (language) => {
        const ctx = createService();

        await ctx.service.sendOtp('0001018', language);

        const sent = ctx.mailSend.mock.calls[0]?.[0] as unknown as {
          subject: string;
        };
        expect(sent.subject).toContain('登入驗證碼');
      },
    );

    it('邮件发送失败时丢掉刚生成的验证码并返回 500101', async () => {
      const ctx = createService();
      ctx.mailSend.mockRejectedValue(new Error('smtp down'));

      await expectBusinessError(
        ctx.service.sendOtp('0001018'),
        ErrorCode.MAIL_SEND_FAILED,
      );

      expect(await ctx.store.findOtp('0001018')).toBeNull();
    });

    it('冷却期内重复请求返回 429200：不发邮件、不顶掉已发出的码', async () => {
      const ctx = createService();

      await ctx.service.sendOtp('0001018');
      const first = await ctx.store.findOtp('0001018');

      const error = await ctx.service
        .sendOtp('0001018')
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(BusinessException);
      expect(error).toMatchObject({ code: ErrorCode.OTP_SEND_COOLDOWN });
      expect((error as BusinessException).details).toMatchObject({
        retryAfterSec: expect.any(Number),
        cooldownEndsAt: expect.any(String),
      });

      expect(ctx.mailSend).toHaveBeenCalledTimes(1);
      expect((await ctx.store.findOtp('0001018'))?.codeHash).toBe(
        first?.codeHash,
      );
    });

    it('冷却期过后可重新发送：新码覆盖旧码并再发邮件', async () => {
      const ctx = createService();

      await ctx.service.sendOtp('0001018');
      const first = await ctx.store.findOtp('0001018');

      // 把上次发码时间拨回 61s 前
      const record = ctx.store.otps.get('0001018');
      if (record) {
        record.createdAt = Date.now() - 61_000;
      }

      await ctx.service.sendOtp('0001018');

      expect(ctx.mailSend).toHaveBeenCalledTimes(2);
      expect((await ctx.store.findOtp('0001018'))?.codeHash).not.toBe(
        first?.codeHash,
      );
    });
  });

  describe('logout', () => {
    it('删除当前 token 对应的会话', async () => {
      const ctx = createService();
      await ctx.store.saveSession('token-1', {
        staffId: '0001018',
        expiresAt: Date.now() + 60_000,
      });

      await ctx.service.logout('token-1');

      await expect(ctx.store.findSession('token-1')).resolves.toBeNull();
    });
  });

  describe('verifyOtp', () => {
    const code = '123456';

    async function seedOtp(
      ctx: ReturnType<typeof createService>,
      overrides: Partial<{ expiresAt: number; attempts: number; usedAt: number }> = {},
    ): Promise<void> {
      await ctx.store.saveOtp('0001018', {
        codeHash: hashOtp(code),
        expiresAt: Date.now() + 5 * 60_000,
        attempts: 0,
        usedAt: null,
        ...overrides,
      });
    }

    it('没有待校验的验证码时返回 401104', async () => {
      const ctx = createService();

      await expectBusinessError(
        ctx.service.verifyOtp('0001018', code),
        ErrorCode.OTP_EXPIRED,
      );
    });

    it('验证码过期返回 401104', async () => {
      const ctx = createService();
      await seedOtp(ctx, { expiresAt: Date.now() - 1000 });

      await expectBusinessError(
        ctx.service.verifyOtp('0001018', code),
        ErrorCode.OTP_EXPIRED,
      );
    });

    it('错误次数用尽返回 401105', async () => {
      const ctx = createService();
      await seedOtp(ctx, { attempts: 5 });

      await expectBusinessError(
        ctx.service.verifyOtp('0001018', code),
        ErrorCode.OTP_ATTEMPTS_EXCEEDED,
      );
    });

    it('验证码错误时累加次数并返回 401103', async () => {
      const ctx = createService();
      await seedOtp(ctx);

      await expectBusinessError(
        ctx.service.verifyOtp('0001018', '000000'),
        ErrorCode.OTP_INVALID,
      );

      expect((await ctx.store.findOtp('0001018'))?.attempts).toBe(1);
    });

    it('验证码正确时核销并签发 24h token', async () => {
      const ctx = createService();
      await seedOtp(ctx);

      const result = await ctx.service.verifyOtp('0001018', code);

      expect((await ctx.store.findOtp('0001018'))?.usedAt).not.toBeNull();
      expect(await ctx.store.findSession(result.token)).toMatchObject({
        status: 'active',
        staffId: '0001018',
      });
      expect(result.token).toMatch(/^[\w-]{40,}$/);
      expect(result.staff.staffId).toBe('0001018');

      const ttlHours =
        (new Date(result.expiresAt).getTime() - Date.now()) / 3_600_000;
      expect(ttlHours).toBeGreaterThan(23.9);
    });

    it('已有活跃会话且未确认时返回 409200，且不核销验证码', async () => {
      const ctx = createService();
      await seedOtp(ctx);
      await ctx.store.saveSession('old-token', {
        staffId: '0001018',
        expiresAt: Date.now() + 60_000,
      });

      await expectBusinessError(
        ctx.service.verifyOtp('0001018', code),
        ErrorCode.SESSION_ACTIVE,
      );

      expect((await ctx.store.findOtp('0001018'))?.usedAt).toBeNull();
      expect((await ctx.store.findSession('old-token'))?.status).toBe('active');
      expect(ctx.sessionEvents.revoked).not.toHaveBeenCalled();
    });

    it('force=true 时顶掉旧会话并签发新 token', async () => {
      const ctx = createService();
      await seedOtp(ctx);
      await ctx.store.saveSession('old-token', {
        staffId: '0001018',
        expiresAt: Date.now() + 60_000,
      });

      const result = await ctx.service.verifyOtp('0001018', code, true);

      expect((await ctx.store.findSession('old-token'))?.status).toBe('revoked');
      expect((await ctx.store.findSession(result.token))?.status).toBe('active');
    });

    it('同一个验证码不能用第二次', async () => {
      const ctx = createService();
      await seedOtp(ctx);

      await ctx.service.verifyOtp('0001018', code);

      await expectBusinessError(
        ctx.service.verifyOtp('0001018', code),
        ErrorCode.OTP_EXPIRED,
      );
    });
  });
});
