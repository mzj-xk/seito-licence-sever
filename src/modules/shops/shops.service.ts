import { Injectable } from '@nestjs/common';
import {
  ClientNotFoundException,
  ShopNotFoundException,
} from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';

/** 门店（旧版 li_client.type = Shop） */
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

export interface ShopDetail extends ShopSummary {
  client: { clientCode: string; name: string };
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

function iso(value: Date | null): string | null {
  return value?.toISOString() ?? null;
}

@Injectable()
export class ShopsService {
  constructor(private readonly prisma: PrismaService) {}

  /** 全部门店（新建工单下拉用） */
  async list(keyword?: string): Promise<{ shops: ShopSummary[] }> {
    const shops = await this.prisma.shop.findMany({
      where: keyword
        ? {
            OR: [
              { name: { contains: keyword, mode: 'insensitive' } },
              { shopCode: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { shopCode: 'asc' },
      take: 200,
      include: { client: { select: { nameZh: true } } },
    });

    return { shops: shops.map(toShopSummary) };
  }

  /** 某个客户名下的门店 */
  async listByClient(clientCode: string): Promise<{ shops: ShopSummary[] }> {
    const client = await this.prisma.client.findUnique({
      where: { clientCode },
      select: { clientCode: true },
    });

    if (!client) {
      throw new ClientNotFoundException(clientCode);
    }

    const shops = await this.prisma.shop.findMany({
      where: { clientCode },
      orderBy: { shopCode: 'asc' },
      take: 200,
      include: { client: { select: { nameZh: true } } },
    });

    return { shops: shops.map(toShopSummary) };
  }

  /** 门店资料：地址、联系人、远程支援 */
  async get(shopCode: string): Promise<ShopDetail> {
    const shop = await this.prisma.shop.findUnique({
      where: { shopCode },
      include: { client: { select: { clientCode: true, nameZh: true } } },
    });

    if (!shop) {
      throw new ShopNotFoundException(shopCode);
    }

    return {
      ...toShopSummary(shop),
      client: { clientCode: shop.client.clientCode, name: shop.client.nameZh },
      lat: shop.lat,
      lng: shop.lng,
      broadbandCompany: shop.broadbandCompany,
      broadbandExpiry: iso(shop.broadbandExpiry),
      fixedIp: shop.fixedIp,
      currentIp: shop.currentIp,
      method1: shop.remoteMethod1,
      port1: shop.remotePort1,
      method2: shop.remoteMethod2,
      port2: shop.remotePort2,
      remoteContact: shop.remoteContact,
      remoteRemark: shop.remoteRemark,
      remoteUpdatedAt: iso(shop.remoteUpdatedAt),
      createdAt: shop.createdAt.toISOString(),
      updatedAt: shop.updatedAt.toISOString(),
    };
  }
}

function toShopSummary(
  shop: Omit<ShopSummary, 'clientName'> & { client: { nameZh: string } },
): ShopSummary {
  return {
    shopCode: shop.shopCode,
    clientCode: shop.clientCode,
    clientName: shop.client.nameZh,
    name: shop.name,
    nameEn: shop.nameEn,
    address: shop.address,
    contact: shop.contact,
    tel: shop.tel,
    region: shop.region,
    maActive: shop.maActive,
  };
}
