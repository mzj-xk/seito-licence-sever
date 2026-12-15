import type { Client } from '../../generated/prisma/client.js';
import { ClientNotFoundException } from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ClientsService } from './clients.service.js';

const client: Client = {
  clientCode: 'C001',
  chainCode: 'TAO-HS',
  nameZh: '稻香集團',
  nameEn: 'Rice Grain Group',
  billName: '稻香集團有限公司',
  maName: '稻香集團',
  tel: '+852 2123 4500',
  fax: '+852 2123 4501',
  email: 'group@ricegrain.example',
  address: '香港尖沙咀彌敦道63號',
  region: 'HK',
  maActive: true,
  warrantyStart: new Date('2026-01-01T00:00:00.000Z'),
  warrantyEnd: new Date('2027-12-31T00:00:00.000Z'),
  remark: null,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

const withChain = {
  ...client,
  chain: { nameZh: '稻香集團' },
  _count: { shops: 2 },
};

describe('ClientsService', () => {
  let findMany: ReturnType<typeof vi.fn>;
  let findUnique: ReturnType<typeof vi.fn>;
  let service: ClientsService;

  beforeEach(() => {
    findMany = vi.fn();
    findUnique = vi.fn();
    service = new ClientsService({
      client: { findMany, findUnique },
    } as unknown as PrismaService);
  });

  describe('list', () => {
    it('返回客户列表摘要（含连锁名与门店数）', async () => {
      findMany.mockResolvedValue([withChain]);

      const result = await service.list();

      expect(result.clients).toEqual([
        {
          clientCode: 'C001',
          name: '稻香集團',
          nameEn: 'Rice Grain Group',
          chainCode: 'TAO-HS',
          chainName: '稻香集團',
          tel: '+852 2123 4500',
          email: 'group@ricegrain.example',
          region: 'HK',
          maActive: true,
          shopCount: 2,
        },
      ]);
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: undefined,
          take: 200,
          include: {
            chain: { select: { nameZh: true } },
            _count: { select: { shops: true } },
          },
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
              { nameZh: { contains: '稻香', mode: 'insensitive' } },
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

  describe('get', () => {
    it('返回客户资料：合约、账单名、连锁', async () => {
      findUnique.mockResolvedValue(withChain);

      const result = await service.get('C001');

      expect(result).toMatchObject({
        clientCode: 'C001',
        name: '稻香集團',
        nameEn: 'Rice Grain Group',
        chainCode: 'TAO-HS',
        chainName: '稻香集團',
        billName: '稻香集團有限公司',
        maName: '稻香集團',
        fax: '+852 2123 4501',
        email: 'group@ricegrain.example',
        maActive: true,
        shopCount: 2,
        warrantyStart: '2026-01-01T00:00:00.000Z',
        warrantyEnd: '2027-12-31T00:00:00.000Z',
      });
      expect(findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { clientCode: 'C001' },
          include: {
            chain: { select: { nameZh: true } },
            _count: { select: { shops: true } },
          },
        }),
      );
    });

    it('客户不存在时抛 ClientNotFoundException（404103）', async () => {
      findUnique.mockResolvedValue(null);

      const error = await service.get('C999').catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ClientNotFoundException);
      expect(error).toMatchObject({ code: ErrorCode.CLIENT_NOT_FOUND });
    });
  });
});
