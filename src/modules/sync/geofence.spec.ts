import { describe, expect, it } from 'vitest';

import {
  GEOFENCE_RADIUS_M,
  distanceMeters,
  isWithinGeofence,
} from './geofence.js';

const SHOP = { lat: 22.2988, lng: 114.1722 };

describe('geofence', () => {
  it('店内 ~15m 判定在围栏内', () => {
    const near = { lat: 22.2989, lng: 114.1723 };
    expect(distanceMeters(SHOP, near)).toBeLessThan(GEOFENCE_RADIUS_M);
    expect(isWithinGeofence(SHOP, near)).toBe(true);
  });

  it('~20km 外判定在围栏外', () => {
    const far = { lat: 22.4, lng: 114.3 };
    expect(distanceMeters(SHOP, far)).toBeGreaterThan(GEOFENCE_RADIUS_M);
    expect(isWithinGeofence(SHOP, far)).toBe(false);
  });

  it('接近边界：~89m 在围栏内，~111m 在围栏外', () => {
    const nearEdge = { lat: SHOP.lat + 0.0008, lng: SHOP.lng };
    const justOutside = { lat: SHOP.lat + 0.001, lng: SHOP.lng };

    expect(distanceMeters(SHOP, nearEdge)).toBeLessThan(GEOFENCE_RADIUS_M);
    expect(isWithinGeofence(SHOP, nearEdge)).toBe(true);
    expect(isWithinGeofence(SHOP, justOutside)).toBe(false);
  });
});
