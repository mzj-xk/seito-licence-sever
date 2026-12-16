import type { JobCategory } from './job-category.js';

export const JobEventType = {
  Created: 'job.created',
  /** 字段编辑、负责人状态变更 */
  Updated: 'job.updated',
  /** 工单被取消（status → CANCELLED） */
  Cancelled: 'job.cancelled',
  /** 工单完成（status → COMPLETED） */
  Completed: 'job.completed',
  /** 已取消/已完成的工单被重开（status → OPEN） */
  Reopened: 'job.reopened',
  /** 预留：真删除接口未实现 */
  Deleted: 'job.deleted',
  /** 预留：转派接口未实现 */
  Reassigned: 'job.reassigned',
} as const;

export type JobEventType = (typeof JobEventType)[keyof typeof JobEventType];

/**
 * 事件携带的结构化数据。**不含任何文案**，也不含客户信息
 * （店名、地址、联系人、电话），接收方按 `type` 自行组装通知文本，
 * 需要更多字段时按 `data.jobId` 重新拉取详情。
 */
export interface JobEventData {
  jobId: string;
  jobNo: string;
  assigneeId: string;
  category: JobCategory;
}

/**
 * CloudEvents 1.0 信封。
 * `type` 取简短值（如 `job.created`），接入事件总线时可升级为
 * 反向域名形式 `com.seito.licence.job.created`。
 */
export interface JobCloudEvent {
  specversion: '1.0';
  id: string;
  source: string;
  type: JobEventType;
  subject: string;
  time: string;
  /** CloudEvents 扩展属性：链路追踪 ID */
  traceid: string;
  data: JobEventData;
}

export const JOB_EVENT_SOURCE = 'seito-licence-server';

export interface BuildJobCloudEventInput {
  type: JobEventType;
  jobId: string;
  jobNo: string;
  assigneeId: string;
  category: JobCategory;
  traceId: string;
  /** 可注入以便测试；默认取当前时间 */
  time?: Date;
  /** 可注入以便测试；默认生成 UUID */
  id?: string;
}

export function buildJobCloudEvent(
  input: BuildJobCloudEventInput,
): JobCloudEvent {
  return {
    specversion: '1.0',
    id: input.id ?? crypto.randomUUID(),
    source: JOB_EVENT_SOURCE,
    type: input.type,
    subject: input.jobId,
    time: (input.time ?? new Date()).toISOString(),
    traceid: input.traceId,
    data: {
      jobId: input.jobId,
      jobNo: input.jobNo,
      assigneeId: input.assigneeId,
      category: input.category,
    },
  };
}
