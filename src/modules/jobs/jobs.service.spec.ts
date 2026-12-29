import { describe, expect, it, vi } from 'vitest';
import {
  ClientNotFoundException,
  GeofenceRejectedException,
  JobNotFoundException,
  JobNotOpenException,
  JobStateInvalidException,
  StaffNotFoundException,
} from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { GeofenceService } from '../geofence/geofence.service.js';
import { JobsService } from './jobs.service.js';

const baseRow = {
  job_number: '2505-01017 ',
  job_type: 'SC',
  action_type: 'ON',
  status: 'O',
  act_staff: '0021322',
  create_staff: '0021000',
  client_code: 'S00982',
  problem: '收銀機無法開機',
  urgent: false,
  arr_est_time: null as Date | null,
  call_time: new Date('2025-05-18T01:28:00.000Z'),
  create_time: new Date('2025-05-18T01:28:47.411Z'),
  closed_on: null as Date | null,
  client_name1: '稻香-尖沙咀店',
  client_name2: null,
  shop_address: '尖沙咀彌敦道63號',
  shop_contact: '陳生',
  shop_tel: '+852 2123 4567',
  client_type: 'S',
  client_warranty_end: '2099-12-31' as string | null,
  client_warranty_type: 'SH' as string | null,
  client_grace_days: 0 as number | null,
  client_stop_service_open: false as boolean | null,
  office_code: 'C001',
  office_name1: '稻香集團',
  office_name2: null,
  staff_name1: '陳大文',
  staff_name2: null,
  creator_name1: '李小明',
  creator_name2: null,
  st_status: null as string | null,
  st_departed_at: null as Date | null,
  st_arrived_at: null as Date | null,
  st_arrived_lat: null as number | null,
  st_arrived_lng: null as number | null,
  shop_lat: null as number | null,
  shop_lng: null as number | null,
  shop_coord_system: 'GCJ02' as string | null,
};

function createGeofence(
  overrides: {
    assertArrival?: ReturnType<typeof vi.fn>;
  } = {},
): GeofenceService {
  return {
    radiusM: 100,
    assertArrival:
      overrides.assertArrival ?? vi.fn().mockResolvedValue(undefined),
  } as unknown as GeofenceService;
}

function createService(rows: unknown[]) {
  const prisma = {
    $queryRaw: vi
      .fn()
      .mockResolvedValueOnce(rows)
      .mockResolvedValueOnce([{ count: rows.length }]),
  };
  return {
    service: new JobsService(
      prisma as unknown as PrismaService,
      createGeofence(),
    ),
    prisma,
  };
}

function createServiceRaw(responses: unknown[][]) {
  const queryRaw = vi.fn();

  for (const response of responses) {
    queryRaw.mockResolvedValueOnce(response);
  }

  return {
    service: new JobsService(
      { $queryRaw: queryRaw } as unknown as PrismaService,
      createGeofence(),
    ),
    queryRaw,
  };
}

