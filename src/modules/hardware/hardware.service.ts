import { Injectable } from '@nestjs/common';
import {
  HardwareNotFoundException,
  ShopNotFoundException,
} from '../../common/http/business.exception.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  toPartSummary,
  type PartRow,
  type PartSummary,
} from '../parts/parts.service.js';
import { mapRegion } from '../../common/region.js';
import { legacyIso } from '../../common/legacy-time.js';

export type WarrantyScope = 'PARTS_AND_LABOUR' | 'LABOUR_ONLY' | 'NONE';
export type EquipmentStatus = 'CUSTOMER' | 'SEITO_EQUIPMENT';
export type DeviceStatus =
  | 'IN_USE'
  | 'IDLE'
  | 'UNDER_REPAIR'
  | 'WRITTEN_OFF'
  | 'ON_LOAN';

export interface ClientRef {
  clientCode: string;
  name: string;
}

export interface ShopDetail {
  shopCode: string;
  clientCode: string;
  clientName: string;
  name: string;
  nameEn: string | null;
  address: string | null;
  contact: string | null;
  tel: string | null;
  region: string;
  maActive: boolean;
  client: ClientRef;
  lat: number | null;
  lng: number | null;
  broadbandCompany: string | null;
  broadbandExpiry: string | null;
  fixedIp: boolean;
  currentIp: string | null;
  method1: string | null;
  port1: number | null;
  method2: string | null;
  port2: number | null;
  remoteContact: string | null;
  remoteRemark: string | null;
  remoteUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ShopSummary {
  shopCode: string;
  clientCode: string;
  clientName: string;
  name: string;
  nameEn: string | null;
  address: string | null;
  contact: string | null;
  tel: string | null;
  region: string;
  maActive: boolean;
}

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

export interface ShopHardware {
  shop: {
    shopCode: string;
    name: string;
    client: ClientRef;
  };
  hardware: HardwareItem[];
}

export interface ServiceRecordItem {
  srNo: string;
  sn: string;
  type: 'SR' | 'RM';
  repairedAt: string | null;
  jobId: string | null;
  jobNo: string | null;
  staffId: string | null;
  problem: string | null;
  problemSet: string | null;
  problemCause: string | null;
  solution: string | null;
  remark: string | null;
}

export interface HardwareDetail extends HardwareItem {
  shop: { shopCode: string; name: string };
  client: ClientRef;
  records: ServiceRecordItem[];
  /** includeParts=true 时返回该设备型号的合用零件 */
  parts?: PartSummary[];
}

export interface HardwareDetailOptions {
  /** undefined = 全部记录；默认 5 由 controller 传入 */
  limit?: number;
  includeParts?: boolean;
}

interface ShopListRow {
  code: string;
  office_code: string | null;
  name1: string | null;
  name2: string | null;
  address1: string | null;
  tel: string | null;
  region: string | null;
  country: string | null;
  stop_service: boolean | null;
  client_name: string | null;
}

interface ShopRow {
  code: string;
  office_code: string | null;
  name1: string | null;
  name2: string | null;
  address1: string | null;
  tel: string | null;
  region: string | null;
  country: string | null;
  stop_service: boolean | null;
  install_date: Date | null;
  contact_date: Date | null;
  broadband_name: string | null;
  broadband_expiry: Date | null;
  fix_ip: boolean | null;
  method1_name: string | null;
  port1: number | null;
  method2_name: string | null;
  port2: number | null;
  remote_contact: string | null;
  remote_remark: string | null;
  current_ip: string | null;
  remote_updated_at: Date | null;
  client_name1: string | null;
}

interface HardwareRow {
  client_code: string | null;
  item_key_code: string;
  delivery_date: Date | null;
  start_use_date: Date | null;
  location: string | null;
  location_additional: string | null;
  warranty_start: Date | null;
  warranty_end: Date | null;
  warranty_type: string | null;
  current_warranty_start: Date | null;
  current_warranty_end: Date | null;
  current_warranty_type: string | null;
  provided_by: string | null;
  remark: string | null;
  serial_num: string | null;
  model_code: string | null;
  item_status: string | null;
  model_desc1: string | null;
  model_desc2: string | null;
  brand_name: string | null;
  type_code: string | null;
  type_desc1: string | null;
  type_desc2: string | null;
  shop_name: string | null;
  office_code: string | null;
  client_name1: string | null;
}

interface RecordRow {
  sr_number: string;
  job_number: string | null;
  handle_staff: string | null;
  create_datetime: Date | null;
  serial_num: string | null;
  problem_item: string | null;
  problem_set: string | null;
  problem_cause: string | null;
  remark: string | null;
  problem_item_name: string | null;
  problem_set_name: string | null;
  problem_cause_name: string | null;
}

/** 旧库设备状态 → 前端枚举；未知值暂归 IDLE（待业务确认） */
const DEVICE_STATUS: Record<string, DeviceStatus> = {
  IU: 'IN_USE',
  WO: 'WRITTEN_OFF',
  OL: 'ON_LOAN',
  IH: 'UNDER_REPAIR',
};

/** LP = labour + parts，LO = labour only，NO = 无保养 */
const WARRANTY_SCOPE: Record<string, WarrantyScope> = {
  LP: 'PARTS_AND_LABOUR',
  LO: 'LABOUR_ONLY',
  NO: 'NONE',
};

/** SE = Seito 设备，CL = 客户设备 */
const EQUIPMENT_STATUS: Record<string, EquipmentStatus> = {
  SE: 'SEITO_EQUIPMENT',
  CL: 'CUSTOMER',
};

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.replace(/^\*+\s*/, '').trim();
  return trimmed || null;
}

