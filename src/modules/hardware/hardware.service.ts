import { Injectable } from '@nestjs/common';
import {
  HardwareNotFoundException,
  ShopNotFoundException,
} from '../../common/http/business.exception.js';
import type {
  DeviceStatus,
  EquipmentStatus,
  RecordType,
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

/** 单条维修记录（PRD P08 列表 + P09 详情字段） */
export interface ServiceRecordItem {
  srNo: string;
  /** 设备序列号（与查询参数一致，便于客户端直接复用） */
  sn: string;
  type: RecordType;
  /** 维修完成时间 = 单头的离场时间；历史数据缺失时退回创建时间 */
  repairedAt: string;
  jobId: string | null;
  jobNo: string | null;
  staffId: string;
  problem: string;
  problemSet: string | null;
  problemCause: string | null;
  solution: string | null;
  remark: string | null;
}

/** PRD P08：扫 SN 反查设备，附带门店、客户与最近 5 次维修记录 */
export interface HardwareDetail extends HardwareItem {
  shop: { shopCode: string; name: string };
  client: { clientCode: string; name: string };
  /** 最近 5 次维修，按离场时间倒序 */
  records: ServiceRecordItem[];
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

interface ServiceRecordRow {
  serialNo: string;
  problem: string;
  problemSet: string | null;
  problemCause: string | null;
  solution: string | null;
  problemRemark: string | null;
  record: {
    recordNo: string;
    type: RecordType;
    jobId: string | null;
    staffId: string;
    createdAt: Date;
    job: { jobNo: string } | null;
    sr: { departureAt: Date | null } | null;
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

function toServiceRecordItem(row: ServiceRecordRow): ServiceRecordItem {
  const repairedAt =
    row.record.sr?.departureAt ?? row.record.createdAt;

  return {
    srNo: row.record.recordNo,
    sn: row.serialNo,
    type: row.record.type,
    repairedAt: repairedAt.toISOString(),
    jobId: row.record.jobId,
    jobNo: row.record.job?.jobNo ?? null,
    staffId: row.record.staffId,
    problem: row.problem,
    problemSet: row.problemSet,
    problemCause: row.problemCause,
    solution: row.solution,
    remark: row.problemRemark,
  };
}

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

    // PRD P08：一次请求带回最近 5 次维修记录（机器行 + 目录 + SR 明细）
    const records = await this.prisma.serviceRecordDevice.findMany({
      where: { serialNo: sn },
      orderBy: { record: { sr: { departureAt: 'desc' } } },
      take: 5,
      select: {
        serialNo: true,
        problem: true,
        problemSet: true,
        problemCause: true,
        solution: true,
        problemRemark: true,
        record: {
          select: {
            recordNo: true,
            type: true,
            jobId: true,
            staffId: true,
            createdAt: true,
            job: { select: { jobNo: true } },
            sr: { select: { departureAt: true } },
          },
        },
      },
    });

    const { shop, ...hardware } = device;

    return {
      ...toHardwareItem(hardware),
      shop: { shopCode: shop.shopCode, name: shop.name },
      client: {
        clientCode: shop.client.clientCode,
        name: shop.client.nameZh,
      },
      records: records.map((record) => toServiceRecordItem(record)),
    };
  }
}
