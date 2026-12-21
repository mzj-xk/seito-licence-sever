import { describe, expect, it } from 'vitest';
import { BusinessException } from './business.exception.js';
import { assertAppOnly } from './app-only.js';
import type { RequestWithTrace } from './request-with-trace.js';

function request(headers: Record<string, string>): RequestWithTrace {
  return { headers } as unknown as RequestWithTrace;
}

describe('assertAppOnly', () => {
  it('App 请求（无 Origin）放行', () => {
    expect(() => assertAppOnly(request({}))).not.toThrow();
  });

  it('浏览器请求（带 Origin）返回 403 + 403100', () => {
    try {
      assertAppOnly(request({ origin: 'http://localhost:5173' }));
      throw new Error('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(BusinessException);
      expect((error as BusinessException).code).toBe(403100);
    }
  });
});
