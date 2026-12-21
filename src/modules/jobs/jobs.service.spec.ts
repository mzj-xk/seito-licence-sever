import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { JobsService } from './jobs.service.js';

const baseRow = {
  job_number: '2505-01017 ',
  job_type: 'SC',
  status: 'O',
  act_staff: '0021322',
  create_staff: '0021000',
  client_code: 'S00982',
  problem: '收銀機無法開機',
  urgent: false,
  arr_est_time: null as Date | null,
  call_time: new Date('2025-05-18T01:28:00.000Z'),
  create_time: new Date('2025-05-18T01:28:47.411Z'),
  client_name1: '稻香-尖沙咀店',
  client_name2: null,
  client_type: 'S',
  office_code: 'C001',
  office_name1: '稻香集團',
  office_name2: null,
  staff_name1: '陳大文',
  staff_name2: null,
  creator_name1: '李小明',
  creator_name2: null,
};

function createService(rows: unknown[]) {
  const prisma = { $queryRaw: vi.fn().mockResolvedValue(rows) };
  return {
    service: new JobsService(prisma as unknown as PrismaService),
    prisma,
  };
}

describe('JobsService', () => {
  it('门店工单映射为 OPEN，并带门店/客户名', async () => {
    const { service } = createService([baseRow]);

    const result = await service.list({}, '0021322');

    expect(result.jobs).toEqual([
      {
        jobId: '2505-01017',
        jobNo: '2505-01017',
        jobType: 'SC',
        status: 'OPEN',
        legacyStatus: 'O',
        assigneeId: '0021322',
        assigneeName: '陳大文',
        createdById: '0021000',
        createdByName: '李小明',
        shopCode: 'S00982',
        shopName: '稻香-尖沙咀店',
        clientCode: 'C001',
        clientName: '稻香集團',
        problem: '收銀機無法開機',
        urgent: false,
        expectedArriveAt: null,
        callTime: '2025-05-18T01:28:00.000Z',
        createdAt: '2025-05-18T01:28:47.411Z',
        category: 'normal',
      },
    ]);
  });

  it('客户类型工单没有门店，client 取自身', async () => {
    const { service } = createService([
      {
        ...baseRow,
        client_code: 'C92065',
        client_type: 'C',
        office_code: null,
        client_name1: '某客戶',
        office_name1: null,
      },
    ]);

    const result = await service.list({}, '0021322');

    expect(result.jobs[0]?.shopCode).toBeNull();
    expect(result.jobs[0]?.shopName).toBeNull();
    expect(result.jobs[0]?.clientCode).toBe('C92065');
    expect(result.jobs[0]?.clientName).toBe('某客戶');
  });

  it('urgent 优先，其次当天预约为 booked_today', async () => {
    const { service } = createService([
      { ...baseRow, urgent: true },
      {
        ...baseRow,
        job_number: '2505-01018',
        arr_est_time: new Date(),
      },
      { ...baseRow, job_number: '2505-01019', status: 'F' },
    ]);

    const result = await service.list({}, '0021322');

    expect(result.jobs[0]?.category).toBe('urgent');
    expect(result.jobs[1]?.category).toBe('booked_today');
    expect(result.jobs[2]?.status).toBe('FINISHED');
  });

  it('today 使用当前工号与 OPEN 状态', async () => {
    const { service, prisma } = createService([]);

    await service.today(undefined, '0021322');

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });
});
