import { ModelNotFoundException } from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PartsService } from '../parts/parts.service.js';
import { ModelsService } from './models.service.js';

describe('ModelsService', () => {
  it('型号不存在时抛 ModelNotFoundException', async () => {
    const prisma = {
      model: { findUnique: vi.fn().mockResolvedValue(null), findMany: vi.fn() },
    };
    const parts = { list: vi.fn() };
    const service = new ModelsService(
      prisma as unknown as PrismaService,
      parts as unknown as PartsService,
    );

    await expect(service.listParts('NOPE', {})).rejects.toBeInstanceOf(
      ModelNotFoundException,
    );
    expect(parts.list).not.toHaveBeenCalled();
  });

  it('按型号查零件时把 modelCode 合并进查询条件', async () => {
    const prisma = {
      model: {
        findUnique: vi.fn().mockResolvedValue({ code: 'TM-T88' }),
        findMany: vi.fn(),
      },
    };
    const parts = { list: vi.fn().mockResolvedValue({ parts: [] }) };
    const service = new ModelsService(
      prisma as unknown as PrismaService,
      parts as unknown as PartsService,
    );

    await service.listParts('TM-T88', { kw: '打印', sort: 'min_stock_desc' });

    expect(parts.list).toHaveBeenCalledWith({
      kw: '打印',
      sort: 'min_stock_desc',
      modelCode: 'TM-T88',
    });
  });

  it('返回型号列表摘要', async () => {
    const prisma = {
      model: {
        findUnique: vi.fn(),
        findMany: vi.fn().mockResolvedValue([
          {
            code: 'TM-T88',
            nameZh: '熱感票據印機',
            nameEn: 'Printer',
            brand: 'Epson',
          },
        ]),
      },
    };
    const service = new ModelsService(
      prisma as unknown as PrismaService,
      { list: vi.fn() } as unknown as PartsService,
    );

    const result = await service.list();

    expect(result.models).toEqual([
      {
        code: 'TM-T88',
        nameZh: '熱感票據印機',
        nameEn: 'Printer',
        brand: 'Epson',
      },
    ]);
  });
});
