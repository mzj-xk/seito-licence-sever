import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

/**
 * 登录验证码邮件。
 * `MAIL_ENABLED=false` 或缺少 MAIL_* 配置时不发信，只把验证码打到日志（本地开发用）。
 */
@Injectable()
export class MailService {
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

    if (enabled && host && user && password) {
      this.transporter = nodemailer.createTransport({
        host,
        port: config.get<number>('MAIL_PORT') ?? 587,
        secure: config.get<boolean>('MAIL_SECURE') ?? false,
        auth: { user, pass: password },
      });
      this.logger.log(`邮件通道已启用：${host}`);
      return;
    }

    this.transporter = null;
    this.logger.warn('MAIL_ENABLED=false 或 MAIL_* 未配置，验证码只写日志');
  }

  async sendOtp(to: string, code: string, ttlMinutes: number): Promise<void> {
    if (!this.transporter) {
      this.logger.warn(`[DEV] 验证码 ${code} → ${to}（${ttlMinutes} 分钟有效）`);
      return;
    }

    await this.transporter.sendMail({
      from: this.from,
      to,
      subject: `Seito Licence 登入驗證碼 ${code}`,
      text: [
        `您的登入驗證碼是：${code}`,
        `有效期 ${ttlMinutes} 分鐘，請勿轉發給他人。`,
        '',
        `Your Seito Licence login code is ${code}.`,
        `It expires in ${ttlMinutes} minutes.`,
      ].join('\n'),
    });
  }
}
