import { describe, expect, it } from 'vitest';
import { buildOtpMail, resolveMailLanguage } from './otp-mail.js';

describe('resolveMailLanguage', () => {
  it('识别简中 / 繁中 / 英文', () => {
    expect(resolveMailLanguage('zh-CN')).toBe('zh-CN');
    expect(resolveMailLanguage('zh-Hant')).toBe('zh-TW');
    expect(resolveMailLanguage('en-US')).toBe('en');
  });

  it('空值或无法识别回退繁中', () => {
    expect(resolveMailLanguage(undefined)).toBe('zh-TW');
    expect(resolveMailLanguage('fr')).toBe('zh-TW');
    expect(resolveMailLanguage('zh')).toBe('zh-TW');
  });
});

describe('buildOtpMail', () => {
  it('按语言生成主题与验证码', () => {
    const tw = buildOtpMail('123456', 10, 'zh-TW');
    expect(tw.subject).toContain('登入驗證碼');
    expect(tw.html).toContain('123456');

    const cn = buildOtpMail('123456', 10, 'zh-CN');
    expect(cn.subject).toContain('登录验证码');

    const en = buildOtpMail('123456', 10, 'en');
    expect(en.subject).toContain('sign-in code');
  });
});
