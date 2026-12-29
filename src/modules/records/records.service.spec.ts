import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { SrDocumentPhoneService } from '../delivery/sr-document-phone.service.js';
import type { GeofenceService } from '../geofence/geofence.service.js';
import type { RecordSubmitPayload } from './record-submit.schema.js';
import { RecordsService } from './records.service.js';

const JOB = {
  job_number: '2612-01017',
  client_code: 'S00982',
  act_staff: '0001018',
  status: 'O',
};

const payload: RecordSubmitPayload = {
  submissionId: '8f0d5b0e-1234-4abc-9def-0123456789ab',
  jobNo: '2612-01017',
  startedAt: '2026-12-23T09:12:33+08:00',
  submittedAt: '2026-12-23T11:47:05+08:00',
  submitLocation: { lat: 22.2989, lng: 114.1723, coordSystem: 'WGS84' },
  total: 230,
  hardwares: [
    {
      localId: 'hw-1',
      sn: 'SN1',
      modelNo: 'M1',
      ownership: 'customer',
      finished: true,
      photos: {
        machine: [{ photoId: 'ph-m1' }],
        before: [],
        after: [],
        note: [],
      },
      problem: '問題',
      problemSet: '分類',
      problemCause: '原因',
      solution: '解決方案',
      remark: '備註',
      note: null,
      parts: [{ partNo: 'P1', qty: 2 }],
      lends: [],
    },
  ],
  fees: [{ category: 'transport', amount: 150 }],
  collectedCustomerHardware: [
    { modelNo: 'M1', sn: 'CUST-SN-001', note: '客機取回' },
  ],
  signature: { signeeName: '陳大文', signeeRole: '店長' },
};

const signatureFile = {
  originalname: 'signature.png',
  mimetype: 'image/png',
  size: 100,
  buffer: Buffer.from('sig'),
} as Express.Multer.File;

const photoFile = {
  originalname: 'ph-m1',
  mimetype: 'image/jpeg',
  size: 100,
  buffer: Buffer.from('photo'),
} as Express.Multer.File;

interface HarnessOptions {
  job?: typeof JOB | null;
  existing?: {
    srNo: string;
    imageUrl: string;
    pages: number | null;
    sizeBytes: number | null;
    generatedAt: Date;
  } | null;
  dir: string;
}

function createHarness(options: HarnessOptions) {
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $queryRaw: vi.fn().mockResolvedValue([{ next: 1 }]),
    appSrDevice: { create: vi.fn().mockResolvedValue({}) },
    appSignature: { upsert: vi.fn().mockResolvedValue({}) },
    appSrDocument: { create: vi.fn().mockResolvedValue({}) },
    appJobStaffStatus: { upsert: vi.fn().mockResolvedValue({}) },
    appJobDraft: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
  };
  const prisma = {
    appSrDocument: {
      findUnique: vi.fn().mockResolvedValue(options.existing ?? null),
      update: vi.fn().mockResolvedValue({}),
    },
    $queryRaw: vi
      .fn()
      .mockResolvedValueOnce(options.job === null ? [] : [options.job ?? JOB])
      .mockResolvedValueOnce([{ code: 'M1' }])
      .mockResolvedValueOnce([{ code: 'P1', price: 100 }]),
    $transaction: vi.fn(
      async (callback: (client: typeof tx) => Promise<string>) => callback(tx),
    ),
  };
  const geofence = { assertArrival: vi.fn().mockResolvedValue(undefined) };
  const documents = {
    generate: vi.fn().mockResolvedValue({
      srNo: 'SR000001',
      pages: 1,
      sizeBytes: 1234,
      generatedAt: '2026-12-23T03:47:10.000Z',
    }),
  };
  const config = { get: vi.fn(() => options.dir) };

  return {
    service: new RecordsService(
      prisma as unknown as PrismaService,
      config as unknown as ConfigService,
      geofence as unknown as GeofenceService,
      documents as unknown as SrDocumentPhoneService,
    ),
    prisma,
    tx,
    geofence,
    documents,
  };
}

