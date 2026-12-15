import type { Shop } from '../../generated/prisma/client.js';
import { ClientNotFoundException } from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ClientsService } from './clients.service.js';

const client: Shop = {
  clientCode: 'C001',
  name: '稻香-尖沙咀店',
  nameEn: 'Rice Grain Restaurant - Tsim Sha Tsui',
  company: '稻香集團',
  chainCode: 'TAO-HS',
  address: '香港尖沙咀彌敦道63號',
  contact: '陳生',
  tel: '+852 2123 4567',
  fax: '+852 2123 4568',
  email: 'tst@ricegrain.example',
  region: 'HK',
  lat: 22.2988,
  lng: 114.1722,
  maActive: true,
  warrantyStart: new Date('2026-01-01T00:00:00.000Z'),
  warrantyEnd: new Date('2027-12-31T00:00:00.000Z'),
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

describe('ClientsService', () => {
  let findMany: ReturnType<typeof vi.fn>;
  let findUnique: ReturnType<typeof vi.fn>;
  let service: ClientsService;

  beforeEach(() => {
    findMany = vi.fn();
    findUnique = vi.fn();
    service = new ClientsService({
      shop: { findMany, findUnique },
    } as unknown as PrismaService);
  });

  describe('list', () => {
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

  describe('get', () => {
    it('返回客户资料：基本資料、保養、遠程支援', async () => {
      findUnique.mockResolvedValue({ ...client, _count: { devices: 4 } });

      const result = await service.get('C001');

      expect(result).toMatchObject({
        clientCode: 'C001',
        name: '稻香-尖沙咀店',
        nameEn: 'Rice Grain Restaurant - Tsim Sha Tsui',
        company: '稻香集團',
        chainCode: 'TAO-HS',
        fax: '+852 2123 4568',
        email: 'tst@ricegrain.example',
        maActive: true,
        deviceCount: 4,
        warrantyStart: '2026-01-01T00:00:00.000Z',
        warrantyEnd: '2027-12-31T00:00:00.000Z',
        remote: {
          broadbandCompany: 'HKT',
          broadbandExpiry: '2027-03-31T00:00:00.000Z',
          fixedIp: true,
          currentIp: '112.120.34.30',
          method1: 'TeamViewer',
          port1: 5938,
          method2: 'AnyDesk',
          port2: 7070,
          contact: '陳生 / +852 9123 4567',
          remark: 'XT800: 9958109',
          updatedAt: '2026-09-23T09:17:13.000Z',
        },
      });
      expect(findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { clientCode: 'C001' },
          include: { _count: { select: { devices: true } } },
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
