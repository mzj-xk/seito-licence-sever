import { Injectable } from '@nestjs/common';
import { ClientNotFoundException } from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';

/** 客户 / 服务主体（旧版 li_client.type = Office） */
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
  /** 名下门店数 */
  shopCount: number;
}

export interface ClientDetail extends ClientSummary {
  billName: string | null;
  maName: string | null;
  fax: string | null;
  address: string | null;
  warrantyStart: string | null;
  warrantyEnd: string | null;
  remark: string | null;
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
    const clients = await this.prisma.client.findMany({
      where: keyword
        ? {
            OR: [
              { nameZh: { contains: keyword, mode: 'insensitive' } },
              { clientCode: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { clientCode: 'asc' },
      take: 200,
      include: {
        chain: { select: { nameZh: true } },
        _count: { select: { shops: true } },
      },
    });

    return {
      clients: clients.map((client) => ({
        clientCode: client.clientCode,
        name: client.nameZh,
        nameEn: client.nameEn,
        chainCode: client.chainCode,
        chainName: client.chain?.nameZh ?? null,
        tel: client.tel,
        email: client.email,
        region: client.region,
        maActive: client.maActive,
        shopCount: client._count.shops,
      })),
    };
  }

  /** 客户资料：合约、账单名、连锁 */
  async get(clientCode: string): Promise<ClientDetail> {
    const client = await this.prisma.client.findUnique({
      where: { clientCode },
      include: {
        chain: { select: { nameZh: true } },
        _count: { select: { shops: true } },
      },
    });

    if (!client) {
      throw new ClientNotFoundException(clientCode);
    }

    return {
      clientCode: client.clientCode,
      name: client.nameZh,
      nameEn: client.nameEn,
      chainCode: client.chainCode,
      chainName: client.chain?.nameZh ?? null,
      tel: client.tel,
      email: client.email,
      region: client.region,
      maActive: client.maActive,
      shopCount: client._count.shops,
      billName: client.billName,
      maName: client.maName,
      fax: client.fax,
      address: client.address,
      warrantyStart: iso(client.warrantyStart),
      warrantyEnd: iso(client.warrantyEnd),
      remark: client.remark,
      createdAt: client.createdAt.toISOString(),
      updatedAt: client.updatedAt.toISOString(),
    };
  }
}
