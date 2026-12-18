import type { OutgoingMail } from '../mail/mail.service.js';

/** 邮件语言：暂只支持简中 / 繁中 / 英文 */
export type MailLanguage = 'zh-CN' | 'zh-TW' | 'en';

const DEFAULT_LANGUAGE: MailLanguage = 'zh-TW';

/**
 * 解析客户端传来的语言参数：空值或无法识别一律回退繁中。
 * 宽松匹配 zh-CN / zh-Hans、zh-TW / zh-Hant / zh-HK / zh-MO、en / en-US 这类写法；
 * 裸 `zh` 属于无法判断简繁的情况，也回退繁中。
 */
export function resolveMailLanguage(input?: string | null): MailLanguage {
  const lang = input?.trim().toLowerCase().replace('_', '-');

  if (!lang) {
    return DEFAULT_LANGUAGE;
  }

  if (lang.startsWith('en')) {
    return 'en';
  }

  if (
    lang === 'zh-hant' ||
    lang === 'zh-tw' ||
    lang === 'zh-hk' ||
    lang === 'zh-mo'
  ) {
    return 'zh-TW';
  }

  if (lang === 'zh-hans' || lang === 'zh-cn' || lang === 'zh-sg') {
    return 'zh-CN';
  }

  return DEFAULT_LANGUAGE;
}

interface OtpMailCopy {
  subject: (code: string) => string;
  lead: string;
  validity: (ttlMinutes: number) => string;
  ignore: string;
}

const COPY: Record<MailLanguage, OtpMailCopy> = {
  'zh-CN': {
    subject: (code) => `Seito Licence 登录验证码 ${code}`,
    lead: '你的 Seito Licence 登录验证码是：',
    validity: (ttl) => `验证码 ${ttl} 分钟内有效，请勿转发给他人。`,
    ignore: '如果你没有尝试登录，请忽略此邮件。',
  },
  'zh-TW': {
    subject: (code) => `Seito Licence 登入驗證碼 ${code}`,
    lead: '你的 Seito Licence 登入驗證碼是：',
    validity: (ttl) => `驗證碼 ${ttl} 分鐘內有效，請勿轉發給他人。`,
    ignore: '若你沒有嘗試登入，請忽略此郵件。',
  },
  en: {
    subject: (code) => `Seito Licence sign-in code ${code}`,
    lead: 'Your Seito Licence sign-in code is:',
    validity: (ttl) => `The code is valid for ${ttl} minutes. Do not share it with anyone.`,
    ignore: 'If you did not try to sign in, please ignore this email.',
  },
};

/**
 * 登录验证码邮件：按请求语言出单语版本，版式与原双语版一致
 * （验证码大字加粗单独成块，说明小字灰显）。
 */
export function buildOtpMail(
  code: string,
  ttlMinutes: number,
  language: MailLanguage = DEFAULT_LANGUAGE,
): Omit<OutgoingMail, 'to'> {
  const copy = COPY[language];
  const subject = copy.subject(code);

  const text = [
    copy.lead,
    '',
    `    ${code}`,
    '',
    copy.validity(ttlMinutes),
    '',
    copy.ignore,
  ].join('\n');

  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;font-size:15px;line-height:1.6;color:#1f2937">
  <p style="margin:0 0 8px">${copy.lead}</p>
  <p style="margin:0 0 16px;font-size:32px;font-weight:700;letter-spacing:8px;color:#0d63a5">${code}</p>
  <p style="margin:0 0 24px;color:#6b7280;font-size:13px">
    ${copy.validity(ttlMinutes)}
  </p>
  <p style="margin:0;color:#9ca3af;font-size:12px">
    ${copy.ignore}
  </p>
</div>`.trim();

  return { subject, text, html };
}
