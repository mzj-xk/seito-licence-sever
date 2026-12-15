import { Injectable } from '@nestjs/common';
import {
  HardwareNotFoundException,
  ShopNotFoundException,
} from '../../common/http/business.exception.js';
import type {
  DeviceStatus,
  EquipmentStatus,
  WarrantyScope,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface EquipmentTypeSummary {
  code: string;
  nameZh: string;
  nameEn: string | null;
}

export interface HardwareModelSummary {
  code: string;
  nameZh: string;
  nameEn: string | null;
  brand: string | null;
}

/** PRD P07 卡片：分类、保养范围标签、完整型号、SN */
export interface HardwareItem {
  id: string;
  sn: string;
  model: HardwareModelSummary;
  equipmentType: EquipmentTypeSummary | null;
  equipmentStatus: EquipmentStatus;
  status: DeviceStatus;
  warrantyScope: WarrantyScope;
  warrantyStart: string | null;
  warrantyEnd: string | null;
  currentWarrantyScope: WarrantyScope | null;
  currentWarrantyStart: string | null;
  currentWarrantyEnd: string | null;
  deliveredAt: string | null;
  startUseDate: string | null;
  location: string | null;
  locationAdditional: string | null;
  remark: string | null;
}

export interface ClientHardware {
  shop: {
    shopCode: string;
    name: string;
    client: { clientCode: string; name: string };
  };
  hardware: HardwareItem[];
}

/** PRD P08：扫 SN 反查设备，附带门店与客户 */
export interface HardwareDetail extends HardwareItem {
  shop: { shopCode: string; name: string };
  client: { clientCode: string; name: string };
}

interface DeviceRow {
  id: string;
  sn: string;
  equipmentStatus: EquipmentStatus;
  status: DeviceStatus;
  warrantyScope: WarrantyScope;
  warrantyStart: Date | null;
  warrantyEnd: Date | null;
  currentWarrantyScope: WarrantyScope | null;
  currentWarrantyStart: Date | null;
  currentWarrantyEnd: Date | null;
  deliveredAt: Date | null;
  startUseDate: Date | null;
  location: string | null;
  locationAdditional: string | null;
  remark: string | null;
  model: {
    code: string;
    nameZh: string;
    nameEn: string | null;
    brand: string | null;
    equipmentType: EquipmentTypeSummary | null;
  };
}

const HARDWARE_SELECT = {
  id: true,
  sn: true,
  equipmentStatus: true,
  status: true,
  warrantyScope: true,
  warrantyStart: true,
  warrantyEnd: true,
  currentWarrantyScope: true,
  currentWarrantyStart: true,
  currentWarrantyEnd: true,
  deliveredAt: true,
  startUseDate: true,
  location: true,
  locationAdditional: true,
  remark: true,
  model: {
    select: {
      code: true,
      nameZh: true,
      nameEn: true,
      brand: true,
      equipmentType: { select: { code: true, nameZh: true, nameEn: true } },
    },
  },
} as const;

const DEFAULT_LIMIT = 100;

function toHardwareItem(device: DeviceRow): HardwareItem {
  return {
    id: device.id,
    sn: device.sn,
    model: {
      code: device.model.code,
      nameZh: device.model.nameZh,
      nameEn: device.model.nameEn,
      brand: device.model.brand,
    },
    equipmentType: device.model.equipmentType,
    equipmentStatus: device.equipmentStatus,
    status: device.status,
    warrantyScope: device.warrantyScope,
    warrantyStart: device.warrantyStart?.toISOString() ?? null,
    warrantyEnd: device.warrantyEnd?.toISOString() ?? null,
    currentWarrantyScope: device.currentWarrantyScope,
    currentWarrantyStart: device.currentWarrantyStart?.toISOString() ?? null,
    currentWarrantyEnd: device.currentWarrantyEnd?.toISOString() ?? null,
    deliveredAt: device.deliveredAt?.toISOString() ?? null,
    startUseDate: device.startUseDate?.toISOString() ?? null,
    location: device.location,
    locationAdditional: device.locationAdditional,
    remark: device.remark,
  };
}

@Injectable()
export class HardwareService {
  constructor(private readonly prisma: PrismaService) {}

  /** PRD P07：门店名下已登记设备 */
  async listByShop(
    shopCode: string,
    limit: number = DEFAULT_LIMIT,
  ): Promise<ClientHardware> {
    const shop = await this.prisma.shop.findUnique({
      where: { shopCode },
      select: {
        shopCode: true,
        name: true,
        client: { select: { clientCode: true, nameZh: true } },
      },
    });

    if (!shop) {
      throw new ShopNotFoundException(shopCode);
    }

    const devices = await this.prisma.device.findMany({
      where: { shopCode },
      orderBy: [{ equipmentStatus: 'asc' }, { sn: 'asc' }],
      take: limit,
      select: HARDWARE_SELECT,
    });

    return {
      shop: {
        shopCode: shop.shopCode,
        name: shop.name,
        client: {
          clientCode: shop.client.clientCode,
          name: shop.client.nameZh,
        },
      },
      hardware: devices.map(toHardwareItem),
    };
  }

  /** PRD P08：按 SN 反查设备 */
  async getBySn(sn: string): Promise<HardwareDetail> {
    const device = await this.prisma.device.findUnique({
      where: { sn },
      select: {
        ...HARDWARE_SELECT,
        shop: {
          select: {
            shopCode: true,
            name: true,
            client: { select: { clientCode: true, nameZh: true } },
          },
        },
      },
    });

    if (!device) {
      throw new HardwareNotFoundException(sn);
    }

    const { shop, ...hardware } = device;

    return {
      ...toHardwareItem(hardware),
      shop: { shopCode: shop.shopCode, name: shop.name },
      client: {
        clientCode: shop.client.clientCode,
        name: shop.client.nameZh,
      },
    };
  }
}