describe('JobsService', () => {
  it('已关闭工单返回 closedOn（今天已完成）', async () => {
    const { service } = createService([
      {
        ...baseRow,
        status: 'C',
        closed_on: new Date('2026-12-28T03:30:00.000Z'),
      },
    ]);

    const result = await service.list({ status: 'CLOSED' }, '0021322');

    expect(result.jobs[0]?.status).toBe('CLOSED');
    expect(result.jobs[0]?.closedOn).toBe('2026-12-27T19:30:00.000Z');
  });

  it('门店工单映射为 OPEN，并带门店/客户名', async () => {
    const { service } = createService([baseRow]);

    const result = await service.list({}, '0021322');

    expect(result.total).toBe(1);
    expect(result.jobs).toEqual([
      {
        jobId: '2505-01017',
        jobNo: '2505-01017',
        jobType: 'SC',
        actionType: 'ON',
        status: 'OPEN',
        problem: '收銀機無法開機',
        expectedArriveAt: null,
        createdAt: '2025-05-17T17:28:47.411Z',
        category: 'normal',
        shop: {
          shopCode: 'S00982',
          name: '稻香-尖沙咀店',
          address1: '尖沙咀彌敦道63號',
          address2: null,
          address3: null,
          contact: '陳生',
          tel: '+852 2123 4567',
          lat: null,
          lng: null,
          coordSystem: 'GCJ02',
        },
        client: { clientCode: 'C001', name: '稻香集團' },
        assignee: {
          staffId: '0021322',
          name: '陳大文',
          nameEn: null,
          position: null,
          initials: '陳',
        },
        myStatus: 'pending',
        priority: 'NORMAL',
        updatedAt: '2025-05-17T17:28:47.411Z',
        closedOn: null,
        bookingStartInMin: null,
        distanceHintM: null,
        maintenanceType: null,
        maintenanceNote: null,
        maintenanceAt: null,
        createdById: '0021000',
        createdByName: '李小明',
        departedAt: null,
        arrivedAt: null,
        arrivedLat: null,
        arrivedLng: null,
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

    expect(result.jobs[0]?.shop.shopCode).toBe('');
    expect(result.jobs[0]?.shop.name).toBe('某客戶');
    expect(result.jobs[0]?.client.clientCode).toBe('C92065');
    expect(result.jobs[0]?.client.name).toBe('某客戶');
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
    expect(result.jobs[2]?.status).toBe('FOLLOWING');
  });

  it('没有保养的客户返回 no_ma，且优先于 booked_future', async () => {
    const { service } = createService([
      { ...baseRow, client_warranty_end: null },
      {
        ...baseRow,
        job_number: '2505-01022',
        client_warranty_end: '2020-01-01',
      },
      { ...baseRow, job_number: '2505-01023', client_stop_service_open: true },
      {
        ...baseRow,
        job_number: '2505-01024',
        client_warranty_type: 'PC',
        arr_est_time: new Date(Date.now() + 2 * 86_400_000),
      },
    ]);

    const result = await service.list({}, '0021322');

    expect(result.jobs.map((job) => job.category)).toEqual([
      'no_ma',
      'no_ma',
      'no_ma',
      'no_ma',
    ]);
  });

  it('保养期内到期日加宽限期仍算有效', async () => {
    const yesterday = new Date(Date.now() - 86_400_000)
      .toISOString()
      .slice(0, 10);
    const { service } = createService([
      {
        ...baseRow,
        client_warranty_end: yesterday,
        client_grace_days: 30,
      },
    ]);

    const result = await service.list({}, '0021322');

    expect(result.jobs[0]?.category).toBe('normal');
  });

  it('预约在未来的单返回 booked_future，过期预约回落到 normal', async () => {
    const { service } = createService([
      {
        ...baseRow,
        job_number: '2505-01020',
        arr_est_time: new Date(Date.now() + 2 * 86_400_000),
      },
      {
        ...baseRow,
        job_number: '2505-01021',
        arr_est_time: new Date(Date.now() - 2 * 86_400_000),
      },
    ]);

    const result = await service.list({}, '0021322');

    expect(result.jobs[0]?.category).toBe('booked_future');
    expect(result.jobs[1]?.category).toBe('normal');
  });

  it('listAll 不按工号过滤，返回分页信息', async () => {
    const { service } = createServiceRaw([
      [baseRow, { ...baseRow, job_number: '2505-01018 ' }],
      [{ count: 42 }],
    ]);

    const result = await service.listAll({ limit: 2, offset: 4 });

    expect(result.total).toBe(42);
    expect(result.limit).toBe(2);
    expect(result.offset).toBe(4);
    expect(result.jobs).toHaveLength(2);
  });

  it('listAll 的 limit 超过上限按 200 处理', async () => {
    const { service } = createServiceRaw([[], [{ count: 0 }]]);

    const result = await service.listAll({ limit: 999 });

    expect(result.limit).toBe(200);
  });

  it('listAll 支持状态筛选', async () => {
    const { service } = createServiceRaw([
      [{ ...baseRow, status: 'C' }],
      [{ count: 1 }],
    ]);

    const result = await service.listAll({ status: 'CLOSED' });

    expect(result.jobs[0]?.status).toBe('CLOSED');
    expect(result.total).toBe(1);
  });

  it('detail 按 job_number 返回一条', async () => {
    const { service } = createService([baseRow]);

    const result = await service.detail('2505-01017');

    expect(result.jobNo).toBe('2505-01017');
    expect(result.shop.contact).toBe('陳生');
  });

  it('detail 查不到时抛 JobNotFoundException', async () => {
    const { service } = createService([]);

    await expect(service.detail('NOPE')).rejects.toBeInstanceOf(
      JobNotFoundException,
    );
  });

  describe('负责人进度（App P05）', () => {
    function createStatusService(
      jobRows: unknown[],
      current: unknown,
      detailRow: unknown,
      geofence: GeofenceService = createGeofence(),
    ) {
      const prisma = {
        $queryRaw: vi.fn(),
        appJobStaffStatus: {
          findUnique: vi.fn().mockResolvedValue(current),
          upsert: vi.fn().mockResolvedValue({}),
        },
      };
      prisma.$queryRaw
        .mockResolvedValueOnce(jobRows)
        .mockResolvedValueOnce([detailRow]);

      return {
        service: new JobsService(prisma as unknown as PrismaService, geofence),
        prisma,
        geofence,
      };
    }

    it('PENDING → EN_ROUTE 写出发时间', async () => {
      const { service, prisma } = createStatusService(
        [{ job_number: '2505-01017', status: 'O' }],
        null,
        { ...baseRow, st_status: 'EN_ROUTE' },
      );

      const result = await service.updateStaffStatus(
        '2505-01017',
        { status: 'EN_ROUTE' },
        '0021322',
      );

      expect(result.myStatus).toBe('enRoute');
      const args = prisma.appJobStaffStatus.upsert.mock.calls[0]?.[0] as {
        create: { status: string; departedAt: Date | null };
      };
      expect(args.create.status).toBe('EN_ROUTE');
      expect(args.create.departedAt).toBeInstanceOf(Date);
    });

    it('EN_ROUTE → ON_SITE 写到达时间与坐标', async () => {
      const { service, prisma } = createStatusService(
        [{ job_number: '2505-01017', status: 'O' }],
        {
          status: 'EN_ROUTE',
          departedAt: new Date('2026-12-21T07:00:00.000Z'),
          arrivedAt: null,
          arrivedLat: null,
          arrivedLng: null,
        },
        { ...baseRow, st_status: 'ON_SITE' },
      );

      await service.updateStaffStatus(
        '2505-01017',
        { status: 'ON_SITE', lat: 22.2989, lng: 114.1723 },
        '0021322',
      );

      const args = prisma.appJobStaffStatus.upsert.mock.calls[0]?.[0] as {
        update: { arrivedAt: Date | null; arrivedLat: number | null };
      };
      expect(args.update.arrivedAt).toBeInstanceOf(Date);
      expect(args.update.arrivedLat).toBe(22.2989);
    });

    it('ON_SITE → PENDING 属于非法迁移', async () => {
      const { service } = createStatusService(
        [{ job_number: '2505-01017', status: 'O' }],
        {
          status: 'ON_SITE',
          departedAt: null,
          arrivedAt: new Date(),
          arrivedLat: 22.3,
          arrivedLng: 114.1,
        },
        baseRow,
      );

      await expect(
        service.updateStaffStatus(
          '2505-01017',
          { status: 'PENDING' },
          '0021322',
        ),
      ).rejects.toBeInstanceOf(JobStateInvalidException);
    });

    it('目标与当前相同视为幂等，不写库', async () => {
      const { service, prisma } = createStatusService(
        [{ job_number: '2505-01017', status: 'O' }],
        {
          status: 'EN_ROUTE',
          departedAt: new Date(),
          arrivedAt: null,
          arrivedLat: null,
          arrivedLng: null,
        },
        { ...baseRow, st_status: 'EN_ROUTE' },
      );

      const result = await service.updateStaffStatus(
        '2505-01017',
        { status: 'EN_ROUTE' },
        '0021322',
      );

      expect(result.myStatus).toBe('enRoute');
      expect(prisma.appJobStaffStatus.upsert).not.toHaveBeenCalled();
    });

    it('已关闭的工单不允许改负责人进度（403102）', async () => {
      const { service } = createStatusService(
        [{ job_number: '2505-01017', status: 'C' }],
        null,
        baseRow,
      );

      await expect(
        service.updateStaffStatus(
          '2505-01017',
          { status: 'EN_ROUTE' },
          '0021322',
        ),
      ).rejects.toBeInstanceOf(JobNotOpenException);
    });

    it('非 open 工单即使目标与当前相同也拒绝', async () => {
      const { service, prisma } = createStatusService(
        [{ job_number: '2505-01017', status: 'F' }],
        {
          status: 'ON_SITE',
          departedAt: null,
          arrivedAt: null,
          arrivedLat: null,
          arrivedLng: null,
        },
        baseRow,
      );

      await expect(
        service.updateStaffStatus(
          '2505-01017',
          { status: 'ON_SITE' },
          '0021322',
        ),
      ).rejects.toBeInstanceOf(JobNotOpenException);
      expect(prisma.appJobStaffStatus.upsert).not.toHaveBeenCalled();
    });

    it('围栏开启时 ON_SITE 用门店编号做距离校验', async () => {
      const assertArrival = vi.fn().mockResolvedValue(undefined);
      const { service } = createStatusService(
        [{ job_number: '2505-01017', status: 'O', client_code: 'S00982' }],
        {
          status: 'EN_ROUTE',
          departedAt: new Date(),
          arrivedAt: null,
          arrivedLat: null,
          arrivedLng: null,
        },
        { ...baseRow, st_status: 'ON_SITE' },
        createGeofence({ assertArrival }),
      );

      await service.updateStaffStatus(
        '2505-01017',
        { status: 'ON_SITE', lat: 22.2989, lng: 114.1723 },
        '0021322',
      );

      expect(assertArrival).toHaveBeenCalledWith('2505-01017', 'S00982', {
        status: 'ON_SITE',
        lat: 22.2989,
        lng: 114.1723,
      });
    });

    it('围栏拒绝时冒泡 403101，且不写库', async () => {
      const assertArrival = vi
        .fn()
        .mockRejectedValue(
          new GeofenceRejectedException(150, 100, { lat: 22.3, lng: 114.1 }),
        );
      const { service, prisma } = createStatusService(
        [{ job_number: '2505-01017', status: 'O', client_code: 'S00982' }],
        {
          status: 'EN_ROUTE',
          departedAt: new Date(),
          arrivedAt: null,
          arrivedLat: null,
          arrivedLng: null,
        },
        { ...baseRow, st_status: 'ON_SITE' },
        createGeofence({ assertArrival }),
      );

      await expect(
        service.updateStaffStatus(
          '2505-01017',
          { status: 'ON_SITE', lat: 22.3, lng: 114.1 },
          '0021322',
        ),
      ).rejects.toBeInstanceOf(GeofenceRejectedException);
      expect(prisma.appJobStaffStatus.upsert).not.toHaveBeenCalled();
    });

    it('非到場迁移不触发围栏校验', async () => {
      const assertArrival = vi.fn();
      const { service } = createStatusService(
        [{ job_number: '2505-01017', status: 'O', client_code: 'S00982' }],
        {
          status: 'PENDING',
          departedAt: null,
          arrivedAt: null,
          arrivedLat: null,
          arrivedLng: null,
        },
        { ...baseRow, st_status: 'EN_ROUTE' },
        createGeofence({ assertArrival }),
      );

      await service.updateStaffStatus(
        '2505-01017',
        { status: 'EN_ROUTE' },
        '0021322',
      );

      expect(assertArrival).not.toHaveBeenCalled();
    });
  });

  describe('写接口（Web 调试端专用）', () => {
    function createWriteService(queryResults: unknown[][]) {
      const prisma = {
        $queryRaw: vi.fn(),
        $executeRaw: vi.fn().mockResolvedValue(1),
        $transaction: vi.fn(),
      };

      for (const rows of queryResults) {
        prisma.$queryRaw.mockResolvedValueOnce(rows);
      }

      prisma.$transaction.mockImplementation(
        async (callback: (tx: typeof prisma) => Promise<unknown>) =>
          callback(prisma),
      );

      return {
        service: new JobsService(
          prisma as unknown as PrismaService,
          createGeofence(),
        ),
        prisma,
      };
    }

    it('新建工单写旧表并返回详情', async () => {
      const { service, prisma } = createWriteService([
        [{ code: 'S00982', type: 'S' }],
        [{ code: '0021322' }],
        [{ next: 1018 }],
        [baseRow],
      ]);

      const result = await service.create(
        { clientCode: 'S00982', problem: '收銀機無法開機' },
        '0021322',
      );

      expect(result.jobNo).toBe('2505-01017');
      // advisory lock + INSERT
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(2);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('客户不存在时抛 ClientNotFoundException', async () => {
      const { service } = createWriteService([[]]);

      await expect(
        service.create({ clientCode: 'NOPE', problem: 'x' }, '0021322'),
      ).rejects.toBeInstanceOf(ClientNotFoundException);
    });

    it('改派只更新 act_staff 并返回详情', async () => {
      const { service, prisma } = createWriteService([
        [{ job_number: '2505-01017' }],
        [{ code: '0021999' }],
        [baseRow],
      ]);

      const result = await service.reassign('2505-01017', '0021999', '0021322');

      expect(result.jobNo).toBe('2505-01017');
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('改派时工号不存在抛 StaffNotFoundException', async () => {
      const { service } = createWriteService([
        [{ job_number: '2505-01017' }],
        [],
      ]);

      await expect(
        service.reassign('2505-01017', 'NOPE', '0021322'),
      ).rejects.toBeInstanceOf(StaffNotFoundException);
    });

    it('关闭工单写 closed_by / closed_on', async () => {
      const { service, prisma } = createWriteService([
        [{ job_number: '2505-01017' }],
        [{ ...baseRow, status: 'C' }],
      ]);

      const result = await service.changeStatus(
        '2505-01017',
        'CLOSED',
        '0021322',
      );

      expect(result.status).toBe('CLOSED');
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('修改工单内容只更新传入字段', async () => {
      const { service, prisma } = createWriteService([
        [{ job_number: '2505-01017' }],
        [{ ...baseRow, problem: '新的報修問題' }],
      ]);

      const result = await service.update(
        '2505-01017',
        { problem: '新的報修問題' },
        '0021322',
      );

      expect(result.problem).toBe('新的報修問題');
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('修改工单支持清空联系方式与预约时间', async () => {
      const { service, prisma } = createWriteService([
        [{ job_number: '2505-01017' }],
        [baseRow],
      ]);

      await service.update(
        '2505-01017',
        { contact: null, tel: null, expectedArriveAt: null },
        '0021322',
      );

      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('修改工单时门店不存在抛 ClientNotFoundException', async () => {
      const { service } = createWriteService([
        [{ job_number: '2505-01017' }],
        [],
      ]);

      await expect(
        service.update('2505-01017', { clientCode: 'NOPE' }, '0021322'),
      ).rejects.toBeInstanceOf(ClientNotFoundException);
    });
  });

  describe('维修草稿', () => {
    function createDraftService(
      jobStatus: string | null,
      draft: unknown = null,
    ) {
      const prisma = {
        $queryRaw: vi
          .fn()
          .mockResolvedValue(jobStatus === null ? [] : [{ status: jobStatus }]),
        appJobDraft: {
          findUnique: vi.fn().mockResolvedValue(draft),
          upsert: vi
            .fn()
            .mockImplementation(
              (args: {
                where: { jobNumber: string };
                create?: { staffCode: string; payload: unknown };
                update: { staffCode: string; payload: unknown };
              }) =>
                Promise.resolve({
                  jobNumber: args.where.jobNumber,
                  staffCode: args.create?.staffCode ?? args.update.staffCode,
                  payload: args.create?.payload ?? args.update.payload,
                  updatedAt: new Date('2026-12-24T02:00:00.000Z'),
                }),
            ),
          deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
      };
      return {
        service: new JobsService(
          prisma as unknown as PrismaService,
          createGeofence(),
        ),
        prisma,
      };
    }

    it('保存草稿走 upsert 并返回草稿内容', async () => {
      const { service, prisma } = createDraftService('O');
      const payload = { devices: [{ serialNo: 'SN1' }], parts: [] };

      const draft = await service.saveDraft('2505-01017', payload, '0021322');

      expect(prisma.appJobDraft.upsert).toHaveBeenCalledTimes(1);
      expect(draft.payload).toEqual(payload);
      expect(draft.staffCode).toBe('0021322');
      expect(draft.updatedAt).toBe('2026-12-24T02:00:00.000Z');
    });

    it('工单不是 open 时拒绝保存草稿', async () => {
      const { service } = createDraftService('C');

      await expect(
        service.saveDraft('2505-01017', { a: 1 }, '0021322'),
      ).rejects.toBeInstanceOf(JobNotOpenException);
    });

    it('payload 超过 512KB 时返回 400 + 400100', async () => {
      const { service } = createDraftService('O');
      const big = { blob: 'x'.repeat(600 * 1024) };

      await expect(
        service.saveDraft('2505-01017', big, '0021322'),
      ).rejects.toMatchObject({ code: 400100 });
    });

    it('没有草稿时 getDraft 返回 null', async () => {
      const { service } = createDraftService('O', null);

      await expect(service.getDraft('2505-01017')).resolves.toBeNull();
    });

    it('删除草稿返回 deleted 标记', async () => {
      const { service } = createDraftService('O');

      await expect(service.deleteDraft('2505-01017')).resolves.toEqual({
        deleted: true,
      });
    });
  });
});
