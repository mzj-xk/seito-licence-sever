import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import {
  MailSendFailedException,
  OtpExpiredException,
  OtpInvalidException,
  OtpSendCooldownException,
  SessionActiveException,
  StaffEmailMissingException,
  StaffInactiveException,
  StaffNotFoundException,
} from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import type { MailService } from './mail.service.js';
import { hashOtp } from './otp.js';
import type { SessionEvents } from './session-events.js';

interface StaffFixture {
  code: string;
  name1: string;
  name2: string | null;
  email: string | null;
  status: string | null;
  short_name: string | null;
}

const staff: StaffFixture = {
  code: '0001018',
  name1: 'Mike',
  name2: null,
  email: 'mike@example.com',
  status: 'R',
  short_name: 'Mike',
};

function createService(overrides: { staff?: StaffFixture | null } = {}) {
  const row = overrides.staff === undefined ? staff : overrides.staff;
  const prisma = {
    $queryRaw: vi.fn().mockResolvedValue(row === null ? [] : [row]),
    appOtp: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
    appSession: {
      count: vi.fn().mockResolvedValue(0),
      updateMany: vi.fn(),
      create: vi.fn(),
      findUnique: vi.fn().mockResolvedValue({ staffCode: '0001018' }),
      deleteMany: vi.fn(),
    },
    appDeviceToken: {
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const mail = { sendOtp: vi.fn().mockResolvedValue(undefined) };
  const sessionEvents = { revoked: vi.fn() };
  const config = new ConfigService({
    OTP_TTL_MINUTES: 10,
    OTP_MAX_ATTEMPTS: 5,
    OTP_RESEND_COOLDOWN_SEC: 60,
    SESSION_CUTOFF_HOUR: 2,
    AUTH_ACTIVE_STAFF_STATUSES: 'R,N',
  });

  const service = new AuthService(
    prisma as unknown as PrismaService,
    mail as unknown as MailService,
    config,
    sessionEvents as unknown as SessionEvents,
  );

  return { service, prisma, mail, sessionEvents };
}

describe('AuthService', () => {
  describe('sendOtp', () => {
    it('工号存在且有邮箱时生成验证码并发送', async () => {
      const { service, prisma, mail } = createService();

      const result = await service.sendOtp(' 0001018 ');

      expect(prisma.appOtp.upsert).toHaveBeenCalledTimes(1);
      expect(mail.sendOtp).toHaveBeenCalledTimes(1);
      expect(result.emailMasked).toBe('m***@example.com');
      expect(new Date(result.expiresAt).getTime()).toBeGreaterThan(Date.now());
    });

    it('工号不存在返回 StaffNotFoundException', async () => {
      const { service } = createService({ staff: null });

      await expect(service.sendOtp('1234567')).rejects.toBeInstanceOf(
        StaffNotFoundException,
      );
    });

    it('没有邮箱返回 StaffEmailMissingException', async () => {
      const { service } = createService({
        staff: { ...staff, email: null },
      });

      await expect(service.sendOtp('0001018')).rejects.toBeInstanceOf(
        StaffEmailMissingException,
      );
    });

    it('停用状态返回 StaffInactiveException', async () => {
      const { service } = createService({
        staff: { ...staff, status: 'S' },
      });

      await expect(service.sendOtp('0001018')).rejects.toBeInstanceOf(
        StaffInactiveException,
      );
    });

    it('冷却期内返回 OtpSendCooldownException', async () => {
      const { service, prisma } = createService();
      prisma.appOtp.findUnique.mockResolvedValue({
        sentAt: new Date(),
      });

      await expect(service.sendOtp('0001018')).rejects.toBeInstanceOf(
        OtpSendCooldownException,
      );
    });

    it('邮件发送失败时删掉验证码并返回 MailSendFailedException', async () => {
      const { service, prisma, mail } = createService();
      mail.sendOtp.mockRejectedValue(new Error('smtp down'));

      await expect(service.sendOtp('0001018')).rejects.toBeInstanceOf(
        MailSendFailedException,
      );
      expect(prisma.appOtp.deleteMany).toHaveBeenCalledWith({
        where: { staffCode: '0001018' },
      });
    });
  });

  describe('verifyOtp', () => {
    const code = '123456';

    function seedOtp(overrides: Partial<Record<string, unknown>> = {}) {
      const ctx = createService();
      ctx.prisma.appOtp.findUnique.mockResolvedValue({
        staffCode: '0001018',
        codeHash: hashOtp(code),
        expiresAt: new Date(Date.now() + 60_000),
        attempts: 0,
        usedAt: null,
        ...overrides,
      });
      return ctx;
    }

    it('没有验证码返回 OtpExpiredException', async () => {
      const { service, prisma } = createService();
      prisma.appOtp.findUnique.mockResolvedValue(null);

      await expect(service.verifyOtp('0001018', code)).rejects.toBeInstanceOf(
        OtpExpiredException,
      );
    });

    it('已核销返回 OtpExpiredException', async () => {
      const { service } = seedOtp({ usedAt: new Date() });

      await expect(service.verifyOtp('0001018', code)).rejects.toBeInstanceOf(
        OtpExpiredException,
      );
    });

    it('验证码错误时累加次数并返回 OtpInvalidException', async () => {
      const { service, prisma } = seedOtp();

      await expect(
        service.verifyOtp('0001018', '000000'),
      ).rejects.toBeInstanceOf(OtpInvalidException);
      expect(prisma.appOtp.update).toHaveBeenCalledWith({
        where: { staffCode: '0001018' },
        data: { attempts: 1 },
      });
    });

    it('正确时创建会话并核销验证码', async () => {
      const { service, prisma } = seedOtp();

      const result = await service.verifyOtp('0001018', code);

      expect(result.staff.staffId).toBe('0001018');
      expect(result.token).toMatch(/^[\w-]{40,}$/);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.appSession.create).toHaveBeenCalledTimes(1);
      expect(prisma.appOtp.update).toHaveBeenCalledWith({
        where: { staffCode: '0001018' },
        data: { usedAt: expect.any(Date) },
      });
    });

    it('到期时间设为下一个每日截点（02:00）', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-24T03:00:00+08:00'));

      try {
        const { service } = seedOtp();

        const result = await service.verifyOtp('0001018', code);

        expect(result.expiresAt).toBe(
          new Date('2026-12-25T02:00:00+08:00').toISOString(),
        );
      } finally {
        vi.useRealTimers();
      }
    });

    it('已有活跃会话且未确认时返回 SessionActiveException', async () => {
      const { service, prisma } = seedOtp();
      prisma.appSession.count.mockResolvedValue(1);

      await expect(service.verifyOtp('0001018', code)).rejects.toBeInstanceOf(
        SessionActiveException,
      );
      expect(prisma.appSession.create).not.toHaveBeenCalled();
    });

    it('force=true 时顶掉旧会话', async () => {
      const { service, prisma, sessionEvents } = seedOtp();
      prisma.appSession.count.mockResolvedValue(1);

      await service.verifyOtp('0001018', code, true);

      expect(prisma.appSession.updateMany).toHaveBeenCalledWith({
        where: { staffCode: '0001018', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(prisma.appSession.create).toHaveBeenCalledTimes(1);
      expect(sessionEvents.revoked).toHaveBeenCalledWith('0001018');
    });
  });

  describe('logout', () => {
    it('删除当前 token 的会话', async () => {
      const { service, prisma } = createService();

      await service.logout('token-1');

      expect(prisma.appSession.deleteMany).toHaveBeenCalledWith({
        where: { token: 'token-1' },
      });
    });
  });
});
