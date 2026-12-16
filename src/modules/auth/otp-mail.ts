import type { OutgoingMail } from '../mail/mail.service.js';

/**
 * 登录验证码邮件：中英双语，验证码用大字加粗单独成块。
 * 员工的语言偏好未知，所以不做三语，避免正文过长。
 */
export function buildOtpMail(
  code: string,
  ttlMinutes: number,
): Omit<OutgoingMail, 'to'> {
  const subject = `Seito Licence 登入驗證碼 ${code} / Sign-in code`;

  const text = [
    '你的 Seito Licence 登入驗證碼是：',
    '',
    `    ${code}`,
    '',
    `驗證碼 ${ttlMinutes} 分鐘內有效，請勿轉發給他人。`,
    '',
    'Your Seito Licence sign-in code is:',
    '',
    `    ${code}`,
    '',
    `The code is valid for ${ttlMinutes} minutes. Do not share it with anyone.`,
    '',
    '若你沒有嘗試登入，請忽略此郵件。',
    'If you did not try to sign in, please ignore this email.',
  ].join('\n');

  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;font-size:15px;line-height:1.6;color:#1f2937">
  <p style="margin:0 0 8px">你的 Seito Licence 登入驗證碼是：</p>
  <p style="margin:0 0 16px;font-size:32px;font-weight:700;letter-spacing:8px;color:#0d63a5">${code}</p>
  <p style="margin:0 0 24px;color:#6b7280;font-size:13px">
    驗證碼 ${ttlMinutes} 分鐘內有效，請勿轉發給他人。
  </p>

  <hr style="border:0;border-top:1px solid #e5e7eb;margin:24px 0" />

  <p style="margin:0 0 8px">Your Seito Licence sign-in code is:</p>
  <p style="margin:0 0 16px;font-size:32px;font-weight:700;letter-spacing:8px;color:#0d63a5">${code}</p>
  <p style="margin:0 0 24px;color:#6b7280;font-size:13px">
    The code is valid for ${ttlMinutes} minutes. Do not share it with anyone.
  </p>

  <p style="margin:0;color:#9ca3af;font-size:12px">
    若你沒有嘗試登入，請忽略此郵件。<br />
    If you did not try to sign in, please ignore this email.
  </p>
</div>`.trim();

  return { subject, text, html };
}
