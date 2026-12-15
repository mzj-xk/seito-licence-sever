import { Injectable } from '@nestjs/common';
import { ClientNotFoundException } from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface ClientSummary {
  clientCode: string;
  name: string;
  address: string | null;
  contact: string | null;
  tel: string | null;
  region: string;
  lat: number | null;
  lng: number | null;
  maActive: boolean;
  /** 已登记设备数（PRD P07 入口列表用） */
  deviceCount: number;
}

/** 遠程支援資料（旧版 li_client 的 remote_* 字段） */
export interface ClientRemoteInfo {
  broadbandCompany: string | null;
  broadbandExpiry: string | null;
  fixedIp: boolean;
  currentIp: string | null;
  method1: string | null;
  port1: number | null;
  method2: string | null;
  port2: number | null;
  contact: string | null;
  remark: string | null;
  updatedAt: string | null;
}

/** 客户资料页（基本資料 / 保養 / 遠程資料） */
export interface ClientDetail extends ClientSummary {
  nameEn: string | null;
  company: string | null;
  chainCode: string | null;
  fax: string | null;
  email: string | null;
  warrantyStart: string | null;
  warrantyEnd: string | null;
  remote: ClientRemoteInfo;
  createdAt: string;
  updatedAt: string;
}

function iso(value: Date | null): string | null {
  return value?.toISOString() ?? null;
}

@Injectable()
export class ClientsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(keyword?: string): Promise<{ clients: ClientSummary[] }> {
    const clients = await this.prisma.shop.findMany({
      where: keyword
        ? {
            OR: [
              { name: { contains: keyword, mode: 'insensitive' } },
              { clientCode: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { clientCode: 'asc' },
      take: 200,
      include: { _count: { select: { devices: true } } },
    });

    return {
      clients: clients.map((client) => ({
        clientCode: client.clientCode,
        name: client.name,
        address: client.address,
        contact: client.contact,
        tel: client.tel,
        region: client.region,
        lat: client.lat,
        lng: client.lng,
        maActive: client.maActive,
        deviceCount: client._count.devices,
      })),
    };
  }

  /** 客户资料页：基本資料 + 保養 + 遠程支援 */
  async get(clientCode: string): Promise<ClientDetail> {
    const client = await this.prisma.shop.findUnique({
      where: { clientCode },
      include: { _count: { select: { devices: true } } },
    });

    if (!client) {
      throw new ClientNotFoundException(clientCode);
    }

    return {
      clientCode: client.clientCode,
      name: client.name,
      nameEn: client.nameEn,
      company: client.company,
      chainCode: client.chainCode,
      address: client.address,
      contact: client.contact,
      tel: client.tel,
      fax: client.fax,
      email: client.email,
      region: client.region,
      lat: client.lat,
      lng: client.lng,
      maActive: client.maActive,
      deviceCount: client._count.devices,
      warrantyStart: iso(client.warrantyStart),
      warrantyEnd: iso(client.warrantyEnd),
      remote: {
        broadbandCompany: client.broadbandCompany,
        broadbandExpiry: iso(client.broadbandExpiry),
        fixedIp: client.fixedIp,
        currentIp: client.currentIp,
        method1: client.remoteMethod1,
        port1: client.remotePort1,
        method2: client.remoteMethod2,
        port2: client.remotePort2,
        contact: client.remoteContact,
        remark: client.remoteRemark,
        updatedAt: iso(client.remoteUpdatedAt),
      },
      createdAt: client.createdAt.toISOString(),
      updatedAt: client.updatedAt.toISOString(),
    };
  }
}
