import type {
  Client,
  Job,
  Shop,
  Staff,
} from '../../generated/prisma/client.js';
import {
  JobNotFoundException,
  ShopNotFoundException,
  StaffNotFoundException,
} from '../../common/http/business.exception.js';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '../../common/http/error-codes.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { JobWithRelations } from './job-detail.js';
import { JobsRealtime } from './jobs-realtime.js';
import { JobsService } from './jobs.service.js';

const client: Client = {
  clientCode: 'C001',
  chainCode: null,
  nameZh: '稻香集團',
  nameEn: null,
  billName: null,
  maName: null,
  tel: null,
  fax: null,
  email: null,
  address: null,
  region: 'HK',
  maActive: true,
  warrantyStart: null,
  warrantyEnd: null,
  remark: null,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

const shop: Shop = {
  shopCode: 'SH001',
  clientCode: 'C001',
  name: '稻香-尖沙咀店',
  nameEn: null,
  address: '香港尖沙咀彌敦道63號',
  contact: '陳生',
  tel: '+852 2123 4567',
  region: 'HK',
  lat: 22.2988,
  lng: 114.1722,
  maActive: true,
  broadbandCompany: null,
  broadbandExpiry: null,
  fixedIp: false,
  currentIp: null,
  remoteMethod1: null,
  remotePort1: null,
  remoteMethod2: null,
  remotePort2: null,
  remoteContact: null,
  remoteRemark: null,
  remoteUpdatedAt: null,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

const staff: Staff = {
  staffId: 'S001',
  name: '陳大文',
  nameEn: 'Frankie Chan',
  position: '現場支援工程師',
  initials: 'FC',
  email: 'frankie.chan@seito.example',
  entraOid: null,
  active: true,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

const job: Job = {
  jobId: 'J2026-1001',
  jobNo: '2612-01001',
  type: 'FIELD_SUPPORT',
  status: 'OPEN',
  staffJobStatus: 'PENDING',
  priority: 'NORMAL',
  problem: '收銀機無法開機',
  maintenanceType: null,
  maintenanceNote: null,
  maintenanceAt: null,
  expectedArriveAt: null,
  assigneeId: 'S001',
  shopCode: 'SH001',
  departedAt: null,
  arrivedAt: null,
  arrivedLat: null,
  arrivedLng: null,
  offlineReported: false,
  createdAt: new Date('2026-12-15T01:00:00.000Z'),
  updatedAt: new Date('2026-12-15T01:00:00.000Z'),
};

const shopWithClient = { ...shop, client };

const jobWithRelations: JobWithRelations = {
  ...job,
  shop: shopWithClient,
  assignee: staff,
};

function createPrismaMock() {
  return {
    shop: { findUnique: vi.fn() },
    staff: { findUnique: vi.fn() },
    job: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    $queryRaw: vi.fn(),
  };
}

describe('JobsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let gateway: { emitJobEvent: ReturnType<typeof vi.fn> };
  let service: JobsService;

  beforeEach(() => {
    prisma = createPrismaMock();
    gateway = { emitJobEvent: vi.fn() };
    service = new JobsService(
      prisma as unknown as PrismaService,
      gateway as unknown as JobsRealtime,
      new ConfigService({ GEOFENCE_ENABLED: false }),
    );
  });

  describe('create', () => {
    const dto = {
      shopCode: 'SH001',
      assigneeId: 'S001',
      problem: '收銀機無法開機',
    };

    it('生成工单号、返回详情并推送 job.created', async () => {
      prisma.shop.findUnique.mockResolvedValue(shop);
      prisma.staff.findUnique.mockResolvedValue(staff);
      prisma.$queryRaw.mockResolvedValue([{ nextval: 1024n }]);
      prisma.job.create.mockResolvedValue({
        ...job,
        jobId: 'J2026-1024',
        jobNo: '2612-01024',
        shop: shopWithClient,
        assignee: staff,
      });

      const result = await service.create(dto, 'trace-1');

      expect(result.jobId).toBe('J2026-1024');
      expect(result.jobNo).toBe('2612-01024');
      expect(result.category).toBe('normal');
      expect(result.myStatus).toBe('pending');

      expect(prisma.job.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            jobId: 'J2026-1024',
            jobNo: '2612-01024',
            type: 'FIELD_SUPPORT',
            priority: 'NORMAL',
            assigneeId: 'S001',
            shopCode: 'SH001',
          }),
          include: { shop: { include: { client: true } }, assignee: true },
        }),
      );

      expect(gateway.emitJobEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          specversion: '1.0',
          source: 'seito-licence-server',
          type: 'job.created',
          subject: 'J2026-1024',
          traceid: 'trace-1',
          data: {
            jobId: 'J2026-1024',
            jobNo: '2612-01024',
            assigneeId: 'S001',
            category: 'normal',
          },
        }),
      );
    });

    it('推送事件不含任何文案与客户信息，只带结构化字段', async () => {
      prisma.shop.findUnique.mockResolvedValue(shop);
      prisma.staff.findUnique.mockResolvedValue(staff);
      prisma.$queryRaw.mockResolvedValue([{ nextval: 1024n }]);
      prisma.job.create.mockResolvedValue({
        ...job,
        jobId: 'J2026-1024',
        jobNo: '2612-01024',
        shop: shopWithClient,
        assignee: staff,
      });

      await service.create(dto, 'trace-1');

      const event = gateway.emitJobEvent.mock.calls[0]?.[0] as Record<
        string,
        unknown
      >;
      const serialized = JSON.stringify(event);

      expect(event).not.toHaveProperty('summary');
      expect(event).not.toHaveProperty('summaryKey');
      expect(serialized).not.toContain(shop.name);
      expect(serialized).not.toContain(shop.address ?? '');
      expect(serialized).not.toContain(shop.tel ?? '');
      expect(serialized).not.toContain('新工單');
      expect(serialized).not.toContain('已轉派');
    });

    it('门店不存在时抛 ShopNotFoundException', async () => {
      prisma.shop.findUnique.mockResolvedValue(null);

      await expect(service.create(dto, 'trace-1')).rejects.toMatchObject({
        code: ErrorCode.SHOP_NOT_FOUND,
      });
      await expect(service.create(dto, 'trace-1')).rejects.toBeInstanceOf(
        ShopNotFoundException,
      );
    });

    it('员工不存在时抛 StaffNotFoundException', async () => {
      prisma.shop.findUnique.mockResolvedValue(shop);
      prisma.staff.findUnique.mockResolvedValue(null);

      await expect(service.create(dto, 'trace-1')).rejects.toBeInstanceOf(
        StaffNotFoundException,
      );
    });
  });

  describe('update', () => {
    it('更新字段并推送 job.updated', async () => {
      prisma.job.findUnique.mockResolvedValue(jobWithRelations);
      prisma.job.update.mockResolvedValue({
        ...jobWithRelations,
        problem: '新問題',
        maintenanceNote: '已聯絡客戶',
      });

      const result = await service.update(
        'J2026-1001',
        { problem: '新問題', maintenanceNote: '已聯絡客戶' },
        'trace-3',
      );

      expect(result.problem).toBe('新問題');
      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { jobId: 'J2026-1001' },
          data: { problem: '新問題', maintenanceNote: '已聯絡客戶' },
        }),
      );
      expect(gateway.emitJobEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'job.updated',
          subject: 'J2026-1001',
          traceid: 'trace-3',
        }),
      );
    });

    it('改负责人时只推 job.reassigned，并带 from/to', async () => {
      prisma.job.findUnique.mockResolvedValue(jobWithRelations);
      prisma.staff.findUnique.mockResolvedValue({ staffId: 'S002' });
      prisma.job.update.mockResolvedValue({
        ...jobWithRelations,
        assigneeId: 'S002',
        assignee: { ...staff, staffId: 'S002' },
      });

      await service.update(
        'J2026-1001',
        { assigneeId: 'S002', problem: '新問題' },
        'trace-3',
      );

      expect(gateway.emitJobEvent).toHaveBeenCalledTimes(1);
      expect(gateway.emitJobEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'job.reassigned',
          subject: 'J2026-1001',
          data: expect.objectContaining({
            fromAssigneeId: 'S001',
            toAssigneeId: 'S002',
            assigneeId: 'S002',
          }),
        }),
      );
    });

    it('清空可空字段时传 null', async () => {
      prisma.job.findUnique.mockResolvedValue(jobWithRelations);
      prisma.job.update.mockResolvedValue(jobWithRelations);

      await service.update(
        'J2026-1001',
        { expectedArriveAt: null, maintenanceAt: null },
        'trace-3',
      );

      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { expectedArriveAt: null, maintenanceAt: null },
        }),
      );
    });

    it('改门店时校验门店存在', async () => {
      prisma.job.findUnique.mockResolvedValue(jobWithRelations);
      prisma.shop.findUnique.mockResolvedValue(null);

      await expect(
        service.update('J2026-1001', { shopCode: 'SH999' }, 'trace-3'),
      ).rejects.toBeInstanceOf(ShopNotFoundException);
      expect(prisma.job.update).not.toHaveBeenCalled();
    });

    it('改负责人时校验员工存在', async () => {
      prisma.job.findUnique.mockResolvedValue(jobWithRelations);
      prisma.staff.findUnique.mockResolvedValue(null);

      await expect(
        service.update('J2026-1001', { assigneeId: 'S999' }, 'trace-3'),
      ).rejects.toBeInstanceOf(StaffNotFoundException);
      expect(prisma.job.update).not.toHaveBeenCalled();
    });

    it('工单不存在时抛 JobNotFoundException', async () => {
      prisma.job.findUnique.mockResolvedValue(null);

      await expect(
        service.update('J2026-9999', { problem: 'x' }, 'trace-3'),
      ).rejects.toBeInstanceOf(JobNotFoundException);
    });
  });

  describe('listHistory', () => {
    it('默认只查已取消，按 updatedAt 倒序，最多 100 条', async () => {
      prisma.job.findMany.mockResolvedValue([
        { ...jobWithRelations, status: 'CANCELLED' },
      ]);

      const result = await service.listHistory({});

      expect(result.jobs).toHaveLength(1);
      expect(prisma.job.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'CANCELLED' },
          orderBy: { updatedAt: 'desc' },
          take: 100,
        }),
      );
    });

    it('传 status=COMPLETED 时查已完成', async () => {
      prisma.job.findMany.mockResolvedValue([]);

      await service.listHistory({ status: 'COMPLETED' });

      expect(prisma.job.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: 'COMPLETED' } }),
      );
    });

    it('kw 匹配工单号 / 问题 / 店铺名，limit 可覆盖', async () => {
      prisma.job.findMany.mockResolvedValue([]);

      await service.listHistory({ kw: '稻香', limit: 20 });

      const arg = prisma.job.findMany.mock.calls[0]?.[0];
      expect(arg.take).toBe(20);
      expect(arg.where.OR).toHaveLength(3);
      expect(arg.where.status).toBe('CANCELLED');
    });
  });

  describe('updateStaffStatus', () => {
    function mockJob(staffJobStatus: Job['staffJobStatus']) {
      prisma.job.findUnique.mockResolvedValue({
        ...jobWithRelations,
        staffJobStatus,
      });
    }

    it('PENDING → EN_ROUTE：写 departedAt 并推送 job.updated', async () => {
      mockJob('PENDING');
      prisma.job.update.mockResolvedValue({
        ...jobWithRelations,
        staffJobStatus: 'EN_ROUTE',
      });

      const detail = await service.updateStaffStatus(
        'J2026-1001',
        { status: 'EN_ROUTE' },
        'trace-1',
      );

      expect(detail.myStatus).toBe('enRoute');
      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            staffJobStatus: 'EN_ROUTE',
            departedAt: expect.any(Date),
          }),
        }),
      );
      expect(gateway.emitJobEvent).toHaveBeenCalledTimes(1);
    });

    it('EN_ROUTE → ON_SITE：记录到达时间与坐标（围栏校验关闭时坐标可缺省）', async () => {
      mockJob('EN_ROUTE');
      prisma.job.update.mockResolvedValue({
        ...jobWithRelations,
        staffJobStatus: 'ON_SITE',
      });

      await service.updateStaffStatus(
        'J2026-1001',
        { status: 'ON_SITE', lat: 22.2989, lng: 114.1723 },
        'trace-1',
      );

      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            staffJobStatus: 'ON_SITE',
            arrivedAt: expect.any(Date),
            arrivedLat: 22.2989,
            arrivedLng: 114.1723,
          }),
        }),
      );
    });

    it('ON_SITE → EN_ROUTE：清空到达字段', async () => {
      mockJob('ON_SITE');
      prisma.job.update.mockResolvedValue({
        ...jobWithRelations,
        staffJobStatus: 'EN_ROUTE',
      });

      await service.updateStaffStatus(
        'J2026-1001',
        { status: 'EN_ROUTE' },
        'trace-1',
      );

      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            staffJobStatus: 'EN_ROUTE',
            arrivedAt: null,
            arrivedLat: null,
            arrivedLng: null,
          }),
        }),
      );
    });

    it('目标与当前相同：幂等成功，不写库不发事件', async () => {
      mockJob('EN_ROUTE');

      await service.updateStaffStatus(
        'J2026-1001',
        { status: 'EN_ROUTE' },
        'trace-1',
      );

      expect(prisma.job.update).not.toHaveBeenCalled();
      expect(gateway.emitJobEvent).not.toHaveBeenCalled();
    });

    it('非法迁移（COMPLETED → EN_ROUTE）→ 403102', async () => {
      mockJob('COMPLETED');

      await expect(
        service.updateStaffStatus('J2026-1001', { status: 'EN_ROUTE' }, 't'),
      ).rejects.toMatchObject({
        status: 403,
        code: ErrorCode.JOB_STATE_INVALID,
      });
    });

    it('工单不存在 → JobNotFoundException', async () => {
      prisma.job.findUnique.mockResolvedValue(null);

      await expect(
        service.updateStaffStatus('J404', { status: 'EN_ROUTE' }, 't'),
      ).rejects.toBeInstanceOf(JobNotFoundException);
    });
  });

  describe('updateStatus', () => {
    function mockExisting(status: 'OPEN' | 'COMPLETED' | 'CANCELLED') {
      prisma.job.findUnique.mockResolvedValue({ ...jobWithRelations, status });
    }

    it('OPEN → COMPLETED：更新状态、staffJobStatus 置为已完成并推送 job.completed', async () => {
      mockExisting('OPEN');
      prisma.job.update.mockResolvedValue({
        ...jobWithRelations,
        status: 'COMPLETED',
        staffJobStatus: 'COMPLETED',
      });

      const result = await service.updateStatus(
        'J2026-1001',
        'COMPLETED',
        'trace-2',
      );

      expect(result.status).toBe('COMPLETED');
      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { jobId: 'J2026-1001' },
          data: { status: 'COMPLETED', staffJobStatus: 'COMPLETED' },
        }),
      );
      expect(gateway.emitJobEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'job.completed',
          subject: 'J2026-1001',
          traceid: 'trace-2',
        }),
      );
    });

    it('OPEN → CANCELLED：允许取消，且不改动 staffJobStatus，推送 job.cancelled', async () => {
      mockExisting('OPEN');
      prisma.job.update.mockResolvedValue({
        ...jobWithRelations,
        status: 'CANCELLED',
      });

      const result = await service.updateStatus(
        'J2026-1001',
        'CANCELLED',
        'trace-2',
      );

      expect(result.status).toBe('CANCELLED');
      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'CANCELLED' } }),
      );
      expect(gateway.emitJobEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'job.cancelled' }),
      );
    });

    it('COMPLETED → OPEN：重开时把 staffJobStatus 复位为待处理，推送 job.reopened', async () => {
      mockExisting('COMPLETED');
      prisma.job.update.mockResolvedValue({
        ...jobWithRelations,
        status: 'OPEN',
        staffJobStatus: 'PENDING',
      });

      await service.updateStatus('J2026-1001', 'OPEN', 'trace-2');

      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: 'OPEN', staffJobStatus: 'PENDING' },
        }),
      );
      expect(gateway.emitJobEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'job.reopened' }),
      );
    });

    it('非法流转（CANCELLED → COMPLETED）抛 403102', async () => {
      mockExisting('CANCELLED');

      await expect(
        service.updateStatus('J2026-1001', 'COMPLETED', 'trace-2'),
      ).rejects.toMatchObject({ code: ErrorCode.JOB_STATE_INVALID });
      expect(prisma.job.update).not.toHaveBeenCalled();
      expect(gateway.emitJobEvent).not.toHaveBeenCalled();
    });

    it('状态未变化时同样按非法流转处理', async () => {
      mockExisting('OPEN');

      await expect(
        service.updateStatus('J2026-1001', 'OPEN', 'trace-2'),
      ).rejects.toMatchObject({ code: ErrorCode.JOB_STATE_INVALID });
    });

    it('工单不存在时抛 JobNotFoundException', async () => {
      prisma.job.findUnique.mockResolvedValue(null);

      await expect(
        service.updateStatus('J2026-9999', 'COMPLETED', 'trace-2'),
      ).rejects.toBeInstanceOf(JobNotFoundException);
    });
  });

  describe('getDetail', () => {
    it('返回工单详情', async () => {
      prisma.job.findUnique.mockResolvedValue(jobWithRelations);

      const result = await service.getDetail('J2026-1001');

      expect(result.jobId).toBe('J2026-1001');
      expect(result.shop.name).toBe('稻香-尖沙咀店');
      expect(result.client.name).toBe('稻香集團');
      expect(result.assignee.name).toBe('陳大文');
      expect(result.distanceHintM).toBeNull();
    });

    it('工单不存在时抛 JobNotFoundException', async () => {
      prisma.job.findUnique.mockResolvedValue(null);

      await expect(service.getDetail('J2026-9999')).rejects.toBeInstanceOf(
        JobNotFoundException,
      );
    });
  });

  describe('list（管理端通用列表）', () => {
    it('默认只查 OPEN，返回 jobs 与 total', async () => {
      prisma.job.findMany.mockResolvedValue([jobWithRelations]);
      prisma.job.count.mockResolvedValue(1);

      const result = await service.list({});

      expect(prisma.job.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'OPEN' },
          skip: 0,
          take: 100,
        }),
      );
      expect(result.total).toBe(1);
      expect(result.jobs).toHaveLength(1);
    });

    it('today=true 时按 HKT 当天 00:00 过滤', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-17T01:20:00.000Z'));
      prisma.job.findMany.mockResolvedValue([]);
      prisma.job.count.mockResolvedValue(0);

      await service.list({ today: true });

      // 2026-12-17 09:20 HKT → 当天 00:00 HKT = 2026-12-16T16:00Z
      expect(prisma.job.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: 'OPEN',
            createdAt: { gte: new Date('2026-12-16T16:00:00.000Z') },
          },
        }),
      );

      vi.useRealTimers();
    });

    it('支持类型、关键词与分页', async () => {
      prisma.job.findMany.mockResolvedValue([]);
      prisma.job.count.mockResolvedValue(0);

      await service.list({ type: 'REMOTE', kw: '稻香', limit: 20, offset: 40 });

      expect(prisma.job.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: 'OPEN',
            type: 'REMOTE',
            OR: [
              { jobNo: { contains: '稻香', mode: 'insensitive' } },
              { problem: { contains: '稻香', mode: 'insensitive' } },
              { shop: { name: { contains: '稻香', mode: 'insensitive' } } },
            ],
          },
          skip: 40,
          take: 20,
        }),
      );
    });
  });

  describe('listToday', () => {
    it('只查 open + 现场支援，可按员工过滤', async () => {
      prisma.job.findMany.mockResolvedValue([jobWithRelations]);

      const result = await service.listToday('S001');

      expect(result.jobs).toHaveLength(1);
      expect(prisma.job.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: 'OPEN',
            type: 'FIELD_SUPPORT',
            assigneeId: 'S001',
          },
        }),
      );
    });

    it('未指定员工（或空白）时返回空列表，不查库', async () => {
      await expect(service.listToday()).resolves.toEqual({ jobs: [] });
      await expect(service.listToday('   ')).resolves.toEqual({ jobs: [] });

      expect(prisma.job.findMany).not.toHaveBeenCalled();
    });
  });
});
