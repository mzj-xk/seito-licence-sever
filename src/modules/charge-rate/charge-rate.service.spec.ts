import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ChargeRateService } from './charge-rate.service.js';

function createService() {
  const prisma = {
    appPerCallChargeRate: {
      findMany: vi.fn().mockResolvedValue([]),
    },
  };

  return {
    service: new ChargeRateService(prisma as unknown as PrismaService),
    prisma,
  };
}

describe('ChargeRateService', () => {
  it('只查今天生效的版本（effectiveFrom <= 今天 <= effectiveTo）', async () => {
    const { service, prisma } = createService();

    await service.listCurrent();

    expect(prisma.appPerCallChargeRate.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          effectiveFrom: { lte: expect.any(Date) },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: expect.any(Date) } }],
        },
      }),
    );
  });

  it('把 BigInt / Decimal / Date 转成 JSON 友好的值', async () => {
    const { service, prisma } = createService();
    prisma.appPerCallChargeRate.findMany.mockResolvedValue([
      {
        id: 1n,
        region: 'CN',
        currency: 'CNY',
        category: 'ON_SITE_LABOR',
        timeBand: 'OFFICE',
        area: 'CORE4',
        deviceClass: null,
        unit: 'HOUR',
        amount: '450.00',
        minQty: '2.00',
        minAmount: null,
        note: '深圳/广州/上海/北京',
        effectiveFrom: new Date('2018-01-01T00:00:00.000Z'),
        effectiveTo: null,
        createdAt: new Date('2026-12-23T03:00:00.000Z'),
      },
    ]);

    const rates = await service.listCurrent();

    expect(rates).toEqual([
      {
        id: '1',
        region: 'CN',
        currency: 'CNY',
        category: 'ON_SITE_LABOR',
        timeBand: 'OFFICE',
        area: 'CORE4',
        deviceClass: null,
        unit: 'HOUR',
        amount: 450,
        minQty: 2,
        minAmount: null,
        note: '深圳/广州/上海/北京',
        effectiveFrom: '2018-01-01',
      },
    ]);
  });
});
