import { createHash } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import {
  GeofenceLocationRequiredException,
  GeofenceRejectedException,
} from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AmapGeocodingClient } from './amap-geocoding.client.js';
import { GeofenceService } from './geofence.service.js';

const SHOP_CODE = 'S00982';
const SHOP_POINT = { lat: 22.3, lng: 114.1 };
interface AddressRow {
  address1: string | null;
  address2: string | null;
  address3: string | null;
}
const ADDRESS: AddressRow = {
  address1: '尖沙咀彌敦道63號',
  address2: '香港',
  address3: null,
};
const JOINED_ADDRESS = '尖沙咀彌敦道63號 香港';
/** 纬度 1° ≈ 111194.93m */
const METERS_PER_DEGREE_LAT = (Math.PI / 180) * 6_371_000;

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function createService(
  options: {
    address?: AddressRow | null;
    cached?: {
      lat: number;
      lng: number;
      coordSystem: string;
      accuracy?: string | null;
      addressHash: string;
    } | null;
    geocoded?: { lat: number; lng: number; level?: string | null } | null;
    enabled?: boolean;
    radiusM?: number;
  } = {},
) {
  const address = options.address === undefined ? ADDRESS : options.address;
  const prisma = {
    $queryRaw: vi.fn().mockResolvedValue(address ? [address] : []),
    appShopLocation: {
      findUnique: vi.fn().mockResolvedValue(options.cached ?? null),
      upsert: vi.fn().mockResolvedValue({}),
    },
  };
  const config = {
    get: vi.fn((name: string) => {
      if (name === 'GEOFENCE_ENABLED') return options.enabled ?? true;
      if (name === 'GEOFENCE_RADIUS_M') return options.radiusM ?? 100;
      return undefined;
    }),
  };
  const amap = {
    geocode: vi.fn().mockResolvedValue(options.geocoded ?? null),
  };

  return {
    service: new GeofenceService(
      prisma as unknown as PrismaService,
      config as unknown as ConfigService,
      amap as unknown as AmapGeocodingClient,
    ),
    prisma,
    amap,
  };
}

