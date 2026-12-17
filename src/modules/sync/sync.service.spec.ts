import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '../../common/http/error-codes.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { JobsRealtime } from '../jobs/jobs-realtime.js';
import type { SyncBatchDto } from './dto/sync-batch.dto.js';
import { SyncService } from './sync.service.js';
import { payloadHash } from './sync-op.js';

const SHOP = {
  shopCode: 'SH001',
  clientCode: 'C001',
  name: '稻香-尖沙咀店',
  nameEn: null,
  address: '尖沙咀彌敦道63號',
  contact: '陳生',
  tel: '+852 2123 4567',
  region: 'HK',
  lat: 22.2988,
  lng: 114.1722,
  maActive: true,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

const CLIENT = {
  clientCode: 'C001',
  name: '稻香集團',
  nameEn: 'Rice Grain Group',
  contact: '陳生',
  tel: '+852 2123 4567',
  email: null,
  region: 'HK',
  maActive: true,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

const STAFF = {
  staffId: 'S001',
  name: '陳大文',
  nameEn: 'Frankie Chan',
  position: '現場支援工程師',
  initials: 'FC',
  email: 'f@seito.example',
  entraOid: null,
  active: true,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

function jobRecord(overrides: Record<string, unknown> = {}) {
  return {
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
    shop: { ...SHOP, client: CLIENT },
    assignee: STAFF,
    ...overrides,
  };
}

function batch(...ops: SyncBatchDto['operations']): SyncBatchDto {
  return { deviceId: 'dev-1', operations: ops };
}

describe('SyncService', () => {
  let prisma: {
    job: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    syncOp: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
  };
  let gateway: { emitJobEvent: ReturnType<typeof vi.fn> };
  let service: SyncService;

  beforeEach(() => {
    prisma = {
      job: { findUnique: vi.fn(), update: vi.fn() },
      syncOp: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn() },
    };
    gateway = { emitJobEvent: vi.fn() };
    service = new SyncService(
      prisma as unknown as PrismaService,
      gateway as unknown as JobsRealtime,
      new ConfigService({ GEOFENCE_ENABLED: false }),
    );
  });

  it('job.depart：PENDING → EN_ROUTE，写 departedAt 并发事件', async () => {
    prisma.job.findUnique.mockResolvedValue(jobRecord());
    prisma.job.update.mockResolvedValue(
      jobRecord({ staffJobStatus: 'EN_ROUTE', departedAt: new Date() }),
    );

    const { results } = await service.batch(
      batch({
        opId: 'op-1',
        type: 'job.depart',
        payload: { jobId: 'J2026-1001' },
      }),
      'trace-1',
    );

    expect(results).toEqual([{ opId: 'op-1', code: ErrorCode.OK }]);
    expect(prisma.job.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          staffJobStatus: 'EN_ROUTE',
          offlineReported: true,
        }),
      }),
    );
    expect(gateway.emitJobEvent).toHaveBeenCalledTimes(1);
    expect(prisma.syncOp.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          opId: 'op-1',
          resultCode: ErrorCode.OK,
        }),
      }),
    );
  });

  it('job.depart：已经是 EN_ROUTE 视为成功且不重复更新', async () => {
    prisma.job.findUnique.mockResolvedValue(
      jobRecord({ staffJobStatus: 'EN_ROUTE' }),
    );

    const { results } = await service.batch(
      batch({
        opId: 'op-2',
        type: 'job.depart',
        payload: { jobId: 'J2026-1001' },
      }),
      'trace-1',
    );

    expect(results[0]?.code).toBe(ErrorCode.OK);
    expect(prisma.job.update).not.toHaveBeenCalled();
    expect(gateway.emitJobEvent).not.toHaveBeenCalled();
  });

  it('job.depart：COMPLETED 状态非法迁移 → 403102', async () => {
    prisma.job.findUnique.mockResolvedValue(
      jobRecord({ staffJobStatus: 'COMPLETED' }),
    );

    const { results } = await service.batch(
      batch({
        opId: 'op-3',
        type: 'job.depart',
        payload: { jobId: 'J2026-1001' },
      }),
      'trace-1',
    );

    expect(results[0]?.code).toBe(ErrorCode.JOB_STATE_INVALID);
    expect(prisma.job.update).not.toHaveBeenCalled();
  });

  it('job.arrive：围栏内 → ON_SITE 并记录坐标', async () => {
    prisma.job.findUnique.mockResolvedValue(
      jobRecord({ staffJobStatus: 'EN_ROUTE' }),
    );
    prisma.job.update.mockResolvedValue(
      jobRecord({ staffJobStatus: 'ON_SITE' }),
    );

    const { results } = await service.batch(
      batch({
        opId: 'op-4',
        type: 'job.arrive',
        payload: { jobId: 'J2026-1001', lat: 22.2989, lng: 114.1723 },
      }),
      'trace-1',
    );

    expect(results[0]?.code).toBe(ErrorCode.OK);
    expect(prisma.job.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          staffJobStatus: 'ON_SITE',
          arrivedLat: 22.2989,
          arrivedLng: 114.1723,
        }),
      }),
    );
  });

  // 围栏校验由 GEOFENCE_ENABLED 控制（默认 false），这里验证关闭时的行为；
  // 恢复后本用例应改回「超出 100m → 403101 且不更新」。
  it('job.arrive：围栏校验临时关闭，超距也能到场并落库坐标', async () => {
    prisma.job.findUnique.mockResolvedValue(
      jobRecord({ staffJobStatus: 'EN_ROUTE' }),
    );
    prisma.job.update.mockResolvedValue(
      jobRecord({ staffJobStatus: 'ON_SITE' }),
    );

    const { results } = await service.batch(
      batch({
        opId: 'op-5',
        type: 'job.arrive',
        payload: { jobId: 'J2026-1001', lat: 22.32, lng: 114.19 },
      }),
      'trace-1',
    );

    expect(results[0]?.code).toBe(ErrorCode.OK);
    expect(prisma.job.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          staffJobStatus: 'ON_SITE',
          arrivedLat: 22.32,
          arrivedLng: 114.19,
        }),
      }),
    );
  });

  it('同 opId 同 payload：返回首次结果，不重复处理', async () => {
    prisma.syncOp.findUnique.mockResolvedValue({
      opId: 'op-6',
      type: 'job.depart',
      payloadHash: payloadHash({ jobId: 'J2026-1001' }),
      resultCode: ErrorCode.OK,
      resultMessage: null,
    });

    const { results } = await service.batch(
      batch({
        opId: 'op-6',
        type: 'job.depart',
        payload: { jobId: 'J2026-1001' },
      }),
      'trace-1',
    );

    expect(results[0]?.code).toBe(ErrorCode.OK);
    expect(prisma.job.findUnique).not.toHaveBeenCalled();
  });

  it('同 opId 不同 payload → 409100', async () => {
    prisma.syncOp.findUnique.mockResolvedValue({
      opId: 'op-7',
      type: 'job.depart',
      payloadHash: 'different',
      resultCode: ErrorCode.OK,
      resultMessage: null,
    });

    const { results } = await service.batch(
      batch({
        opId: 'op-7',
        type: 'job.depart',
        payload: { jobId: 'J2026-1001' },
      }),
      'trace-1',
    );

    expect(results[0]?.code).toBe(ErrorCode.IDEMPOTENCY_CONFLICT);
  });

  it('工单不存在 → 404100；缺 jobId → 400100', async () => {
    prisma.job.findUnique.mockResolvedValue(null);

    const { results } = await service.batch(
      batch(
        { opId: 'op-8', type: 'job.depart', payload: { jobId: 'J404' } },
        { opId: 'op-9', type: 'job.depart', payload: {} },
      ),
      'trace-1',
    );

    expect(results[0]?.code).toBe(ErrorCode.JOB_NOT_FOUND);
    expect(results[1]?.code).toBe(ErrorCode.VALIDATION_FAILED);
  });
});
