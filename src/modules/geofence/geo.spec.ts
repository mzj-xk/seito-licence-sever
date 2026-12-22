import { describe, expect, it } from 'vitest';
import { haversineMeters } from './geo.js';

/** 纬度 1° ≈ 111194.93m（R = 6371000） */
const METERS_PER_DEGREE_LAT = (Math.PI / 180) * 6_371_000;

describe('haversineMeters', () => {
  it('同一点距离为 0', () => {
    expect(haversineMeters({ lat: 22.3, lng: 114.1 }, { lat: 22.3, lng: 114.1 })).toBe(0);
  });

  it('沿纬度方向 1° 约 111.19km', () => {
    const distance = haversineMeters(
      { lat: 0, lng: 0 },
      { lat: 1, lng: 0 },
    );

    expect(distance).toBeCloseTo(111_194.93, 1);
  });

  it('对称：A→B 与 B→A 相同', () => {
    const a = { lat: 22.2989, lng: 114.1723 };
    const b = { lat: 22.3049, lng: 114.1793 };

    expect(haversineMeters(a, b)).toBeCloseTo(haversineMeters(b, a), 9);
  });

  it('100m 以内的偏移算出 99m，超过算出 101m', () => {
    const shop = { lat: 22.3, lng: 114.1 };
    const near = {
      lat: shop.lat + 99 / METERS_PER_DEGREE_LAT,
      lng: shop.lng,
    };
    const far = {
      lat: shop.lat + 101 / METERS_PER_DEGREE_LAT,
      lng: shop.lng,
    };

    expect(Math.round(haversineMeters(near, shop))).toBe(99);
    expect(Math.round(haversineMeters(far, shop))).toBe(101);
  });
});