function toWarrantyScope(value: string | null): WarrantyScope {
  return WARRANTY_SCOPE[value?.trim() ?? ''] ?? 'NONE';
}

function toHardwareItem(row: HardwareRow): HardwareItem {
  const modelCode = row.model_code?.trim() ?? '';
  const typeCode = row.type_code?.trim() ?? '';

  return {
    id: row.item_key_code.trim(),
    sn: row.serial_num?.trim() ?? '',
    model: {
      code: modelCode,
      nameZh: clean(row.model_desc2) ?? clean(row.model_desc1) ?? modelCode,
      nameEn: clean(row.model_desc1),
      brand: clean(row.brand_name),
    },
    equipmentType: typeCode
      ? {
          code: typeCode,
          nameZh: clean(row.type_desc2) ?? clean(row.type_desc1) ?? typeCode,
          nameEn: clean(row.type_desc1),
        }
      : null,
    equipmentStatus:
      EQUIPMENT_STATUS[row.provided_by?.trim() ?? ''] ?? 'CUSTOMER',
    status: DEVICE_STATUS[row.item_status?.trim() ?? ''] ?? 'IDLE',
    warrantyScope: toWarrantyScope(row.warranty_type),
    warrantyStart: legacyIso(row.warranty_start),
    warrantyEnd: legacyIso(row.warranty_end),
    currentWarrantyScope: row.current_warranty_type
      ? toWarrantyScope(row.current_warranty_type)
      : null,
    currentWarrantyStart: legacyIso(row.current_warranty_start),
    currentWarrantyEnd: legacyIso(row.current_warranty_end),
    deliveredAt: legacyIso(row.delivery_date),
    startUseDate: legacyIso(row.start_use_date),
    location: clean(row.location),
    locationAdditional: clean(row.location_additional),
    remark: clean(row.remark),
  };
}

const HARDWARE_SELECT = Prisma.sql`
  ch.client_code, ch.item_key_code, ch.delivery_date, ch.start_use_date,
  ch.location, ch.location_additional, ch.warranty_start, ch.warranty_end,
  ch.warranty_type, ch.current_warranty_start, ch.current_warranty_end,
  ch.current_warranty_type, ch.provided_by, ch.remark,
  i.serial_num, i.model_code, i.status AS item_status,
  m.desc1 AS model_desc1, m.desc2 AS model_desc2,
  b.desc1 AS brand_name,
  et.code AS type_code, et.desc1 AS type_desc1, et.desc2 AS type_desc2,
  c.name1 AS shop_name, c.office_code, oc.name1 AS client_name1
`;

const HARDWARE_JOINS = Prisma.sql`
  FROM li_client_hardware ch
  JOIN li_item i ON i.key_code = ch.item_key_code
  LEFT JOIN li_model m ON m.code = i.model_code
  LEFT JOIN li_brand b ON b.code = m.brand_code
  LEFT JOIN li_equipment_type et ON et.code = m.equipment_type_code
  LEFT JOIN li_client c ON c.code = ch.client_code
  LEFT JOIN li_client oc ON oc.code = c.office_code
`;