describe('RecordsService.submit', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'seito-submit-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('写入旧表 + 新表，关闭工单并生成 JPG', async () => {
    const { service, prisma, tx, documents } = createHarness({ dir });

    const result = await service.submit(
      payload,
      { signature: [signatureFile], photos: [photoFile] },
      '0001018',
    );

    expect(result).toEqual({
      srNo: 'SR000001',
      jobNo: '2612-01017',
      pages: 1,
      sizeBytes: 1234,
      generatedAt: '2026-12-23T03:47:10.000Z',
    });

    // 旧表：SR 头 + 设备 + 零件 + 关单
    const sqls = tx.$executeRaw.mock.calls.map((call) => String(call[0]?.sql));
    expect(sqls.some((sql) => sql.includes('li_service_record ('))).toBe(true);
    expect(sqls.some((sql) => sql.includes('li_service_record_problem'))).toBe(
      true,
    );
    expect(sqls.some((sql) => sql.includes('li_service_record_part'))).toBe(
      true,
    );
    expect(
      sqls.some((sql) => sql.includes('li_service_record_inhouse_col')),
    ).toBe(true);
    expect(sqls.some((sql) => sql.includes("SET status = 'C'"))).toBe(true);
    expect(sqls.some((sql) => sql.includes('closed_on'))).toBe(true);

    // 新表：5 个文本字段 + 照片引用
    expect(tx.appSrDevice.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        srNo: 'SR000001',
        solution: '解決方案',
        problem: '問題',
        photos: expect.objectContaining({
          machine: [{ photoId: 'ph-m1', imageUrl: expect.any(String) }],
        }),
      }),
    });

    expect(tx.appSignature.upsert).toHaveBeenCalledTimes(1);
    expect(tx.appJobStaffStatus.upsert).toHaveBeenCalledWith({
      where: { jobNumber: '2612-01017' },
      create: expect.objectContaining({ status: 'COMPLETED' }),
      update: { status: 'COMPLETED' },
    });
    expect(tx.appJobDraft.deleteMany).toHaveBeenCalledWith({
      where: { jobNumber: '2612-01017' },
    });

    // 特别费用只在渲染时传入
    expect(documents.generate).toHaveBeenCalledWith('SR000001', {
      fees: [
        expect.objectContaining({
          label: '運輸費',
          amount: 150,
          currency: 'CNY',
        }),
      ],
    });
    expect(prisma.appSrDocument.update).toHaveBeenCalledWith({
      where: { srNo: 'SR000001' },
      data: { pages: 1 },
    });
  });

  it('同一 submissionId 已生成过 → 直接返回，不重复写库', async () => {
    const { service, prisma, tx, documents } = createHarness({
      dir,
      existing: {
        srNo: 'SR000009',
        imageUrl: 'SR000009.jpg',
        pages: 2,
        sizeBytes: 999,
        generatedAt: new Date('2026-12-23T03:00:00.000Z'),
      },
    });

    const result = await service.submit(payload, {}, '0001018');

    expect(result).toEqual({
      srNo: 'SR000009',
      jobNo: '2612-01017',
      pages: 2,
      sizeBytes: 999,
      generatedAt: '2026-12-23T03:00:00.000Z',
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.appSrDevice.create).not.toHaveBeenCalled();
    expect(documents.generate).not.toHaveBeenCalled();
  });

  it('上次写库成功但出图失败（imageUrl 为空）→ 补生成', async () => {
    const { service, documents } = createHarness({
      dir,
      existing: {
        srNo: 'SR000009',
        imageUrl: '',
        pages: null,
        sizeBytes: null,
        generatedAt: new Date('2026-12-23T03:00:00.000Z'),
      },
    });

    const result = await service.submit(payload, {}, '0001018');

    expect(documents.generate).toHaveBeenCalledWith('SR000009', {
      fees: [expect.objectContaining({ label: '運輸費' })],
    });
    expect(result.pages).toBe(1);
  });

  it('工单不存在 → 404100', async () => {
    const { service } = createHarness({ dir, job: null });

    await expect(service.submit(payload, {}, '0001018')).rejects.toMatchObject({
      code: 404100,
    });
  });

  it('工单已关闭 → 403102', async () => {
    const { service } = createHarness({
      dir,
      job: { ...JOB, status: 'C' },
    });

    await expect(service.submit(payload, {}, '0001018')).rejects.toMatchObject({
      code: 403102,
    });
  });

  it('工单不属于当前工号 → 403100', async () => {
    const { service } = createHarness({
      dir,
      job: { ...JOB, act_staff: '0001234' },
    });

    await expect(service.submit(payload, {}, '0001018')).rejects.toMatchObject({
      code: 403100,
    });
  });

  it('缺少签名 → 400100', async () => {
    const { service } = createHarness({ dir });

    await expect(
      service.submit(payload, { photos: [photoFile] }, '0001018'),
    ).rejects.toMatchObject({ code: 400100 });
  });

  it('不支持的图片类型 → 415100', async () => {
    const { service } = createHarness({ dir });

    await expect(
      service.submit(
        payload,
        {
          signature: [
            { ...signatureFile, mimetype: 'image/gif' } as Express.Multer.File,
          ],
          photos: [photoFile],
        },
        '0001018',
      ),
    ).rejects.toMatchObject({ code: 415100 });
  });

  it('payload 引用的照片没有文件 → 400100', async () => {
    const { service } = createHarness({ dir });

    await expect(
      service.submit(payload, { signature: [signatureFile] }, '0001018'),
    ).rejects.toMatchObject({ code: 400100 });
  });

  it('围栏拒绝时不写库', async () => {
    const { service, geofence, prisma } = createHarness({ dir });
    geofence.assertArrival.mockRejectedValueOnce(
      Object.assign(new Error('too far'), { code: 403101 }),
    );

    await expect(
      service.submit(
        payload,
        { signature: [signatureFile], photos: [photoFile] },
        '0001018',
      ),
    ).rejects.toMatchObject({ code: 403101 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
