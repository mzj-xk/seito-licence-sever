import { JobStatus } from '../../generated/prisma/enums.js';

/**
 * 后台允许的状态流转（App 侧的出发/到场走 /sync/batch，不在此列）：
 * OPEN → COMPLETED | CANCELLED
 * COMPLETED / CANCELLED → OPEN（重开）
 */
export const ALLOWED_STATUS_TRANSITIONS: Readonly<
  Record<JobStatus, readonly JobStatus[]>
> = {
  OPEN: ['COMPLETED', 'CANCELLED'],
  COMPLETED: ['OPEN'],
  CANCELLED: ['OPEN'],
};

export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}
