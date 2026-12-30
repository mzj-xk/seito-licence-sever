import { Logger } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import type { RequestWithTrace } from '../http/request-with-trace.js';

const logger = new Logger('HTTP');

/** 超过该耗时的请求按 WARN 记录 */
const SLOW_REQUEST_MS = 1000;

/**
 * 每个 HTTP 请求一行：`POST /api/records/submit 201 183ms {"traceId":"…","staff":"…"}`。
 * 5xx 记 ERROR、4xx 记 WARN、其余 LOG。不记录请求体/头（避免 token、验证码入日志）。
 */
export function requestLogMiddleware(
  req: RequestWithTrace,
  res: Response,
  next: NextFunction,
): void {
  const started = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - started;
    const staff = req.staffId?.trim();
    const meta = JSON.stringify({
      traceId: req.traceId,
      ...(staff ? { staff } : {}),
    });
    const line = `${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms ${meta}`;

    if (res.statusCode >= 500) {
      logger.error(line);
    } else if (res.statusCode >= 400 || duration >= SLOW_REQUEST_MS) {
      logger.warn(line);
    } else {
      logger.log(line);
    }
  });

  next();
}
