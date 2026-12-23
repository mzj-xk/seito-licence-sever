import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BusinessException,
  GeofenceLocationRequiredException,
  GeofenceRejectedException,
  ShopNotFoundException,
} from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AmapGeocodingClient } from './amap-geocoding.client.js';
import { haversineMeters, type LatLng } from './geo.js';

export type CoordSystem = 'GCJ02' | 'WGS84';

export interface ShopLocation extends LatLng {
  shopCode: string;
  coordSystem: CoordSystem;
  /** 高德定位精度（门牌号 / 道路 / 城市 …）；null 表示未知 */
  accuracy: string | null;
}

/** 精度不足以支持 100m 判断的高德 level，命中时 fail-open */
const COARSE_LEVELS = new Set([
  '国家',
  '省',
  '市',
  '区县',
  '开发区',
  '乡镇',
  '村庄',
  '热点商圈',
  '道路',
  '道路交叉路口',
]);

interface ShopAddressRow {
  address1: string | null;
  address2: string | null;
  address3: string | null;
}

/** 门店坐标缓存行（Web 调试页用，附带门店名与地址便于核对 geocode 结果） */
export interface ShopLocationRow {
  shopCode: string;
  shopName: string | null;
  address: string | null;
  lat: number;
  lng: number;
  coordSystem: string;
  accuracy: string | null;
  addressHash: string;
  updatedAt: Date;
}

function hashAddress(address: string): string {
  return createHash('sha256').update(address, 'utf8').digest('hex');
}

/**
 * 到場地理围栏（PRD 3.4，首发大陆，统一 GCJ-02）。
 *
 * 门店坐标存在 `li_app_shop_location`：地址哈希未变时直接读表，
 * 变了才调高德 geocode（惰性写入）。门店无法定位时 **fail-open**：
 * 打 warn、跳过距离校验，坐标仍由调用方落库。
 */
@Injectable()
export class GeofenceService {
  private readonly logger = new Logger(GeofenceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly amap: AmapGeocodingClient,
  ) {}

  get enabled(): boolean {
    return this.config.get<boolean>('GEOFENCE_ENABLED') === true;
  }

  get radiusM(): number {
    return this.config.get<number>('GEOFENCE_RADIUS_M') ?? 100;
  }

  /**
   * 到場校验：坐标必填；门店可定位时算距离，超过半径抛 403 + 403101。
   * 门店无法定位（非门店 / 地址为空 / 未配 Key / geocode 失败）→ fail-open。
   */
  async assertArrival(
    jobNumber: string,
    shopCode: string,
    point: {
      lat?: number;
      lng?: number;
      coordSystem?: CoordSystem;
    },
  ): Promise<void> {
    if (point.lat === undefined || point.lng === undefined) {
      throw new GeofenceLocationRequiredException(jobNumber);
    }

    const shop = await this.resolveShopLocation(shopCode);

    if (!shop) {
      this.logger.warn(
        `Geofence skipped for job ${jobNumber}: shop ${shopCode || '(none)'} has no coordinates`,
      );
      return;
    }

    const requestSystem = point.coordSystem ?? 'GCJ02';

    if (requestSystem !== shop.coordSystem) {
      // TODO(geofence): 加 WGS84 ↔ GCJ02 转换后按统一坐标系计算
      this.logger.warn(
        `Geofence skipped for job ${jobNumber}: request ${requestSystem} vs shop ${shop.coordSystem}`,
      );
      return;
    }

    if (shop.accuracy && COARSE_LEVELS.has(shop.accuracy)) {
      this.logger.warn(
        `Geofence skipped for job ${jobNumber}: shop ${shopCode} geocoded to "${shop.accuracy}" (too coarse)`,
      );
      return;
    }

    const distanceM = haversineMeters({ lat: point.lat, lng: point.lng }, shop);

    if (distanceM > this.radiusM) {
      this.logger.warn(
        `Geofence rejected job ${jobNumber}: ${Math.round(distanceM)}m > ${this.radiusM}m`,
      );
      throw new GeofenceRejectedException(distanceM, this.radiusM, shop);
    }
  }

  /**
   * 门店坐标（App / Web 可用）：缓存优先，缺失时 geocode 并写缓存。
   * 门店不存在抛 404 + 404107；门店无地址或 geocode 失败返回 null。
   */
  async getShopLocation(shopCode: string): Promise<ShopLocation | null> {
    const code = shopCode.trim();

    const shops = await this.prisma.$queryRaw<{ code: string }[]>(Prisma.sql`
      SELECT btrim(code) AS code
      FROM li_client
      WHERE btrim(code) = ${code} AND type = 'S'
      LIMIT 1
    `);

    if (!shops[0]) {
      throw new ShopNotFoundException(code);
    }

    return this.resolveShopLocation(code);
  }

