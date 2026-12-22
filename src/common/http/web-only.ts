import { BusinessException } from './business.exception.js';
import { ErrorCode } from './error-codes.js';
import type { RequestWithTrace } from './request-with-trace.js';

/**
 * 只允许 Web 调试端调用的接口：浏览器请求会带 `Origin`（CORS），
 * App 的 HTTP 客户端不会带。App 调用直接 403 + 403100。
 */
export function assertWebOnly(req: RequestWithTrace): void {
  if (!req.headers.origin) {
    throw new BusinessException(
      403,
      ErrorCode.FORBIDDEN,
      'This endpoint is Web-only; App calls are not allowed',
    );
  }
}
