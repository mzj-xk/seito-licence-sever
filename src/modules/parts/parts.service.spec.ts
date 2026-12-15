import type { Part } from '../../generated/prisma/client.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { PartNotFoundException } from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PartsService } from './parts.service.js';

const part: Part = {
  code: 'PART-001',
  nameZh: '打印頭',
  nameEn: 'Print Head',
  stock: 12,
  minStock: 8,
  maxStock: 30,
  price: '680' as unknown as Part['price'],
  cost: '420' as unknown as Part['cost'],
  maxDiscount: '10' as unknown as Part['maxDiscount'],
  currency: 'HKD',
  iconUrl: null,
  status: 'ACTIVE',
  discontinueAt: null,
  deletedAt: null,
  createdAt: new Date('2026-12-15T00:00:00.000Z'),
  updatedAt: new Date('2026-12-15T00:00:00.000Z'),
};

function createPrismaMock() {
  const mock = {
    part: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    partModel: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
    model: { findMany: vi.fn() },
    $transaction: vi.fn(),
  };

  mock.$transaction.mockImplementation((arg: unknown): unknown =>
    typeof arg === 'function'
      ? (arg as (tx: unknown) => unknown)(mock)
      : Promise.all(arg as Promise<unknown>[]),
  );

  return mock;
}

describe('PartsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: PartsService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new PartsService(prisma as unknown as PrismaService);
  });

  describe('list', () => {
    it('默认过滤软删除，关键字匹配编号/中英名', async () => {
      prisma.part.findMany.mockResolvedValue([{ ...part, models: [] }]);

      const result = await service.list({ kw: '打印' });

      expect(result.parts).toHaveLength(1);
      expect(result.parts[0]?.price).toBe(680);
      expect(prisma.part.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            deletedAt: null,
            OR: [
              { code: { contains: '打印', mode: 'insensitive' } },
              { nameZh: { contains: '打印', mode: 'insensitive' } },
              { nameEn: { contains: '打印', mode: 'insensitive' } },
            ],
          },
          orderBy: [{ code: 'asc' }],
          take: 200,
        }),
      );
    });

    it('按最少存量降序排序', async () => {
      prisma.part.findMany.mockResolvedValue([]);

      await service.list({ sort: 'min_stock_desc' });

      expect(prisma.part.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ minStock: 'desc' }, { code: 'asc' }],
        }),
      );
    });

    it('按型号过滤走合用关系', async () => {
      prisma.part.findMany.mockResolvedValue([]);

      await service.list({ modelCode: 'TM-T88' });

      expect(prisma.part.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deletedAt: null, models: { some: { modelCode: 'TM-T88' } } },
        }),
      );
    });
  });

  describe('get', () => {
    it('不存在时抛 PartNotFoundException', async () => {
      prisma.part.findFirst.mockResolvedValue(null);

      await expect(service.get('NOPE')).rejects.toBeInstanceOf(
        PartNotFoundException,
      );
    });
  });

  describe('create', () => {
    const dto = {
      code: 'PART-009',
      nameZh: '齒輪',
      price: 120,
      modelCodes: ['TM-T88'],
    };

    it('编号重复时抛 409101', async () => {
      prisma.part.findUnique.mockResolvedValue({ code: 'PART-009' });

      await expect(service.create(dto)).rejects.toMatchObject({
        code: ErrorCode.PART_CODE_CONFLICT,
      });
    });

    it('型号不存在时抛 404106', async () => {
      prisma.part.findUnique.mockResolvedValue(null);
      prisma.model.findMany.mockResolvedValue([]);

      await expect(service.create(dto)).rejects.toMatchObject({
        code: ErrorCode.MODEL_NOT_FOUND,
      });
    });

    it('创建时写入合用关系并返回摘要', async () => {
      prisma.part.findUnique.mockResolvedValue(null);
      prisma.model.findMany.mockResolvedValue([{ code: 'TM-T88' }]);
      prisma.part.create.mockResolvedValue({
        ...part,
        code: 'PART-009',
        models: [{ modelCode: 'TM-T88' }],
      });

      const result = await service.create(dto);

      expect(result.code).toBe('PART-009');
      expect(result.modelCodes).toEqual(['TM-T88']);
      expect(prisma.part.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            code: 'PART-009',
            currency: 'HKD',
            status: 'ACTIVE',
            models: { create: [{ modelCode: 'TM-T88' }] },
          }),
        }),
      );
    });
  });

  describe('update', () => {
    it('传入 modelCodes 时整体替换合用关系', async () => {
      prisma.part.findFirst.mockResolvedValue({ code: 'PART-001' });
      prisma.model.findMany.mockResolvedValue([{ code: 'XD7R' }]);
      prisma.part.update.mockResolvedValue({
        ...part,
        models: [{ modelCode: 'XD7R' }],
      });

      const result = await service.update('PART-001', {
        minStock: 20,
        modelCodes: ['XD7R'],
      });

      expect(prisma.partModel.deleteMany).toHaveBeenCalledWith({
        where: { partCode: 'PART-001' },
      });
      expect(prisma.partModel.createMany).toHaveBeenCalledWith({
        data: [{ partCode: 'PART-001', modelCode: 'XD7R' }],
      });
      expect(prisma.part.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ minStock: 20 }),
        }),
      );
      expect(result.modelCodes).toEqual(['XD7R']);
    });

    it('停用时记录 discontinueAt', async () => {
      prisma.part.findFirst.mockResolvedValue({ code: 'PART-001' });
      prisma.part.update.mockResolvedValue({
        ...part,
        status: 'DISCONTINUED',
        models: [],
      });

      await service.update('PART-001', { status: 'DISCONTINUED' });

      expect(prisma.part.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'DISCONTINUED',
            discontinueAt: expect.any(Date),
          }),
        }),
      );
    });
  });

  describe('remove', () => {
    it('软删除：写 deletedAt 并置为停用', async () => {
      prisma.part.findFirst.mockResolvedValue({ code: 'PART-001' });
      prisma.part.update.mockResolvedValue({ ...part, deletedAt: new Date() });

      const result = await service.remove('PART-001');

      expect(result).toEqual({ code: 'PART-001', deleted: true });
      expect(prisma.part.update).toHaveBeenCalledWith({
        where: { code: 'PART-001' },
        data: { deletedAt: expect.any(Date), status: 'DISCONTINUED' },
      });
    });
  });

  describe('listModelsOfPart', () => {
    it('返回零件适用的型号', async () => {
      prisma.part.findFirst.mockResolvedValue({ ...part, models: [] });
      prisma.partModel.findMany.mockResolvedValue([
        {
          partCode: 'PART-001',
          modelCode: 'TM-T88',
          model: { code: 'TM-T88', nameZh: '熱感票據印機', nameEn: 'Printer' },
        },
      ]);

      const result = await service.listModelsOfPart('PART-001');

      expect(result.models).toEqual([
        { code: 'TM-T88', nameZh: '熱感票據印機', nameEn: 'Printer' },
      ]);
    });
  });
});
