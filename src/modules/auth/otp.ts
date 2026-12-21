import { createHash, randomInt } from 'node:crypto';

export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function hashOtp(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

/** `mikemai@seitopos.com` → `m***@seitopos.com` */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');

  if (at <= 0) {
    return '***';
  }

  return `${email[0]}***${email.slice(at)}`;
}
