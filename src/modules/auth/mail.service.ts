import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { buildOtpMail, type MailLanguage } from './otp-mail.js';

export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * 登录验证码邮件（AWS SES SMTP）。
 * `MAIL_ENABLED=false` 或 MAIL_* 不完整时不发信，只把验证码打到日志（本地开发用）。
 */
@Injectable()
export class MailService implements OnModuleDestroy {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(config: ConfigService) {
    const host = config.get<string>('MAIL_HOST');
    const user = config.get<string>('MAIL_USER');
    const password = config.get<string>('MAIL_PASSWORD');
    const enabled = config.get<boolean>('MAIL_ENABLED');

    this.from =
      config.get<string>('MAIL_FROM') ?? 'Seito Licence <no-reply@seito.online>';

    if (!enabled) {
      this.transporter = null;
      this.logger.warn('MAIL_ENABLED=false，验证码只写日志');
      return;
    }

    if (!host || !user || !password) {
      this.transporter = null;
      this.logger.warn('MAIL_* 未配置完整，验证码只写日志');
      return;
    }

    const secure = config.get<boolean>('MAIL_SECURE') ?? false;

    this.transporter = nodemailer.createTransport({
      host,
      port: config.get<number>('MAIL_PORT') ?? 587,
      // 465 走 TLS 包装；587/25/2587 走 STARTTLS，必须显式要求
      secure,
      requireTLS: !secure,
      auth: { user, pass: password },
      // 复用连接：首次握手慢，后续发信不再重复建连
      pool: true,
      maxConnections: 2,
      // 卡住时尽快失败，别让登录请求一直挂着
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });

    this.logger.log(
      `邮件通道已配置：${host}:${config.get<number>('MAIL_PORT')}`,
    );
  }

  async sendOtp(
    to: string,
    code: string,
    ttlMinutes: number,
    language: MailLanguage,
  ): Promise<void> {
    if (!this.transporter) {
      this.logger.warn(
        `[DEV] 验证码 ${code} → ${to}（${ttlMinutes} 分钟有效，${language}）`,
      );
      return;
    }

    const mail = buildOtpMail(code, ttlMinutes, language);

    const info = await this.transporter.sendMail({
      from: this.from,
      to,
      ...mail,
    });

    this.logger.log(`邮件已发送 to=${to} messageId=${info.messageId ?? ''}`);
  }

  onModuleDestroy(): void {
    this.transporter?.close();
  }
}
