import { describe, expect, it } from 'vitest';
import { mapJobChange } from './job-db-events.js';

const relation = {
  tag: 'relation' as const,
  relationOid: 1,
  schema: 'public',
  name: 'li_job_order',
  replicaIdentity: 'full' as const,
  columns: [],
  keyColumns: ['job_number'],
};

describe('mapJobChange', () => {
  it('insert → job.created', () => {
    const change = mapJobChange({
      tag: 'insert',
      relation,
      new: { job_number: '2612-00001 ', act_staff: '0001018 ' },
    });

    expect(change).toEqual({
      type: 'job.created',
      jobNo: '2612-00001',
      assigneeId: '0001018',
    });
  });

  it('update 换人 → job.reassigned', () => {
    const change = mapJobChange({
      tag: 'update',
      relation,
      key: { job_number: '2612-00001' },
      old: { job_number: '2612-00001', act_staff: '0001018' },
      new: { job_number: '2612-00001', act_staff: '0001234' },
    });

    expect(change).toEqual({
      type: 'job.reassigned',
      jobNo: '2612-00001',
      assigneeId: '0001234',
      fromAssigneeId: '0001018',
      toAssigneeId: '0001234',
    });
  });

  it('update 不换人 → job.updated', () => {
    const change = mapJobChange({
      tag: 'update',
      relation,
      key: { job_number: '2612-00001' },
      old: { job_number: '2612-00001', act_staff: '0001018' },
      new: { job_number: '2612-00001', act_staff: '0001018' },
    });

    expect(change?.type).toBe('job.updated');
  });

  it('delete → job.deleted', () => {
    const change = mapJobChange({
      tag: 'delete',
      relation,
      key: { job_number: '2612-00001' },
      old: { job_number: '2612-00001', act_staff: '0001018' },
    });

    expect(change?.type).toBe('job.deleted');
    expect(change?.jobNo).toBe('2612-00001');
  });

  it('其它表返回 null', () => {
    const change = mapJobChange({
      tag: 'insert',
      relation: { ...relation, name: 'li_client' },
      new: { job_number: 'x' },
    });

    expect(change).toBeNull();
  });
});
