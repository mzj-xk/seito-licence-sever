import { describe, expect, it } from 'vitest';
import type { RequestWithTrace } from './request-with-trace.js';
import { assertWebOnly } from './web-only.js';

function request(headers: Record<string, string>): RequestWithTrace {
  return { headers } as unknown as RequestWithTrace;
}

describe('assertWebOnly', () => {
  it('浏览器请求（带 Origin）放行', () => {
    expect(() =>
      assertWebOnly(request({ origin: 'http://localhost:5173' })),
    ).not.toThrow();
  });

  it('App 请求（无 Origin）返回 403 + 403100', () => {
    expect(() => assertWebOnly(request({}))).toThrowError(
      expect.objectContaining({ code: 403100 }),
    );
  });
});