describe('GeofenceService', () => {
  it('地址哈希未变时直接读表，不再 geocode', async () => {
    const { service, amap } = createService({
      cached: {
        lat: SHOP_POINT.lat,
        lng: SHOP_POINT.lng,
        coordSystem: 'GCJ02',
        accuracy: null,
        addressHash: sha256(JOINED_ADDRESS),
      },
    });

    const location = await service.resolveShopLocation(SHOP_CODE);

    expect(location).toEqual({
      shopCode: SHOP_CODE,
      lat: SHOP_POINT.lat,
      lng: SHOP_POINT.lng,
      coordSystem: 'GCJ02',
      accuracy: null,
    });
    expect(amap.geocode).not.toHaveBeenCalled();
  });

  it('地址变化时重新 geocode 并写回新哈希', async () => {
    const { service, prisma, amap } = createService({
      cached: {
        lat: 1,
        lng: 2,
        coordSystem: 'GCJ02',
        accuracy: null,
        addressHash: sha256('舊地址'),
      },
      geocoded: SHOP_POINT,
    });

    const location = await service.resolveShopLocation(SHOP_CODE);

    expect(amap.geocode).toHaveBeenCalledWith(JOINED_ADDRESS);
    expect(location).toMatchObject(SHOP_POINT);
    const args = prisma.appShopLocation.upsert.mock.calls[0]?.[0] as {
      create: { addressHash: string; coordSystem: string };
    };
    expect(args.create.addressHash).toBe(sha256(JOINED_ADDRESS));
    expect(args.create.coordSystem).toBe('GCJ02');
  });

  it('geocode 失败返回 null（fail-open），不写表', async () => {
    const { service, prisma } = createService({ geocoded: null });

    expect(await service.resolveShopLocation(SHOP_CODE)).toBeNull();
    expect(prisma.appShopLocation.upsert).not.toHaveBeenCalled();
  });

  it('非门店 / 查不到地址返回 null，不 geocode', async () => {
    const { service, amap } = createService({ address: null });

    expect(await service.resolveShopLocation('C001')).toBeNull();
    expect(amap.geocode).not.toHaveBeenCalled();
  });

  it('地址三行都为空返回 null', async () => {
    const { service, amap } = createService({
      address: { address1: '  ', address2: null, address3: null },
    });

    expect(await service.resolveShopLocation(SHOP_CODE)).toBeNull();
    expect(amap.geocode).not.toHaveBeenCalled();
  });

  it('getShopLocation 门店不存在抛 404107', async () => {
    const { service, prisma } = createService();
    prisma.$queryRaw.mockResolvedValueOnce([]);

    await expect(service.getShopLocation('S00000')).rejects.toMatchObject({
      code: 404107,
    });
  });

  it('getShopLocation 门店存在时返回缓存坐标', async () => {
    const { service, prisma } = createService({
      cached: {
        lat: SHOP_POINT.lat,
        lng: SHOP_POINT.lng,
        coordSystem: 'GCJ02',
        accuracy: '门址',
        addressHash: sha256(JOINED_ADDRESS),
      },
    });
    prisma.$queryRaw.mockResolvedValueOnce([{ code: SHOP_CODE }]);

    const location = await service.getShopLocation(SHOP_CODE);

    expect(location).toEqual({
      shopCode: SHOP_CODE,
      lat: SHOP_POINT.lat,
      lng: SHOP_POINT.lng,
      coordSystem: 'GCJ02',
      accuracy: '门址',
    });
  });

  it('geocodeAddress 拼接三行地址并返回坐标', async () => {
    const { service, amap } = createService({
      geocoded: { ...SHOP_POINT, level: '门址' },
    });

    const result = await service.geocodeAddress(
      '北京市朝阳区阜通东大街6号',
      '  ',
      '望京',
    );

    expect(amap.geocode).toHaveBeenCalledWith(
      '北京市朝阳区阜通东大街6号 望京',
    );
    expect(result).toEqual({
      address: '北京市朝阳区阜通东大街6号 望京',
      lat: SHOP_POINT.lat,
      lng: SHOP_POINT.lng,
      level: '门址',
      coordSystem: 'GCJ02',
    });
  });

  it('geocodeAddress 地址为空抛 400100', async () => {
    const { service } = createService();

    await expect(service.geocodeAddress('  ')).rejects.toMatchObject({
      code: 400100,
    });
  });

  it('geocodeAddress 查不到坐标抛 400100', async () => {
    const { service } = createService({ geocoded: null });

    await expect(
      service.geocodeAddress('不存在的地址'),
    ).rejects.toMatchObject({ code: 400100 });
  });

  it('缺少 lat/lng 抛 400100', async () => {
    const { service } = createService();

    await expect(
      service.assertArrival('2505-01017', SHOP_CODE, { lat: 22.3 }),
    ).rejects.toBeInstanceOf(GeofenceLocationRequiredException);
  });

  it('99m 通过', async () => {
    const { service } = createService({
      cached: {
        lat: SHOP_POINT.lat,
        lng: SHOP_POINT.lng,
        coordSystem: 'GCJ02',
        accuracy: null,
        addressHash: sha256(JOINED_ADDRESS),
      },
    });

    await expect(
      service.assertArrival('2505-01017', SHOP_CODE, {
        lat: SHOP_POINT.lat + 99 / METERS_PER_DEGREE_LAT,
        lng: SHOP_POINT.lng,
      }),
    ).resolves.toBeUndefined();
  });

  it('101m 抛 403101 并带距离与门店坐标', async () => {
    const { service } = createService({
      cached: {
        lat: SHOP_POINT.lat,
        lng: SHOP_POINT.lng,
        coordSystem: 'GCJ02',
        accuracy: null,
        addressHash: sha256(JOINED_ADDRESS),
      },
    });

    await expect(
      service.assertArrival('2505-01017', SHOP_CODE, {
        lat: SHOP_POINT.lat + 101 / METERS_PER_DEGREE_LAT,
        lng: SHOP_POINT.lng,
      }),
    ).rejects.toMatchObject({
      code: 403101,
      details: {
        distanceM: 101,
        radiusM: 100,
        shopLat: SHOP_POINT.lat,
        shopLng: SHOP_POINT.lng,
      },
    });
  });

  it('请求坐标系与门店不一致时 fail-open（TODO 转换）', async () => {
    const { service } = createService({
      cached: {
        lat: SHOP_POINT.lat,
        lng: SHOP_POINT.lng,
        coordSystem: 'GCJ02',
        accuracy: null,
        addressHash: sha256(JOINED_ADDRESS),
      },
    });

    await expect(
      service.assertArrival('2505-01017', SHOP_CODE, {
        lat: 23,
        lng: 115,
        coordSystem: 'WGS84',
      }),
    ).resolves.toBeUndefined();
  });

  it('geocode 精度太粗（道路级）时 fail-open', async () => {
    const { service } = createService({
      geocoded: { ...SHOP_POINT, level: '道路' },
    });

    await expect(
      service.assertArrival('2505-01017', SHOP_CODE, { lat: 23, lng: 115 }),
    ).resolves.toBeUndefined();
  });

  it('门店无法定位时 fail-open：超远也放行', async () => {
    const { service } = createService({ address: null });

    await expect(
      service.assertArrival('2505-01017', SHOP_CODE, { lat: 23, lng: 115 }),
    ).resolves.toBeUndefined();
  });

  it('半径可配置：GEOFENCE_RADIUS_M=500 时 101m 通过', async () => {
    const { service } = createService({
      radiusM: 500,
      cached: {
        lat: SHOP_POINT.lat,
        lng: SHOP_POINT.lng,
        coordSystem: 'GCJ02',
        accuracy: null,
        addressHash: sha256(JOINED_ADDRESS),
      },
    });

    await expect(
      service.assertArrival('2505-01017', SHOP_CODE, {
        lat: SHOP_POINT.lat + 101 / METERS_PER_DEGREE_LAT,
        lng: SHOP_POINT.lng,
      }),
    ).resolves.toBeUndefined();
  });

  it('GeofenceRejectedException 是 BusinessException 子类', () => {
    const error = new GeofenceRejectedException(150, 100, SHOP_POINT);

    expect(error.code).toBe(403101);
    expect(error.details).toEqual({
      distanceM: 150,
      radiusM: 100,
      shopLat: SHOP_POINT.lat,
      shopLng: SHOP_POINT.lng,
    });
  });

  it('listShopLocations 原样返回缓存行（含门店名与地址）', async () => {
    const { service, prisma } = createService();
    const rows = [
      {
        shopCode: 'S93002',
        shopName: '海底捞天河汽车客运站店',
        address: '广州市天河区天河汽车客运站',
        lat: 23.1,
        lng: 113.4,
        coordSystem: 'GCJ02',
        accuracy: '兴趣点',
        addressHash: 'abc123',
        updatedAt: new Date('2026-12-23T08:00:00Z'),
      },
    ];
    prisma.$queryRaw.mockResolvedValueOnce(rows);

    await expect(service.listShopLocations()).resolves.toEqual(rows);
  });
});
