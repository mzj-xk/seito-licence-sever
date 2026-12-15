import {
  ClientNotFoundException,
  ShopNotFoundException,
} from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ShopsService } from './shops.service.js';

const shopRow = {
  shopCode: 'SH001',
  clientCode: 'C001',
  client: { nameZh: '稻香集團' },
  name: '稻香-尖沙咀店',
  nameEn: 'Rice Grain Restaurant - Tsim Sha Tsui',
  address: '香港尖沙咀彌敦道63號',
  contact: '陳生',
  tel: '+852 2123 4567',
  region: 'HK',
  lat: 22.2988,
  lng: 114.1722,
  maActive: true,
  broadbandCompany: 'HKT',
  broadbandExpiry: new Date('2027-03-31T00:00:00.000Z'),
  fixedIp: true,
  currentIp: '112.120.34.30',
  remoteMethod1: 'TeamViewer',
  remotePort1: 5938,
  remoteMethod2: 'AnyDesk',
  remotePort2: 7070,
  remoteContact: '陳生 / +852 9123 4567',
  remoteRemark: 'XT800: 9958109',
  remoteUpdatedAt: new Date('2026-09-23T09:17:13.000Z'),
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

const summary = {
  shopCode: 'SH001',
  clientCode: 'C001',
  clientName: '稻香集團',
  name: '稻香-尖沙咀店',
  nameEn: 'Rice Grain Restaurant - Tsim Sha Tsui',
  address: '香港尖沙咀彌敦道63號',
  contact: '陳生',
  tel: '+852 2123 4567',
  region: 'HK',
  maActive: true,
};

describe('ShopsService', () => {
  let clientFindUnique: ReturnType<typeof vi.fn>;
  let shopFindMany: ReturnType<typeof vi.fn>;
  let shopFindUnique: ReturnType<typeof vi.fn>;
  let service: ShopsService;

  beforeEach(() => {
    clientFindUnique = vi.fn();
    shopFindMany = vi.fn();
    shopFindUnique = vi.fn();
    service = new ShopsService({
      client: { findUnique: clientFindUnique },
      shop: { findMany: shopFindMany, findUnique: shopFindUnique },
    } as unknown as PrismaService);
  });

  describe('list', () => {
    it('返回全部门店摘要（含客户名）', async () => {
      shopFindMany.mockResolvedValue([shopRow]);

      const result = await service.list();

      expect(result).toEqual({ shops: [summary] });
      expect(shopFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: undefined, take: 200 }),
      );
    });

    it('带关键字时按门店名称或编码模糊搜索', async () => {
      shopFindMany.mockResolvedValue([]);

      await service.list('尖沙咀');

      expect(shopFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { name: { contains: '尖沙咀', mode: 'insensitive' } },
              { shopCode: { contains: '尖沙咀', mode: 'insensitive' } },
            ],
          },
        }),
      );
    });
  });

  describe('listByClient', () => {
    it('返回客户名下门店摘要', async () => {
      clientFindUnique.mockResolvedValue({ clientCode: 'C001' });
      shopFindMany.mockResolvedValue([shopRow]);

      const result = await service.listByClient('C001');

      expect(result).toEqual({ shops: [summary] });
      expect(shopFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { clientCode: 'C001' },
          take: 200,
        }),
      );
    });

    it('客户不存在时抛 ClientNotFoundException（404103）', async () => {
      clientFindUnique.mockResolvedValue(null);

      const error = await service.listByClient('C999').catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ClientNotFoundException);
      expect(error).toMatchObject({ code: ErrorCode.CLIENT_NOT_FOUND });
    });

    it('客户没有门店时返回空数组', async () => {
      clientFindUnique.mockResolvedValue({ clientCode: 'C001' });
      shopFindMany.mockResolvedValue([]);

      await expect(service.listByClient('C001')).resolves.toEqual({
        shops: [],
      });
    });
  });

  describe('get', () => {
    it('返回门店资料与所属客户', async () => {
      shopFindUnique.mockResolvedValue({
        ...shopRow,
        client: { clientCode: 'C001', nameZh: '稻香集團' },
      });

      const result = await service.get('SH001');

      expect(result).toMatchObject({
        ...summary,
        client: { clientCode: 'C001', name: '稻香集團' },
        lat: 22.2988,
        lng: 114.1722,
        broadbandCompany: 'HKT',
        broadbandExpiry: '2027-03-31T00:00:00.000Z',
        fixedIp: true,
        currentIp: '112.120.34.30',
        method1: 'TeamViewer',
        port1: 5938,
        method2: 'AnyDesk',
        port2: 7070,
        remoteContact: '陳生 / +852 9123 4567',
        remoteRemark: 'XT800: 9958109',
        remoteUpdatedAt: '2026-09-23T09:17:13.000Z',
      });
    });

    it('门店不存在时抛 ShopNotFoundException（404107）', async () => {
      shopFindUnique.mockResolvedValue(null);

      const error = await service.get('SH999').catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ShopNotFoundException);
      expect(error).toMatchObject({ code: ErrorCode.SHOP_NOT_FOUND });
    });
  });
});
