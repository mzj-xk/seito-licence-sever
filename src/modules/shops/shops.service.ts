import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface ShopSummary {
  clientCode: string;
  name: string;
  address: string | null;
  contact: string | null;
  tel: string | null;
  region: string;
  lat: number | null;
  lng: number | null;
  maActive: boolean;
}

@Injectable()
export class ShopsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(keyword?: string): Promise<{ shops: ShopSummary[] }> {
    const shops = await this.prisma.shop.findMany({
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
    });

    return {
      shops: shops.map((shop) => ({
        clientCode: shop.clientCode,
        name: shop.name,
        address: shop.address,
        contact: shop.contact,
        tel: shop.tel,
        region: shop.region,
        lat: shop.lat,
        lng: shop.lng,
        maActive: shop.maActive,
      })),
    };
  }
}
