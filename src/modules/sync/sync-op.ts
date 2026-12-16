import { createHash } from 'node:crypto';

import type { StaffJobStatus } from '../../generated/prisma/client.js';

/** /sync/batch 支持的离线操作类型（v1：只含工单流转） */
export const SYNC_OP_TYPES = [
  'job.depart',
  'job.cancel_depart',
  'job.arrive',
  'job.cancel_arrive',
] as const;

export type SyncOpType = (typeof SYNC_OP_TYPES)[number];

export interface SyncOperation {
  opId: string;
  type: SyncOpType;
  clientTs?: string;
  payload: Record<string, unknown>;
}

export interface SyncOpResult {
  opId: string;
  code: number;
  message?: string;
}

/** staffJobStatus 迁移：from → to；`idempotentAt` 表示已是该状态时视为成功 */
export const SYNC_TRANSITIONS: Readonly<
  Record<
    SyncOpType,
    { from: StaffJobStatus; to: StaffJobStatus; idempotentAt: StaffJobStatus }
  >
> = {
  'job.depart': {
    from: 'PENDING',
    to: 'EN_ROUTE',
    idempotentAt: 'EN_ROUTE',
  },
  'job.cancel_depart': {
    from: 'EN_ROUTE',
    to: 'PENDING',
    idempotentAt: 'PENDING',
  },
  'job.arrive': { from: 'EN_ROUTE', to: 'ON_SITE', idempotentAt: 'ON_SITE' },
  'job.cancel_arrive': {
    from: 'ON_SITE',
    to: 'EN_ROUTE',
    idempotentAt: 'EN_ROUTE',
  },
};

/** payload 指纹：同 opId 不同 payload 判为 409100 */
export function payloadHash(payload: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(payload ?? {}))
    .digest('hex');
}
