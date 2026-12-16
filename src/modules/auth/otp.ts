import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** 生成固定长度的纯数字验证码（CSPRNG，不用 Math.random） */
export function generateOtp(length: number): string {
  const max = 10 ** length;

  return String(randomInt(0, max)).padStart(length, '0');
}

/** 只存哈希，内存里也不留明文 */
export function hashOtp(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export function otpMatches(code: string, codeHash: string): boolean {
  const actual = Buffer.from(hashOtp(code));
  const expected = Buffer.from(codeHash);

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** `frankie.chan@seitopos.com` → `f***@seitopos.com`，用于提示「发到哪个邮箱」 */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');

  if (!domain) {
    return '***';
  }

  return `${local.slice(0, 1)}***@${domain}`;
}

/** 32 字节随机 token，base64url（URL / header 里都安全） */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}
