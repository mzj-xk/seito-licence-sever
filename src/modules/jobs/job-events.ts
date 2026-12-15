import type { JobCategory } from './job-category.js';

export const JobEventType = {
  Created: 'job.created',
  Updated: 'job.updated',
  Deleted: 'job.deleted',
  Reassigned: 'job.reassigned',
} as const;

export type JobEventType = (typeof JobEventType)[keyof typeof JobEventType];

/**
 * 推送消息体，与 docs/03-api-contract.md §9 的 FCM data 结构保持一致，
 * WebSocket 直接推同一份 payload。
 */
export interface JobEventPayload {
  type: JobEventType;
  jobId: string;
  jobNo: string;
  summary: string;
  traceId: string;
  assigneeId: string;
  category: JobCategory;
  timestamp: string;
}
