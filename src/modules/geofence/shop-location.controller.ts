import { Controller, Get, Param } from '@nestjs/common';
import { GeofenceService } from './geofence.service.js';

/**
 * 门店坐标：App / Web 均可调用。
 * 缓存优先；首次调用会 geocode 并写入 `li_app_shop_location`。
 */
@Controller('shops')
export class ShopLocationController {
  constructor(private readonly geofence: GeofenceService) {}

  @Get(':shopCode/location')
  async location(@Param('shopCode') shopCode: string): Promise<{
    shopCode: string;
    lat: number | null;
    lng: number | null;
    coordSystem: 'GCJ02' | 'WGS84' | null;
    accuracy: string | null;
  }> {
    const location = await this.geofence.getShopLocation(shopCode);

    return {
      shopCode: shopCode.trim(),
      lat: location?.lat ?? null,
      lng: location?.lng ?? null,
      coordSystem: location?.coordSystem ?? null,
      accuracy: location?.accuracy ?? null,
    };
  }
}
