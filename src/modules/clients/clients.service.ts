import { Injectable } from '@nestjs/common';
import { ClientNotFoundException } from '../../common/http/business.exception.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ShopSummary } from '../hardware/hardware.service.js';
import { mapRegion } from '../../common/region.js';
import { legacyIso } from '../../common/legacy-time.js';

export interface ClientSummary {
  clientCode: string;
  name: string;
  nameEn: string | null;
  chainCode: string | null;
  chainName: string | null;
  tel: string | null;
  email: string | null;
  region: string;
  maActive: boolean;
  shopCount: number;
}

export interface ClientDetail extends ClientSummary {
  billName: string | null;
  maName: string | null;
  fax: string | null;
  address1: string | null;
  address2: string | null;
  address3: string | null;
  warrantyStart: string | null;
  warrantyEnd: string | null;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ClientRow {
  code: string;
  name1: string | null;
  name2: string | null;
  chain_code: string | null;
  chain_name: string | null;
  tel: string | null;
  email: string | null;
  region: string | null;
  country: string | null;
  stop_service: boolean | null;
  shop_count: number;
  bill_name: string | null;
  ma_name: string | null;
  fax: string | null;
  address1: string | null;
  address2: string | null;
  address3: string | null;
  warranty_start_date: Date | null;
  warranty_end_date: Date | null;
  remark: string | null;
  install_date: Date | null;
  contact_date: Date | null;
}

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed || null;
}

function toSummary(row: ClientRow): ClientSummary {
  const clientCode = row.code.trim();

  return {
    clientCode,
    name: clean(row.name1) ?? clientCode,
    nameEn: clean(row.name2),
    chainCode: clean(row.chain_code),
    chainName: clean(row.chain_name),
    tel: clean(row.tel),
    email: clean(row.email),
    region: mapRegion(row.country, row.region),
    maActive: row.stop_service !== true,
    shopCount: row.shop_count ?? 0,
  };
}

@Injectable()
export class ClientsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(kw?: string, limit = 200): Promise<{ clients: ClientSummary[] }> {
    const keyword = kw?.trim();
    const conditions: Prisma.Sql[] = [Prisma.sql`c.type = 'C'`];

    if (keyword) {
      const like = `%${keyword}%`;
      conditions.push(
        Prisma.sql`(c.code ILIKE ${like} OR c.name1 ILIKE ${like} OR c.name2 ILIKE ${like})`,
      );
    }

    const rows = await this.prisma.$queryRaw<ClientRow[]>(Prisma.sql`
      SELECT c.code, c.name1, c.name2, c.chain_code,
             ch.desc1 AS chain_name, c.tel, c.email, c.region, c.country,
             c.stop_service, c.bill_name, c.ma_name, c.fax,
             c.address1, c.address2, c.address3,
             c.warranty_start_date, c.warranty_end_date, c.remarks AS remark,
             c.install_date, c.contact_date,
             (
               SELECT count(*)::int FROM li_client s
               WHERE s.office_code = c.code AND s.type = 'S'
             ) AS shop_count
      FROM li_client c
      LEFT JOIN chain ch ON ch.code = c.chain_code
      WHERE ${Prisma.join(conditions, ' AND ')}
      ORDER BY c.code
      LIMIT ${Math.min(Math.max(limit, 1), 500)}
    `);

    return { clients: rows.map(toSummary) };
  }

  async detail(clientCode: string): Promise<ClientDetail> {
    const code = clientCode.trim();
    const rows = await this.prisma.$queryRaw<ClientRow[]>(Prisma.sql`
      SELECT c.code, c.name1, c.name2, c.chain_code,
             ch.desc1 AS chain_name, c.tel, c.email, c.region, c.country,
             c.stop_service, c.bill_name, c.ma_name, c.fax,
             c.address1, c.address2, c.address3,
             c.warranty_start_date, c.warranty_end_date, c.remarks AS remark,
             c.install_date, c.contact_date,
             (
               SELECT count(*)::int FROM li_client s
               WHERE s.office_code = c.code AND s.type = 'S'
             ) AS shop_count
      FROM li_client c
      LEFT JOIN chain ch ON ch.code = c.chain_code
      WHERE btrim(c.code) = ${code} AND c.type = 'C'
      LIMIT 1
    `);

    const row = rows[0];

    if (!row) {
      throw new ClientNotFoundException(code);
    }

    return {
      ...toSummary(row),
      billName: clean(row.bill_name),
      maName: clean(row.ma_name),
      fax: clean(row.fax),
      address1: clean(row.address1),
      address2: clean(row.address2),
      address3: clean(row.address3),
      warrantyStart: legacyIso(row.warranty_start_date),
      warrantyEnd: legacyIso(row.warranty_end_date),
      remark: clean(row.remark),
      createdAt: legacyIso(row.install_date) ?? '',
      updatedAt: legacyIso(row.contact_date) ?? '',
    };
  }

  async shops(clientCode: string): Promise<{ shops: ShopSummary[] }> {
    const code = clientCode.trim();
    const rows = await this.prisma.$queryRaw<ClientShopRow[]>(Prisma.sql`
      SELECT s.code, s.office_code, s.name1, s.name2,
             s.address1, s.address2, s.address3, s.tel,
             s.region, s.country, s.stop_service, oc.name1 AS client_name
      FROM li_client s
      LEFT JOIN li_client oc ON oc.code = s.office_code
      WHERE s.type = 'S' AND btrim(s.office_code) = ${code}
      ORDER BY s.code
    `);

    return {
      shops: rows.map((row) => ({
        shopCode: row.code.trim(),
        clientCode: row.office_code?.trim() ?? code,
        clientName: clean(row.client_name) ?? row.office_code?.trim() ?? code,
        name: clean(row.name1) ?? row.code.trim(),
        nameEn: clean(row.name2),
        address1: clean(row.address1),
        address2: clean(row.address2),
        address3: clean(row.address3),
        contact: null,
        tel: clean(row.tel),
        region: mapRegion(row.country, row.region),
        maActive: row.stop_service !== true,
      })),
    };
  }
}

interface ClientShopRow {
  code: string;
  office_code: string | null;
  name1: string | null;
  name2: string | null;
  address1: string | null;
  address2: string | null;
  address3: string | null;
  tel: string | null;
  region: string | null;
  country: string | null;
  stop_service: boolean | null;
  client_name: string | null;
}
