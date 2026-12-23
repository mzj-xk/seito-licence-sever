import { Controller, Get } from '@nestjs/common';
import { GeofenceService, type ShopLocationRow } from './geofence.service.js';

/**
 * 门店坐标缓存全表（`li_app_shop_location`），Web 调试页用。
 * 只读、不触发 geocode；单店坐标走 `GET /shops/{shopCode}/location`。
 */
@Controller('shop-locations')
export class ShopLocationsController {
  constructor(private readonly geofence: GeofenceService) {}

  @Get()
  async list(): Promise<{ locations: ShopLocationRow[] }> {
    return { locations: await this.geofence.listShopLocations() };
  }
}
