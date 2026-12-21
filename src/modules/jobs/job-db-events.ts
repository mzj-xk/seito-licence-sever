import type { Message } from 'pg-logical-replication/dist/output-plugins/pgoutput/pgoutput.types.js';

export type JobChangeType =
  | 'job.created'
  | 'job.updated'
  | 'job.reassigned'
  | 'job.deleted';

export interface JobChange {
  type: JobChangeType;
  jobNo: string;
  assigneeId: string | null;
  fromAssigneeId?: string | null;
  toAssigneeId?: string | null;
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * 把 `pgoutput` 的变更消息映射成业务事件。
 * - insert → job.created
 * - update：负责人变化 → job.reassigned，否则 job.updated
 * - delete → job.deleted
 * 其它表/消息类型返回 null。
 */
export function mapJobChange(log: Message): JobChange | null {
  if (
    log.tag !== 'insert' &&
    log.tag !== 'update' &&
    log.tag !== 'delete'
  ) {
    return null;
  }

  if (log.relation.schema !== 'public' || log.relation.name !== 'li_job_order') {
    return null;
  }

  if (log.tag === 'insert') {
    const jobNo = text(log.new.job_number);

    return jobNo
      ? {
          type: 'job.created',
          jobNo,
          assigneeId: text(log.new.act_staff),
        }
      : null;
  }

  if (log.tag === 'delete') {
    const jobNo = text(log.old?.job_number) ?? text(log.key?.job_number);

    return jobNo
      ? {
          type: 'job.deleted',
          jobNo,
          assigneeId: text(log.old?.act_staff),
        }
      : null;
  }

  const jobNo = text(log.new.job_number);

  if (!jobNo) {
    return null;
  }

  const oldAssignee =
    text(log.old?.act_staff) ?? text(log.key?.act_staff);
  const newAssignee = text(log.new.act_staff);

  if (oldAssignee && newAssignee && oldAssignee !== newAssignee) {
    return {
      type: 'job.reassigned',
      jobNo,
      assigneeId: newAssignee,
      fromAssigneeId: oldAssignee,
      toAssigneeId: newAssignee,
    };
  }

  return {
    type: 'job.updated',
    jobNo,
    assigneeId: newAssignee,
  };
}
