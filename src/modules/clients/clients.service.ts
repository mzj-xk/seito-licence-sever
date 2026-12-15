import { Injectable } from '@nestjs/common';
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
}
