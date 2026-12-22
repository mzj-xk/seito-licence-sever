import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { LatLng } from './geo.js';

const AMAP_GEOCODE_URL = 'https://restapi.amap.com/v3/geocode/geo';
const AMAP_TIMEOUT_MS = 5_000;

interface AmapGeocodeResponse {
  status?: string;
  info?: string;
  infocode?: string;
  geocodes?: { location?: string; level?: string }[];
}

export interface AmapGeocodeResult extends LatLng {
  /** 高德定位精度：门牌号 / 道路 / 城市 …，缺失时为 null */
  level: string | null;
}

/**
 * 高德返回的 `location` 是 `lng,lat`（经度在前），与我们的 `{ lat, lng }` 相反。
 * 解析失败返回 null，由调用方决定 fail-open / fail-closed。
 */
export function parseAmapLocation(location: string): LatLng | null {
  const [lngText, latText] = location.split(',');
  const lng = Number(lngText);
  const lat = Number(latText);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return null;
  }

  return { lat, lng };
}

/**
 * 高德 Web 服务 Geocoding（返回 GCJ-02）。
 * 任何失败（未配 Key / 网络 / 高德报错 / 无结果）都返回 null，不抛异常。
 */
@Injectable()
export class AmapGeocodingClient {
  private readonly logger = new Logger(AmapGeocodingClient.name);

  constructor(private readonly config: ConfigService) {}

  get configured(): boolean {
    return Boolean(this.config.get<string>('AMAP_WEB_KEY')?.trim());
  }

  async geocode(address: string): Promise<AmapGeocodeResult | null> {
    const key = this.config.get<string>('AMAP_WEB_KEY')?.trim();

    if (!key) {
      this.logger.warn('AMAP_WEB_KEY is not configured; geocoding skipped');
      return null;
    }

    const url = new URL(AMAP_GEOCODE_URL);
    url.searchParams.set('key', key);
    url.searchParams.set('address', address);

    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(AMAP_TIMEOUT_MS),
      });

      if (!response.ok) {
        this.logger.warn(`Amap geocoding HTTP ${response.status}`);
        return null;
      }

      const body = (await response.json()) as AmapGeocodeResponse;

      if (body.status !== '1') {
        this.logger.warn(
          `Amap geocoding failed: ${body.info ?? 'unknown'} (${body.infocode ?? '-'})`,
        );
        return null;
      }

      const geocode = body.geocodes?.[0];
      const point = geocode?.location
        ? parseAmapLocation(geocode.location)
        : null;

      if (!point) {
        this.logger.warn('Amap geocoding returned no usable location');
        return null;
      }

      return {
        ...point,
        level: geocode?.level?.trim() || null,
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Amap geocoding request failed: ${reason}`);
      return null;
    }
  }
}
