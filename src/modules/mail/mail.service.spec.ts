import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MailService } from './mail.service.js';

const { sendMail, close } = vi.hoisted(() => ({
  sendMail: vi.fn(),
  close: vi.fn(),
}));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(() => ({ sendMail, close })),
  },
}));

const configured = {
  MAIL_HOST: 'email-smtp.ap-southeast-1.amazonaws.com',
  MAIL_PORT: 587,
  MAIL_SECURE: false,
  MAIL_USER: 'user',
  MAIL_PASSWORD: 'pass',
  MAIL_FROM: 'no-reply@seito.online',
};

function createService(config: Record<string, unknown>): MailService {
  return new MailService(new ConfigService(config));
}

describe('MailService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sendMail.mockResolvedValue({ messageId: '<id@seito.online>' });
  });

  it('MAIL_* 不全时禁用，发送直接报错而不是静默失败', async () => {
    const service = createService({ MAIL_HOST: configured.MAIL_HOST });

    expect(service.enabled).toBe(false);
    await expect(
      service.send({ to: 'a@b.com', subject: 's', text: 't' }),
    ).rejects.toThrow('MAIL_NOT_CONFIGURED');
  });

  it('配置完整时用 MAIL_FROM 作为发件人并返回 messageId', async () => {
    const service = createService(configured);

    expect(service.enabled).toBe(true);

    const messageId = await service.send({
      to: '106476001@qq.com',
      subject: '测试',
      text: '正文',
    });

    expect(sendMail).toHaveBeenCalledWith({
      from: configured.MAIL_FROM,
      to: '106476001@qq.com',
      subject: '测试',
      text: '正文',
    });
    expect(messageId).toBe('<id@seito.online>');
  });
});