  /**
   * ⚠️ 仅供 Web 调试端：三行地址 → 高德 GCJ-02 坐标。
   * 不写缓存、不参与围栏校验；地址为空或 geocode 失败抛 400 + 400100。
   */
  async geocodeAddress(
    address1: string,
    address2?: string,
    address3?: string,
  ): Promise<{
    address: string;
    lat: number;
    lng: number;
    level: string | null;
    coordSystem: 'GCJ02';
  }> {
    const address = [address1, address2, address3]
      .map((part) => part?.trim())
      .filter((part): part is string => Boolean(part))
      .join(' ');

    if (!address) {
      throw new BusinessException(
        400,
        ErrorCode.VALIDATION_FAILED,
        'At least one address line is required',
      );
    }

    const geocoded = await this.amap.geocode(address);

    if (!geocoded) {
      throw new BusinessException(
        400,
        ErrorCode.VALIDATION_FAILED,
        'Address could not be geocoded',
      );
    }

    return {
      address,
      lat: geocoded.lat,
      lng: geocoded.lng,
      level: geocoded.level,
      coordSystem: 'GCJ02',
    };
  }

  /**
   * 门店坐标：先查表，地址哈希一致直接用；否则 geocode 并写回。
   * 返回 null 表示无法定位（调用方 fail-open）。
   */
  async resolveShopLocation(shopCode: string): Promise<ShopLocation | null> {
    const code = shopCode.trim();

    if (!code) {
      return null;
    }

    const address = await this.shopAddress(code);

    if (!address) {
      return null;
    }

    // TODO(geofence): hash 里加入 provider / coordSystem，切换 geocoder 时让缓存失效
    const addressHash = hashAddress(address);
    const cached = await this.prisma.appShopLocation.findUnique({
      where: { shopCode: code },
    });

    if (cached && cached.addressHash === addressHash) {
      return {
        shopCode: code,
        lat: cached.lat,
        lng: cached.lng,
        coordSystem: cached.coordSystem === 'WGS84' ? 'WGS84' : 'GCJ02',
        accuracy: cached.accuracy ?? null,
      };
    }

    // TODO(geofence): 港澳改用 Google（WGS84），并按地区选择 provider
    const geocoded = await this.amap.geocode(address);

    if (!geocoded) {
      return null;
    }

    const location: ShopLocation = {
      shopCode: code,
      lat: geocoded.lat,
      lng: geocoded.lng,
      // TODO(geofence): 由 provider 决定坐标系，不要硬编码 GCJ02
      coordSystem: 'GCJ02',
      accuracy: geocoded.level,
    };

    await this.prisma.appShopLocation.upsert({
      where: { shopCode: code },
      create: {
        shopCode: code,
        lat: location.lat,
        lng: location.lng,
        coordSystem: location.coordSystem,
        accuracy: location.accuracy,
        addressHash,
      },
      update: {
        lat: location.lat,
        lng: location.lng,
        coordSystem: location.coordSystem,
        accuracy: location.accuracy,
        addressHash,
      },
    });

    return location;
  }

  /**
   * 门店坐标缓存全表（`li_app_shop_location`），左联 `li_client` 带出门店名与地址。
   * 只读；不触发 geocode。
   */
  async listShopLocations(): Promise<ShopLocationRow[]> {
    return this.prisma.$queryRaw<ShopLocationRow[]>(Prisma.sql`
      SELECT
        l."shopCode",
        btrim(c.name1) AS "shopName",
        nullif(btrim(concat_ws(' ', c.address1, c.address2, c.address3)), '') AS address,
        l.lat,
        l.lng,
        l."coordSystem",
        l.accuracy,
        l."addressHash",
        l."updatedAt"
      FROM "li_app_shop_location" l
      LEFT JOIN "li_client" c ON btrim(c.code) = l."shopCode"
      ORDER BY l."updatedAt" DESC, l."shopCode"
    `);
  }

  /** 门店地址（仅 `type='S'`）：geocode 时由后端拼接，API 响应仍分三行 */
  private async shopAddress(shopCode: string): Promise<string | null> {
    const rows = await this.prisma.$queryRaw<ShopAddressRow[]>(Prisma.sql`
      SELECT address1, address2, address3
      FROM li_client
      WHERE btrim(code) = ${shopCode} AND type = 'S'
      LIMIT 1
    `);

    const row = rows[0];

    if (!row) {
      return null;
    }

    const address = [row.address1, row.address2, row.address3]
      .map((part) => part?.trim())
      .filter((part): part is string => Boolean(part))
      .join(' ');

    return address || null;
  }
}
