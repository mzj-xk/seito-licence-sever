/**
 * TODO(location): 围栏校验总开关，当前临时关闭（客户要求先打通「到場確認」流程）。
 * 恢复：改为 true —— `job.arrive` 将强制要求 lat/lng 并与店铺坐标做 100m 判定。
 */
export const GEOFENCE_ENABLED = false;

/** 围栏半径（PRD P06：到场需在店舖 100m 内） */
export const GEOFENCE_RADIUS_M = 100;

const EARTH_RADIUS_M = 6_371_000;

interface Point {
  lat: number;
  lng: number;
}

/** Haversine 距离（米） */
export function distanceMeters(a: Point, b: Point): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function isWithinGeofence(a: Point, b: Point): boolean {
  return distanceMeters(a, b) <= GEOFENCE_RADIUS_M;
}