@Injectable()
export class HardwareService {
  constructor(private readonly prisma: PrismaService) {}

  async getShop(shopCode: string): Promise<ShopDetail> {
    const code = shopCode.trim();
    const rows = await this.prisma.$queryRaw<ShopRow[]>(Prisma.sql`
      SELECT c.code, c.office_code, c.name1, c.name2, c.address1, c.tel,
             c.region, c.country, c.stop_service, c.install_date, c.contact_date,
             bc.desc1 AS broadband_name, c.broadband_expiry, c.fix_ip,
             rm1.desc1 AS method1_name, c.remote_method1_port AS port1,
             rm2.desc1 AS method2_name, c.remote_method2_port AS port2,
             c.remote_contact, c.remote_remark,
             ri.ip AS current_ip, ri.update_datetime AS remote_updated_at,
             oc.name1 AS client_name1
      FROM li_client c
      LEFT JOIN li_broadband_company bc ON bc.code = c.broadband_company
      LEFT JOIN li_remote_method rm1 ON rm1.code = c.remote_method1
      LEFT JOIN li_remote_method rm2 ON rm2.code = c.remote_method2
      LEFT JOIN li_client oc ON oc.code = c.office_code
      LEFT JOIN LATERAL (
        SELECT ip, update_datetime FROM li_client_remote_ip
        WHERE client_code = c.code
        ORDER BY update_datetime DESC NULLS LAST
        LIMIT 1
      ) ri ON true
      WHERE btrim(c.code) = ${code} AND c.type = 'S'
      LIMIT 1
    `);

    const row = rows[0];

    if (!row) {
      throw new ShopNotFoundException(code);
    }

    const shopCodeValue = row.code.trim();
    const clientCode = row.office_code?.trim() ?? '';
    const clientName = clean(row.client_name1) ?? clientCode;

    return {
      shopCode: shopCodeValue,
      clientCode,
      clientName,
      name: clean(row.name1) ?? shopCodeValue,
      nameEn: clean(row.name2),
      address: clean(row.address1),
      contact: null,
      tel: clean(row.tel),
      region: mapRegion(row.country, row.region),
      maActive: row.stop_service !== true,
      client: { clientCode, name: clientName },
      lat: null,
      lng: null,
      broadbandCompany: clean(row.broadband_name),
      broadbandExpiry: legacyIso(row.broadband_expiry),
      fixedIp: row.fix_ip === true,
      currentIp: clean(row.current_ip),
      method1: clean(row.method1_name),
      port1: row.port1,
      method2: clean(row.method2_name),
      port2: row.port2,
      remoteContact: clean(row.remote_contact),
      remoteRemark: clean(row.remote_remark),
      remoteUpdatedAt: legacyIso(row.remote_updated_at),
      createdAt: legacyIso(row.install_date) ?? '',
      updatedAt: legacyIso(row.contact_date) ?? '',
    };
  }

  async listShops(kw?: string, limit = 200): Promise<{ shops: ShopSummary[] }> {
    const keyword = kw?.trim();
    const conditions: Prisma.Sql[] = [Prisma.sql`s.type = 'S'`];

    if (keyword) {
      const like = `%${keyword}%`;
      conditions.push(
        Prisma.sql`(s.code ILIKE ${like} OR s.name1 ILIKE ${like} OR s.name2 ILIKE ${like})`,
      );
    }

    const rows = await this.prisma.$queryRaw<ShopListRow[]>(Prisma.sql`
      SELECT s.code, s.office_code, s.name1, s.name2, s.address1, s.tel,
             s.region, s.country, s.stop_service, oc.name1 AS client_name
      FROM li_client s
      LEFT JOIN li_client oc ON oc.code = s.office_code
      WHERE ${Prisma.join(conditions, ' AND ')}
      ORDER BY s.code
      LIMIT ${Math.min(Math.max(limit, 1), 500)}
    `);

    return {
      shops: rows.map((row) => ({
        shopCode: row.code.trim(),
        clientCode: row.office_code?.trim() ?? '',
        clientName: clean(row.client_name) ?? row.office_code?.trim() ?? '',
        name: clean(row.name1) ?? row.code.trim(),
        nameEn: clean(row.name2),
        address: clean(row.address1),
        contact: null,
        tel: clean(row.tel),
        region: mapRegion(row.country, row.region),
        maActive: row.stop_service !== true,
      })),
    };
  }

