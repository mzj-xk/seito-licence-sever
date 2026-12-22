import { Body, Controller, Post, Req } from '@nestjs/common';
import { assertWebOnly } from '../../common/http/web-only.js';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { GeocodeAddressDto } from './dto/geocode-address.dto.js';
import { GeofenceService } from './geofence.service.js';

/**
 * ⚠️ 仅供 Web 调试端使用：把三行地址转成高德 GCJ-02 坐标。
 * App 不得调用（无 `Origin` 的请求会返回 403 + 403100）。
 */
@Controller('debug/geocode')
export class GeofenceDebugController {
  constructor(private readonly geofence: GeofenceService) {}

  /** 地址 → 坐标（仅供 Web 调试，不写缓存、不参与围栏校验） */
  @Post()
  geocode(
    @Body() dto: GeocodeAddressDto,
    @Req() req: RequestWithTrace,
  ): Promise<{
    address: string;
    lat: number;
    lng: number;
    level: string | null;
    coordSystem: 'GCJ02';
  }> {
    assertWebOnly(req);
    return this.geofence.geocodeAddress(
      dto.address1,
      dto.address2,
      dto.address3,
    );
  }
}
