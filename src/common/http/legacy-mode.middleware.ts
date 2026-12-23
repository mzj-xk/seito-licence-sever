import type { ConfigService } from '@nestjs/config';
import type { NextFunction, Response } from 'express';
import { ErrorCode } from './error-codes.js';
import type { RequestWithTrace } from './request-with-trace.js';

/** 旧库迁移期间唯一放行的接口：健康检查 */
const ENABLED_PATHS = new Set([
  '/api/health',
  '/api/auth/otp/send',
  '/api/auth/otp/verify',
  '/api/auth/logout',
  '/api/jobs',
  '/api/models',
  '/api/clients',
  '/api/charge-rates',
  '/api/shops',
  '/api/shop-locations',
  '/api/staff',
]);

/** 工单详情 /api/jobs/{jobNumber} */
const ENABLED_PREFIXES = [
  '/api/jobs/',
  '/api/parts',
  '/api/shops/',
  '/api/hardware/',
  '/api/clients/',
  '/api/records/',
  '/api/devices/',
  '/api/push/',
  '/api/debug/',
];

/** 静态资源不是业务接口，调试时继续放行 */
const STATIC_PREFIXES = ['/uploads/', '/static/'];

/**
 * 旧库迁移熔断：默认所有业务接口返回 501，只有健康检查放行。
 * `LEGACY_MODE=false` 可整体关闭（回滚用）。
 * 逐步恢复某个接口时，把它加进 `ENABLED_PATHS`。
 */
export function legacyModeMiddleware(config: ConfigService) {
  return (req: RequestWithTrace, res: Response, next: NextFunction): void => {
    if (!config.get<boolean>('LEGACY_MODE')) {
      next();
      return;
    }

    // CORS 预检、静态资源不属于业务接口
    if (
      req.method === 'OPTIONS' ||
      STATIC_PREFIXES.some((prefix) => req.path.startsWith(prefix))
    ) {
      next();
      return;
    }

    const path = req.path.replace(/\/+$/, '') || '/';

    if (
      ENABLED_PATHS.has(path) ||
      ENABLED_PREFIXES.some((prefix) => path.startsWith(prefix))
    ) {
      next();
      return;
    }

    res.status(501).json({
      code: ErrorCode.NOT_IMPLEMENTED,
      message: 'Not implemented during legacy DB migration',
      data: null,
      traceId: req.traceId ?? '',
      timestamp: new Date().toISOString(),
    });
  };
}
