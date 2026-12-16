import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * 邮件发送（AWS SES SMTP）。
 *
 * `MAIL_HOST` / `MAIL_USER` / `MAIL_PASSWORD` / `MAIL_FROM` 任一缺失时服务进入禁用态：
 * 构造不抛错，`send()` 抛 `MAIL_NOT_CONFIGURED`，避免静默丢邮件。
 */
@Injectable()
export class MailService implements OnModuleDestroy {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('MAIL_HOST');
    const user = this.config.get<string>('MAIL_USER');
    const password = this.config.get<string>('MAIL_PASSWORD');

    this.from = this.config.get<string>('MAIL_FROM') ?? '';

    if (!host || !user || !password || !this.from) {
      this.transporter = null;
      this.logger.warn('MAIL_* 未配置完整，邮件发送已禁用');
      return;
    }

    const secure = this.config.get<boolean>('MAIL_SECURE') ?? false;

    this.transporter = nodemailer.createTransport({
      host,
      port: this.config.get<number>('MAIL_PORT') ?? 587,
      // 465 走 TLS 包装；587/25/2587 走 STARTTLS，必须显式要求
      secure,
      requireTLS: !secure,
      auth: { user, pass: password },
      // 复用连接：首次握手慢，后续发信不再重复建连
      pool: true,
      maxConnections: 2,
      // 卡住时要尽快失败，别让登录请求一直挂着（前端 axios 超时 15s）
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });

    this.logger.log(`邮件通道已配置：${host}:${this.config.get<number>('MAIL_PORT')}`);
  }

  get enabled(): boolean {
    return this.transporter !== null;
  }

  /** 发送一封邮件，返回 messageId；未配置时抛错 */
  async send(mail: OutgoingMail): Promise<string> {
    if (!this.transporter) {
      throw new Error('MAIL_NOT_CONFIGURED');
    }

    const info = await this.transporter.sendMail({
      from: this.from,
      ...mail,
    });

    this.logger.log(`邮件已发送 to=${mail.to} messageId=${info.messageId}`);

    return info.messageId;
  }

  onModuleDestroy(): void {
    this.transporter?.close();
  }
}
