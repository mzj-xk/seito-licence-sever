import type { Request } from 'express';

export interface RequestWithTrace extends Request {
  traceId: string;
  /** 由 SessionGuard 在 token 校验通过后写入 */
  staffId?: string;
}