  async listShopHardware(shopCode: string): Promise<ShopHardware> {
    const shop = await this.getShop(shopCode);

    const rows = await this.prisma.$queryRaw<HardwareRow[]>(Prisma.sql`
      SELECT ${HARDWARE_SELECT}
      ${HARDWARE_JOINS}
      WHERE btrim(ch.client_code) = ${shop.shopCode}
      ORDER BY i.serial_num
    `);

    return {
      shop: {
        shopCode: shop.shopCode,
        name: shop.name,
        client: shop.client,
      },
      hardware: rows.map(toHardwareItem),
    };
  }

  async getBySn(
    sn: string,
    options: HardwareDetailOptions = {},
  ): Promise<HardwareDetail> {
    const value = sn.trim();
    const rows = await this.prisma.$queryRaw<HardwareRow[]>(Prisma.sql`
      SELECT ${HARDWARE_SELECT}
      ${HARDWARE_JOINS}
      WHERE btrim(i.serial_num) = ${value}
      ORDER BY ch.client_code
      LIMIT 1
    `);

    const row = rows[0];

    if (!row) {
      throw new HardwareNotFoundException(value);
    }

    const item = toHardwareItem(row);
    const shopCode = row.client_code?.trim() ?? '';
    const clientCode = row.office_code?.trim() ?? '';

    const records = await this.prisma.$queryRaw<RecordRow[]>(Prisma.sql`
      SELECT sr.sr_number, sr.job_number, sr.handle_staff, sr.create_datetime,
             p.serial_num, p.problem_item, p.problem_set, p.problem_cause, p.remark,
             psi.desc1 AS problem_item_name,
             ps.desc1 AS problem_set_name,
             pc.desc1 AS problem_cause_name
      FROM li_service_record_problem p
      JOIN li_service_record sr ON sr.sr_number = p.sr_number
      LEFT JOIN li_problem_set ps ON ps.code = p.problem_set
      LEFT JOIN li_problem_cause pc ON pc.code = p.problem_cause
      LEFT JOIN li_problem_set_item psi
        ON psi.problem_set_code = p.problem_set AND psi.problem_code = p.problem_item
      WHERE btrim(p.serial_num) = ${value}
         OR btrim(p.item_key_code) = ${item.id}
      ORDER BY sr.create_datetime DESC NULLS LAST
      ${options.limit ? Prisma.sql`LIMIT ${options.limit}` : Prisma.sql``}
    `);

    const result: HardwareDetail = {
      ...item,
      shop: {
        shopCode,
        name: clean(row.shop_name) ?? shopCode,
      },
      client: {
        clientCode,
        name: clean(row.client_name1) ?? clientCode,
      },
      records: records.map((record) => this.toRecord(record, value)),
    };

    if (options.includeParts && item.model.code) {
      const parts = await this.prisma.$queryRaw<PartRow[]>(Prisma.sql`
        SELECT p.code, p.desc1, p.desc2, p.stock, p.min_stock, p.max_stock,
               p.standard_selling_price, p.cost, p.max_discount, p.discontinue_date
        FROM li_part p
        JOIN li_part_item pi ON pi.part_code = p.code
        WHERE pi.model_code = ${item.model.code}
        ORDER BY p.min_stock DESC, p.code
        LIMIT 500
      `);
      result.parts = parts.map((part) => toPartSummary(part));
    }

    return result;
  }

  private toRecord(row: RecordRow, fallbackSn: string): ServiceRecordItem {
    const srNo = row.sr_number.trim();

    return {
      srNo,
      sn: row.serial_num?.trim() || fallbackSn,
      type: srNo.startsWith('RM') ? 'RM' : 'SR',
      // 用户确认：维修记录时间取 create_datetime
      repairedAt: legacyIso(row.create_datetime),
      jobId: row.job_number?.trim() || null,
      jobNo: row.job_number?.trim() || null,
      staffId: row.handle_staff?.trim() || null,
      problem: clean(row.problem_item_name) ?? clean(row.problem_item),
      problemSet: clean(row.problem_set_name) ?? clean(row.problem_set),
      problemCause: clean(row.problem_cause_name) ?? clean(row.problem_cause),
      solution: null,
      remark: clean(row.remark),
    };
  }
}
