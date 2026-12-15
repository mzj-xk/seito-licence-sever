import type { Job, Shop, Staff } from '../../generated/prisma/client.js';
import {
  JobNotFoundException,
  ShopNotFoundException,
  StaffNotFoundException,
} from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { JobWithRelations } from './job-detail.js';
import { JobsGateway } from './jobs.gateway.js';
import { JobsService } from './jobs.service.js';

const shop: Shop = {
  clientCode: 'C001',
  name: '稻香-尖沙咀店',
  address: '香港尖沙咀彌敦道63號',
  contact: '陳生',
  tel: '+852 2123 4567',
  region: 'HK',
  lat: 22.2988,
  lng: 114.1722,
  maActive: true,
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
  shopCode: 'C001',
  createdAt: new Date('2026-12-15T01:00:00.000Z'),
  updatedAt: new Date('2026-12-15T01:00:00.000Z'),
};

const jobWithRelations: JobWithRelations = { ...job, shop, assignee: staff };

function createPrismaMock() {
  return {
    shop: { findUnique: vi.fn() },
    staff: { findUnique: vi.fn() },
    job: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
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
      gateway as unknown as JobsGateway,
    );
  });

  describe('create', () => {
    const dto = { shopCode: 'C001', assigneeId: 'S001', problem: '收銀機無法開機' };

    it('生成工单号、返回详情并推送 job.created', async () => {
      prisma.shop.findUnique.mockResolvedValue(shop);
      prisma.staff.findUnique.mockResolvedValue(staff);
      prisma.$queryRaw.mockResolvedValue([{ nextval: 1024n }]);
      prisma.job.create.mockResolvedValue({
        ...job,
        jobId: 'J2026-1024',
        jobNo: '2612-01024',
        shop,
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
            shopCode: 'C001',
          }),
          include: { shop: true, assignee: true },
        }),
      );

      expect(gateway.emitJobEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'job.created',
          jobId: 'J2026-1024',
          jobNo: '2612-01024',
          traceId: 'trace-1',
          assigneeId: 'S001',
        }),
      );
    });

    it('店铺不存在时抛 ShopNotFoundException', async () => {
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

  describe('getDetail', () => {
    it('返回工单详情', async () => {
      prisma.job.findUnique.mockResolvedValue(jobWithRelations);

      const result = await service.getDetail('J2026-1001');

      expect(result.jobId).toBe('J2026-1001');
      expect(result.shop.name).toBe('稻香-尖沙咀店');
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

    it('未指定员工时不加 assignee 过滤', async () => {
      prisma.job.findMany.mockResolvedValue([]);

      await service.listToday();

      expect(prisma.job.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'OPEN', type: 'FIELD_SUPPORT' },
        }),
      );
    });
  });
});
