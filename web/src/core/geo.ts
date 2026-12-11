import type { Coordinate } from "./model";

export const EARTH_RADIUS_M = 6_371_008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle (haversine) distance in metres. */
export function distance(a: Coordinate, b: Coordinate): number {
  const lat1 = rad(a.latitude), lat2 = rad(b.latitude);
  const dLat = lat2 - lat1, dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface BBox { minLat: number; maxLat: number; minLon: number; maxLon: number }

/** Box that fully contains a circle; cheap pre-filter before exact distances. */
export function boundingBox(center: Coordinate, radiusM: number): BBox {
  const dLat = (radiusM / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLon = dLat / Math.max(0.000001, Math.cos(rad(center.latitude)));
  return {
    minLat: Math.max(-90, center.latitude - dLat), maxLat: Math.min(90, center.latitude + dLat),
    minLon: center.longitude - dLon, maxLon: center.longitude + dLon,
  };
}

export const bboxContains = (b: BBox, c: Coordinate) =>
  c.latitude >= b.minLat && c.latitude <= b.maxLat && c.longitude >= b.minLon && c.longitude <= b.maxLon;

export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}
