import type { Shop } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ShopsService } from './shops.service.js';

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

describe('ShopsService', () => {
  let findMany: ReturnType<typeof vi.fn>;
  let service: ShopsService;

  beforeEach(() => {
    findMany = vi.fn();
    service = new ShopsService({
      shop: { findMany },
    } as unknown as PrismaService);
  });

  it('返回店铺列表摘要', async () => {
    findMany.mockResolvedValue([shop]);

    const result = await service.list();

    expect(result.shops).toEqual([
      {
        clientCode: 'C001',
        name: '稻香-尖沙咀店',
        address: '香港尖沙咀彌敦道63號',
        contact: '陳生',
        tel: '+852 2123 4567',
        region: 'HK',
        lat: 22.2988,
        lng: 114.1722,
        maActive: true,
      },
    ]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: undefined, take: 200 }),
    );
  });

  it('带关键字时按名称或编码模糊搜索（不区分大小写）', async () => {
    findMany.mockResolvedValue([]);

    await service.list('稻香');

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { name: { contains: '稻香', mode: 'insensitive' } },
            { clientCode: { contains: '稻香', mode: 'insensitive' } },
          ],
        },
      }),
    );
  });
});
