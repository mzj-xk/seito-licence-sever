import { randomUUID } from 'node:crypto';
import type { NextFunction, Response } from 'express';
import type { RequestWithTrace } from './request-with-trace.js';

export const TRACE_ID_HEADER = 'X-Trace-Id';

export function traceIdMiddleware(
  req: RequestWithTrace,
  res: Response,
  next: NextFunction,
): void {
  const incoming = req.header(TRACE_ID_HEADER);
  const traceId = incoming && incoming.length <= 128 ? incoming : randomUUID();

  req.traceId = traceId;
  res.setHeader(TRACE_ID_HEADER, traceId);
  next();
}
