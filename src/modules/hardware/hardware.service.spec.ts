import {
  HardwareNotFoundException,
  ShopNotFoundException,
} from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { HardwareService } from './hardware.service.js';

const deviceRow = {
  id: 'DEV-SH001-01',
  sn: 'PP975500W003260043',
  warrantyScope: 'PARTS_AND_LABOUR',
  equipmentStatus: 'CUSTOMER',
  warrantyEnd: new Date('2027-12-31T00:00:00.000Z'),
  location: '前台收銀位',
  model: {
    code: 'PP-9755W',
    nameZh: '15.6 吋輕觸電腦',
    nameEn: 'FEC PP-9755W 15.6-inch Terminal',
    brand: 'FEC',
    equipmentType: {
      code: 'TOUCH_PC',
      nameZh: '輕觸電腦',
      nameEn: 'Touch Terminal',
    },
  },
};

const expectedItem = {
  id: 'DEV-SH001-01',
  sn: 'PP975500W003260043',
  model: {
    code: 'PP-9755W',
    nameZh: '15.6 吋輕觸電腦',
    nameEn: 'FEC PP-9755W 15.6-inch Terminal',
    brand: 'FEC',
  },
  equipmentType: {
    code: 'TOUCH_PC',
    nameZh: '輕觸電腦',
    nameEn: 'Touch Terminal',
  },
  warrantyScope: 'PARTS_AND_LABOUR',
  equipmentStatus: 'CUSTOMER',
  warrantyEnd: '2027-12-31T00:00:00.000Z',
  location: '前台收銀位',
};

const shopRow = {
  shopCode: 'SH001',
  name: '稻香-尖沙咀店',
  client: { clientCode: 'C001', nameZh: '稻香集團' },
};

describe('HardwareService', () => {
  let shopFindUnique: ReturnType<typeof vi.fn>;
  let deviceFindMany: ReturnType<typeof vi.fn>;
  let deviceFindUnique: ReturnType<typeof vi.fn>;
  let service: HardwareService;

  beforeEach(() => {
    shopFindUnique = vi.fn();
    deviceFindMany = vi.fn();
    deviceFindUnique = vi.fn();
    service = new HardwareService({
      shop: { findUnique: shopFindUnique },
      device: { findMany: deviceFindMany, findUnique: deviceFindUnique },
    } as unknown as PrismaService);
  });

  describe('listByShop', () => {
    it('返回门店与硬件卡片数据（分类 / 型号 / SN / 保养范围）', async () => {
      shopFindUnique.mockResolvedValue(shopRow);
      deviceFindMany.mockResolvedValue([deviceRow]);

      const result = await service.listByShop('SH001');

      expect(result).toEqual({
        shop: {
          shopCode: 'SH001',
          name: '稻香-尖沙咀店',
          client: { clientCode: 'C001', name: '稻香集團' },
        },
        hardware: [expectedItem],
      });
      expect(deviceFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { shopCode: 'SH001' },
          take: 100,
        }),
      );
    });

    it('门店不存在时抛 ShopNotFoundException（404107）', async () => {
      shopFindUnique.mockResolvedValue(null);

      const error = await service.listByShop('SH999').catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ShopNotFoundException);
      expect(error).toMatchObject({ code: ErrorCode.SHOP_NOT_FOUND });
    });

    it('limit 参数决定单次返回上限', async () => {
      shopFindUnique.mockResolvedValue(shopRow);
      deviceFindMany.mockResolvedValue([]);

      await service.listByShop('SH001', 20);

      expect(deviceFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 20 }),
      );
    });

    it('门店没有登记设备时返回空数组', async () => {
      shopFindUnique.mockResolvedValue(shopRow);
      deviceFindMany.mockResolvedValue([]);

      await expect(service.listByShop('SH001')).resolves.toEqual({
        shop: {
          shopCode: 'SH001',
          name: '稻香-尖沙咀店',
          client: { clientCode: 'C001', name: '稻香集團' },
        },
        hardware: [],
      });
    });
  });

  describe('getBySn', () => {
    it('按 SN 返回设备、门店与客户', async () => {
      deviceFindUnique.mockResolvedValue({
        ...deviceRow,
        shop: shopRow,
      });

      const result = await service.getBySn('PP975500W003260043');

      expect(result).toEqual({
        ...expectedItem,
        shop: { shopCode: 'SH001', name: '稻香-尖沙咀店' },
        client: { clientCode: 'C001', name: '稻香集團' },
      });
    });

    it('SN 不存在时抛 HardwareNotFoundException（404101）', async () => {
      deviceFindUnique.mockResolvedValue(null);

      const error = await service.getBySn('NOPE').catch((e: unknown) => e);

      expect(error).toBeInstanceOf(HardwareNotFoundException);
      expect(error).toMatchObject({ code: ErrorCode.HARDWARE_NOT_FOUND });
    });
  });
});
