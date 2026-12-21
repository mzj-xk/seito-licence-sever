import { describe, expect, it, vi } from 'vitest';
import { PartNotFoundException } from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PartsService } from './parts.service.js';

const partRow = {
  code: '00L8369',
  desc1: '**IBM 4610-1NR Interface Card. RS-232, 24V',
  desc2: '**IBM 4610-1NR 接口卡. RS-232, 24V',
  stock: 3,
  min_stock: 2,
  max_stock: 10,
  standard_selling_price: 1564,
  cost: 900,
  max_discount: 5,
  discontinue_date: null,
  model_count: 2,
};

function createService(responses: unknown[][]) {
  const queryRaw = vi.fn();

  for (const response of responses) {
    queryRaw.mockResolvedValueOnce(response);
  }

  return {
    service: new PartsService({ $queryRaw: queryRaw } as unknown as PrismaService),
    queryRaw,
  };
}

describe('PartsService', () => {
  it('列表映射名称、价格、状态与 total', async () => {
    const { service } = createService([[partRow], [{ count: 1 }]]);

    const result = await service.list({});

    expect(result.total).toBe(1);
    expect(result.parts[0]).toEqual({
      code: '00L8369',
      nameZh: 'IBM 4610-1NR 接口卡. RS-232, 24V',
      nameEn: 'IBM 4610-1NR Interface Card. RS-232, 24V',
      stock: 3,
      minStock: 2,
      maxStock: 10,
      price: 1564,
      cost: 900,
      maxDiscount: 5,
      currency: 'HKD',
      iconUrl: null,
      status: 'ACTIVE',
      modelCount: 2,
    });
    expect(result.parts[0]).not.toHaveProperty('modelCodes');
  });

  it('includeModelCodes=true 时列表返回合用型号', async () => {
    const { service } = createService([
      [{ ...partRow, model_codes: ['I1115', 'I1473'] }],
      [{ count: 1 }],
    ]);

    const result = await service.list({ includeModelCodes: true });

    expect(result.parts[0]?.modelCodes).toEqual(['I1115', 'I1473']);
    expect(result.parts[0]?.modelCount).toBe(2);
  });

  it('停用零件状态为 DISCONTINUED', async () => {
    const { service } = createService([
      [{ ...partRow, discontinue_date: new Date() }],
      [{ count: 1 }],
    ]);

    const result = await service.list({ status: 'DISCONTINUED' });

    expect(result.parts[0]?.status).toBe('DISCONTINUED');
  });

  it('详情返回适用型号，找不到抛 PartNotFoundException', async () => {
    const { service } = createService([
      [partRow],
      [{ model_code: 'I1115' }, { model_code: 'I1473' }],
    ]);

    const detail = await service.detail('00L8369');
    expect(detail.modelCodes).toEqual(['I1115', 'I1473']);

    const missing = createService([[]]);
    await expect(missing.service.detail('NOPE')).rejects.toBeInstanceOf(
      PartNotFoundException,
    );
  });

  it('型号列表支持关键词与条数', async () => {
    const { service, queryRaw } = createService([
      [{ code: 'E0001', desc1: 'ASUS 21.5" Monitor', desc2: 'ASUS 21.5" 顯示器' }],
    ]);

    const result = await service.listModels('asus', 50);

    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(result.models[0]).toEqual({
      code: 'E0001',
      nameZh: 'ASUS 21.5" 顯示器',
      nameEn: 'ASUS 21.5" Monitor',
    });
  });

  it('型号列表不带关键词时全量返回', async () => {
    const { service } = createService([
      [{ code: 'E0001', desc1: 'ASUS 21.5" Monitor', desc2: 'ASUS 21.5" 顯示器' }],
    ]);

    const result = await service.listModels();

    expect(result.models[0]).toEqual({
      code: 'E0001',
      nameZh: 'ASUS 21.5" 顯示器',
      nameEn: 'ASUS 21.5" Monitor',
    });
  });
});
