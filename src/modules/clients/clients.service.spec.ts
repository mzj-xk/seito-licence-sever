import type { Shop } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ClientsService } from './clients.service.js';

const client: Shop = {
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

describe('ClientsService', () => {
  let findMany: ReturnType<typeof vi.fn>;
  let service: ClientsService;

  beforeEach(() => {
    findMany = vi.fn();
    service = new ClientsService({
      shop: { findMany },
    } as unknown as PrismaService);
  });

  it('返回客户列表摘要（含已登记设备数）', async () => {
    findMany.mockResolvedValue([{ ...client, _count: { devices: 3 } }]);

    const result = await service.list();

    expect(result.clients).toEqual([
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
        deviceCount: 3,
      },
    ]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: undefined,
        take: 200,
        include: { _count: { select: { devices: true } } },
      }),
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

  it('没有匹配客户时返回空数组', async () => {
    findMany.mockResolvedValue([]);

    await expect(service.list('不存在')).resolves.toEqual({ clients: [] });
  });
});
