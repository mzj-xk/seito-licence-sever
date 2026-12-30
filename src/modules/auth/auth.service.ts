import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import {
  MailSendFailedException,
  OtpAttemptsExceededException,
  OtpExpiredException,
  OtpInvalidException,
  OtpSendCooldownException,
  SessionActiveException,
  SessionInvalidException,
  StaffEmailMissingException,
  StaffInactiveException,
  StaffNotFoundException,
} from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { nextSessionCutoff } from '../../common/http/session-window.js';
import { MailService } from './mail.service.js';
import { generateOtp, hashOtp, maskEmail } from './otp.js';
import { resolveMailLanguage } from './otp-mail.js';
import { SessionEvents } from './session-events.js';

interface StaffRow {
  code: string;
  name1: string | null;
  name2: string | null;
  email: string | null;
  status: string | null;
  short_name: string | null;
}

export interface LoginStaff {
  staffId: string;
  name: string;
  nameEn: string | null;
  /** mn_staff.short_name，旧系统简称 */
  short_name: string | null;
  position: string | null;
  initials: string;
}

export interface LoginResult {
  token: string;
  expiresAt: string;
  staff: LoginStaff;
}

export interface SendOtpResult {
  emailMasked: string;
  expiresAt: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  private readonly otpTtlMinutes: number;
  private readonly maxAttempts: number;
  private readonly cooldownSec: number;
  private readonly sessionCutoffHour: number;
  private readonly activeStatuses: Set<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    config: ConfigService,
    private readonly sessionEvents: SessionEvents,
  ) {
    this.otpTtlMinutes = config.get<number>('OTP_TTL_MINUTES') ?? 10;
    this.maxAttempts = config.get<number>('OTP_MAX_ATTEMPTS') ?? 5;
    this.cooldownSec = config.get<number>('OTP_RESEND_COOLDOWN_SEC') ?? 60;
    this.sessionCutoffHour = config.get<number>('SESSION_CUTOFF_HOUR') ?? 2;
    this.activeStatuses = new Set(
      (config.get<string>('AUTH_ACTIVE_STAFF_STATUSES') ?? 'R,N')
        .split(',')
        .map((value) => value.trim().toUpperCase())
        .filter(Boolean),
    );
  }

  async sendOtp(staffIdRaw: string, language?: string): Promise<SendOtpResult> {
    const staffId = staffIdRaw.trim();
    const staff = await this.findStaff(staffId);

    if (!staff) {
      this.logger.warn(
        `auth.login.failed staff=${staffId} reason=staff_not_found`,
      );
      throw new StaffNotFoundException(staffId);
    }

    try {
      this.assertActive(staff);
    } catch (error) {
      this.logger.warn(
        `auth.login.blocked staff=${staff.code.trim()} reason=inactive`,
      );
      throw error;
    }

    const email = staff.email?.trim();

    if (!email) {
      throw new StaffEmailMissingException(staffId);
    }

    const now = new Date();
    const existing = await this.prisma.appOtp.findUnique({
      where: { staffCode: staff.code },
    });

    if (existing) {
      const elapsedMs = now.getTime() - existing.sentAt.getTime();
      const cooldownMs = this.cooldownSec * 1000;

      if (elapsedMs < cooldownMs) {
        const retryAfterSec = Math.max(
          1,
          Math.ceil((cooldownMs - elapsedMs) / 1000),
        );
        throw new OtpSendCooldownException(
          retryAfterSec,
          new Date(existing.sentAt.getTime() + cooldownMs),
        );
      }
    }

    const code = generateOtp();
    const expiresAt = new Date(now.getTime() + this.otpTtlMinutes * 60_000);
    const codeHash = hashOtp(code);

    await this.prisma.appOtp.upsert({
      where: { staffCode: staff.code },
      create: {
        staffCode: staff.code,
        codeHash,
        expiresAt,
        attempts: 0,
        usedAt: null,
        sentAt: now,
      },
      update: {
        codeHash,
        expiresAt,
        attempts: 0,
        usedAt: null,
        sentAt: now,
      },
    });

    try {
      await this.mail.sendOtp(
        email,
        code,
        this.otpTtlMinutes,
        resolveMailLanguage(language),
      );
    } catch (error) {
      await this.prisma.appOtp.deleteMany({ where: { staffCode: staff.code } });
      throw new MailSendFailedException(error);
    }

    this.logger.log(`auth.otp.sent staff=${staff.code.trim()}`);

    return {
      emailMasked: maskEmail(email),
      expiresAt: expiresAt.toISOString(),
    };
  }

  async verifyOtp(
    staffIdRaw: string,
    code: string,
    force = false,
    meta: { userAgent?: string; ip?: string } = {},
  ): Promise<LoginResult> {
    const staffId = staffIdRaw.trim();
    const staff = await this.findStaff(staffId);

    if (!staff) {
      this.logger.warn(
        `auth.login.failed staff=${staffId} reason=staff_not_found`,
      );
      throw new StaffNotFoundException(staffId);
    }

    try {
      this.assertActive(staff);
    } catch (error) {
      this.logger.warn(
        `auth.login.blocked staff=${staff.code.trim()} reason=inactive`,
      );
      throw error;
    }

    const now = new Date();
    const otp = await this.prisma.appOtp.findUnique({
      where: { staffCode: staff.code },
    });

    if (
      !otp ||
      otp.usedAt !== null ||
      otp.expiresAt.getTime() <= now.getTime()
    ) {
      this.logger.warn(`auth.otp.expired staff=${staff.code.trim()}`);
      throw new OtpExpiredException();
    }

    if (otp.attempts >= this.maxAttempts) {
      this.logger.warn(`auth.otp.attempts_exceeded staff=${staff.code.trim()}`);
      throw new OtpAttemptsExceededException();
    }

    if (otp.codeHash !== hashOtp(code)) {
      const attempts = otp.attempts + 1;

      await this.prisma.appOtp.update({
        where: { staffCode: staff.code },
        data: { attempts },
      });

      this.logger.warn(
        `auth.otp.invalid staff=${staff.code.trim()} remaining=${
          this.maxAttempts - attempts
        }`,
      );
      throw new OtpInvalidException(this.maxAttempts - attempts);
    }

    if (!force) {
      const active = await this.prisma.appSession.count({
        where: {
          staffCode: staff.code,
          revokedAt: null,
          expiresAt: { gt: now },
        },
      });

      if (active > 0) {
        this.logger.warn(
          `auth.login.blocked staff=${staff.code.trim()} reason=session_active`,
        );
        throw new SessionActiveException(staffId);
      }
    }

    const token = randomBytes(32).toString('base64url');
    const expiresAt = nextSessionCutoff(now, this.sessionCutoffHour);

    await this.prisma.$transaction([
      this.prisma.appSession.updateMany({
        where: { staffCode: staff.code, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.appSession.create({
        data: {
          token,
          staffCode: staff.code,
          expiresAt,
          userAgent: meta.userAgent?.slice(0, 255),
          ip: meta.ip?.slice(0, 64),
        },
      }),
      this.prisma.appOtp.update({
        where: { staffCode: staff.code },
        data: { usedAt: now },
      }),
      // 单设备登录：新设备登录时清掉旧设备的推送 token
      this.prisma.appDeviceToken.deleteMany({
        where: { staffCode: staff.code },
      }),
    ]);

    this.logger.log(
      `auth.login staff=${staff.code.trim()} ip=${meta.ip ?? '-'}`,
    );

    // 通知该工号的旧连接：会话已被新登录顶掉
    this.sessionEvents.revoked(staff.code);

    return {
      token,
      expiresAt: expiresAt.toISOString(),
      staff: this.toLoginStaff(staff),
    };
  }

  async logout(token: string | null): Promise<void> {
    if (!token) {
      throw new SessionInvalidException();
    }

    const session = await this.prisma.appSession.findUnique({
      where: { token },
      select: { staffCode: true },
    });

    await this.prisma.$transaction([
      this.prisma.appSession.deleteMany({ where: { token } }),
      // 登出后不再给该工号推送
      ...(session
        ? [
            this.prisma.appDeviceToken.deleteMany({
              where: { staffCode: session.staffCode },
            }),
          ]
        : []),
    ]);

    this.logger.log(`auth.logout staff=${session?.staffCode?.trim() ?? '-'}`);
  }

  private async findStaff(staffId: string): Promise<StaffRow | null> {
    const rows = await this.prisma.$queryRaw<StaffRow[]>`
      SELECT btrim(code) AS code, name1, name2, email, status, short_name
      FROM mn_staff
      WHERE btrim(code) = ${staffId}
      LIMIT 1
    `;

    return rows[0] ?? null;
  }

  private assertActive(staff: StaffRow): void {
    const status = staff.status?.trim().toUpperCase() ?? '';

    if (!this.activeStatuses.has(status)) {
      throw new StaffInactiveException(staff.code, staff.status);
    }
  }

  private toLoginStaff(staff: StaffRow): LoginStaff {
    const name = staff.name1?.trim() ?? '';
    const nameEn = staff.name2?.trim() || null;

    return {
      staffId: staff.code.trim(),
      name,
      nameEn,
      short_name: staff.short_name?.trim() || null,
      position: null,
      initials: deriveInitials(name, nameEn),
    };
  }
}

/** 旧表没有 initials：英文名取首字母，中文名取首字 */
function deriveInitials(name: string, nameEn: string | null): string {
  if (nameEn) {
    const parts = nameEn.split(/\s+/).filter(Boolean);

    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
  }

  return name[0] ?? '';
}
