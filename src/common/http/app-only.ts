import { BusinessException } from './business.exception.js';
import { ErrorCode } from './error-codes.js';
import type { RequestWithTrace } from './request-with-trace.js';

/**
 * 只允许 App 调用的接口：浏览器请求会带 `Origin`（CORS），App 的 HTTP 客户端不会。
 * Web 调试端不允许调用这类接口，命中直接 403 + 403100。
 */
export function assertAppOnly(req: RequestWithTrace): void {
  if (req.headers.origin) {
    throw new BusinessException(
      403,
      ErrorCode.FORBIDDEN,
      'This endpoint is App-only; Web calls are not allowed',
    );
  }
}
