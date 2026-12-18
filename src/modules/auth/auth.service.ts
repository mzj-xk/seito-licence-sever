import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MailSendFailedException,
  OtpAttemptsExceededException,
  OtpExpiredException,
  OtpInvalidException,
  OtpSendCooldownException,
  SessionActiveException,
  StaffEmailMissingException,
  StaffNotFoundException,
} from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { MailService } from '../mail/mail.service.js';
import { AuthStore } from './auth.store.js';
import { SessionEvents } from './session-events.js';
import { buildOtpMail, resolveMailLanguage } from './otp-mail.js';
import {
  generateOtp,
  generateSessionToken,
  hashOtp,
  maskEmail,
  otpMatches,
} from './otp.js';

const OTP_LENGTH = 6;

export interface SendOtpResult {
  /** 脱敏后的收件邮箱，用于「已发送到 m***@seitopos.com」 */
  emailMasked: string;
  expiresAt: string;
  /** 冷却截止时间（ISO-8601）：客户端对它做倒计时，页面刷新也不丢进度 */
  cooldownEndsAt: string;
}

export interface LoginResult {
  token: string;
  expiresAt: string;
  staff: {
    staffId: string;
    name: string;
    nameEn: string | null;
    position: string | null;
    initials: string | null;
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly store: AuthStore,
    private readonly config: ConfigService,
    private readonly sessionEvents: SessionEvents,
  ) {}

  private get otpTtlMinutes(): number {
    return this.config.get<number>('OTP_TTL_MINUTES') ?? 10;
  }

  private get maxAttempts(): number {
    return this.config.get<number>('OTP_MAX_ATTEMPTS') ?? 5;
  }

  private get sessionTtlHours(): number {
    return this.config.get<number>('SESSION_TTL_HOURS') ?? 24;
  }

  private get resendCooldownSec(): number {
    return this.config.get<number>('OTP_RESEND_COOLDOWN_SEC') ?? 60;
  }

  /** 校验工号 → 生成 6 位验证码 → 发邮件（有效期 OTP_TTL_MINUTES） */
  async sendOtp(staffId: string, language?: string): Promise<SendOtpResult> {
    const staff = await this.prisma.staff.findUnique({ where: { staffId } });

    if (!staff || !staff.active) {
      throw new StaffNotFoundException(staffId);
    }

    if (!staff.email) {
      throw new StaffEmailMissingException(staffId);
    }

    // 重发冷却期：距上次发码不足 N 秒直接拒绝，且不顶掉已发出的码
    const existing = await this.store.findOtp(staffId);
    if (existing) {
      const cooldownEndsAt = new Date(
        existing.createdAt + this.resendCooldownSec * 1000,
      );
      const retryAfterSec = Math.ceil(
        (cooldownEndsAt.getTime() - Date.now()) / 1000,
      );
      if (retryAfterSec > 0) {
        throw new OtpSendCooldownException(retryAfterSec, cooldownEndsAt);
      }
    }

    const code = generateOtp(OTP_LENGTH);
    const expiresAt = Date.now() + this.otpTtlMinutes * 60_000;

    await this.store.saveOtp(staffId, {
      codeHash: hashOtp(code),
      expiresAt,
      attempts: 0,
      usedAt: null,
    });

    try {
      await this.mail.send({
        to: staff.email,
        ...buildOtpMail(code, this.otpTtlMinutes, resolveMailLanguage(language)),
      });
    } catch (error) {
      // 邮件没发出去就别留下这条码，否则用户会拿到一个永远收不到的验证码
      await this.store.deleteOtp(staffId);

      this.logger.error(
        `验证码邮件发送失败 staffId=${staffId} err=${(error as Error).message}`,
      );
      throw new MailSendFailedException(error);
    }

    return {
      emailMasked: maskEmail(staff.email),
      expiresAt: new Date(expiresAt).toISOString(),
      cooldownEndsAt: new Date(
        Date.now() + this.resendCooldownSec * 1000,
      ).toISOString(),
    };
  }

  /** 主动登出：删掉该 token 对应的会话 */
  async logout(token: string): Promise<void> {
    await this.store.deleteSession(token);
  }

  /**
   * 校验验证码 → 核销 → 签发 24h token。
   *
   * 单设备登录：若该工号已有活跃会话且 `force` 不为 true，返回 409200
   * （验证码**不核销**，用户确认后可用同一个码带 force=true 重试）。
   */
  async verifyOtp(
    staffId: string,
    code: string,
    force = false,
  ): Promise<LoginResult> {
    const staff = await this.prisma.staff.findUnique({ where: { staffId } });

    if (!staff || !staff.active) {
      throw new StaffNotFoundException(staffId);
    }

    const otp = await this.store.findOtp(staffId);

    if (!otp || otp.usedAt !== null) {
      throw new OtpExpiredException();
    }

    if (otp.attempts >= this.maxAttempts) {
      throw new OtpAttemptsExceededException();
    }

    if (!otpMatches(code, otp.codeHash)) {
      const attempts = otp.attempts + 1;
      await this.store.updateOtp(staffId, { attempts });

      throw new OtpInvalidException(this.maxAttempts - attempts);
    }

    // 验证码正确但已有活跃会话：先让客户端二次确认，不核销验证码
    if (!force && (await this.store.hasActiveSession(staffId))) {
      throw new SessionActiveException(staffId);
    }

    await this.store.updateOtp(staffId, { usedAt: Date.now() });

    const token = generateSessionToken();
    const expiresAt = Date.now() + this.sessionTtlHours * 3_600_000;

    await this.store.replaceSession(staffId, token, expiresAt);

    // 通知该工号的旧连接：会话已被新登录顶掉
    this.sessionEvents.revoked({
      staffId,
      reason: 'signed_in_elsewhere',
    });

    return {
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      staff: {
        staffId: staff.staffId,
        name: staff.name,
        nameEn: staff.nameEn,
        position: staff.position,
        initials: staff.initials,
      },
    };
  }
}
