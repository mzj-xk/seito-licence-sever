/**
 * 用后端真实的 MailService 发一封测试邮件（走 AppModule 的 DI 与 .env 配置）。
 *
 * 用法：
 *   npm run build
 *   node scripts/send-test-mail.mjs 收件人@example.com
 */
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { MailService } from '../dist/modules/mail/mail.service.js';

const to = process.argv[2];

if (!to) {
  console.error('用法: node scripts/send-test-mail.mjs <收件人邮箱>');
  process.exit(1);
}

const app = await NestFactory.createApplicationContext(AppModule, {
  logger: ['error', 'warn', 'log'],
});

try {
  const mail = app.get(MailService);

  if (!mail.enabled) {
    console.error('MAIL_* 未配置完整，未发送');
    process.exitCode = 1;
  } else {
    const messageId = await mail.send({
      to,
      subject: 'Seito Licence 邮件通道测试',
      text: [
        '这是一封来自 seito-licence-server 的测试邮件。',
        '',
        '如果你收到这封信，说明后端 SES SMTP 配置可用。',
        `发送时间：${new Date().toISOString()}`,
      ].join('\n'),
    });

    console.log(`已发送到 ${to}，messageId=${messageId}`);
  }
} finally {
  await app.close();
}
