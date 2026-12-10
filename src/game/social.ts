import type { AoeLocationSource, PlayerSocialProfile } from './types';

export const AOE_RADIUS_OPTIONS = [1, 5, 25, 100] as const;
export type AoeRadiusKm = (typeof AOE_RADIUS_OPTIONS)[number];

export interface BeaconSectorDef {
  id: string;
  name: string;
  regionLabel: string;
  lat: number;
  lng: number;
}

export const BEACON_SECTORS: BeaconSectorDef[] = [
  {
    id: 'obsidian_ridge',
    name: 'Obsidian Ridge Beacon',
    regionLabel: 'Central Cavern Hub',
    lat: 28.6139,
    lng: 77.209,
  },
  {
    id: 'emerald_basin',
    name: 'Emerald Basin Beacon',
    regionLabel: 'North-East Deep',
    lat: 28.638,
    lng: 77.224,
  },
  {
    id: 'basalt_spire',
    name: 'Basalt Spire Beacon',
    regionLabel: 'South Foundry Zone',
    lat: 28.545,
    lng: 77.192,
  },
  {
    id: 'frostbite_pass',
    name: 'Frostbite Pass Beacon',
    regionLabel: 'Northern Glacier',
    lat: 28.92,
    lng: 77.11,
  },
  {
    id: 'citadel_sector_9',
    name: 'Neo-Apex Sector 09',
    regionLabel: 'Outer Tech Rim',
    lat: 29.18,
    lng: 77.52,
  },
];

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const UNIQUE_ID_REGEX = /^HF-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

/**
 * Generates a unique, human-friendly player ID formatted as HF-XXXX-XXXX.
 */
export function generateUniquePlayerId(randomFn: () => number = Math.random): string {
  const seg = () => {
    let out = '';
    for (let i = 0; i < 4; i++) {
      const idx = Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * ID_ALPHABET.length);
      out += ID_ALPHABET[idx];
    }
    return out;
  };
  return `HF-${seg()}-${seg()}`;
}

export function isValidUniquePlayerId(raw: string): boolean {
  return UNIQUE_ID_REGEX.test(raw.trim().toUpperCase());
}

export function normalizeUniquePlayerId(raw: string): string {
  return raw.trim().toUpperCase();
}

export function sanitizeUsername(raw: unknown, fallback = 'LanternKnight'): string {
  const cleaned =
    typeof raw === 'string'
      ? raw
          .replace(/[^\w\s.\-]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 20)
      : '';
  return cleaned.length >= 2 ? cleaned : fallback;
}

export function sanitizeRadiusKm(raw: unknown): AoeRadiusKm {
  const n = Number(raw);
  if (n === 1 || n === 5 || n === 25 || n === 100) return n;
  return 25;
}

/**
 * Rounds GPS coordinates to ~110m precision for privacy while preserving accurate AoE radius matching.
 */
export function fuzzGeoCoordinate(coord: number): number {
  if (!Number.isFinite(coord)) return 0;
  return Math.round(coord * 1000) / 1000;
}

/**
 * Computes real great-circle Haversine distance in kilometers between two lat/lng points.
 */
export function computeHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371; // Earth radius in km
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  const km = R * c;
  return Math.round(km * 100) / 100;
}

export function formatDistanceLabel(km: number): string {
  if (!Number.isFinite(km) || km < 0) return 'Nearby';
  if (km < 0.1) return '< 100 m';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

/**
 * Computes true forward compass bearing (0..359 degrees, where 0=North, 90=East, 180=South, 270=West)
 * from point 1 to point 2 on Earth.
 */
export function computeBearingDeg(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  if (Math.abs(lat1 - lat2) < 1e-7 && Math.abs(lng1 - lng2) < 1e-7) return 0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const deg = (toDeg(Math.atan2(y, x)) + 360) % 360;
  return Math.round(deg);
}

const COMPASS_DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function bearingToCompassDirection(bearingDeg: number): string {
  const norm = ((bearingDeg % 360) + 360) % 360;
  const idx = Math.round(norm / 45) % 8;
  return COMPASS_DIRS[idx];
}

export function formatGpsCoordinatesLabel(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return 'Locating...';
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(3)}° ${ns}, ${Math.abs(lng).toFixed(3)}° ${ew}`;
}

export function formatAccuracyLabel(meters: number | null): string {
  if (meters === null || !Number.isFinite(meters) || meters <= 0) return '';
  if (meters < 1000) return `±${Math.round(meters)} m`;
  const kmRounded = Math.round(meters / 100) / 10;
  return `±${kmRounded.toFixed(1)} km`;
}

export interface AoeCandidate {
  uniqueId: string;
  aoeEnabled: boolean;
  lat: number;
  lng: number;
  locationSource?: AoeLocationSource;
}

/**
 * Filters and sorts players within the given AoE radius (in km), excluding self and players with AoE disabled.
 * Computes both Haversine distance and true geodesic compass bearing.
 * When gpsOnly is true, only players broadcasting live real-life GPS coordinates are included.
 */
export function filterNearbyAoePlayers<T extends AoeCandidate>(
  selfUniqueId: string,
  selfLat: number,
  selfLng: number,
  radiusKm: number,
  candidates: T[],
  gpsOnly = false
): Array<T & { distanceKm: number; bearingDeg: number }> {
  const results: Array<T & { distanceKm: number; bearingDeg: number }> = [];
  for (const c of candidates) {
    if (c.uniqueId === selfUniqueId) continue;
    if (!c.aoeEnabled) continue;
    if (gpsOnly && c.locationSource !== 'gps') continue;
    if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng)) continue;
    const distanceKm = computeHaversineKm(selfLat, selfLng, c.lat, c.lng);
    if (distanceKm <= radiusKm) {
      const bearingDeg = computeBearingDeg(selfLat, selfLng, c.lat, c.lng);
      results.push({ ...c, distanceKm, bearingDeg });
    }
  }
  results.sort((a, b) => a.distanceKm - b.distanceKm);
  return results;
}

export interface LookupUserRecord {
  uniqueId: string;
  username: string;
}

export interface LookupRoomRecord {
  code: string;
  hostUniqueId: string;
}

/**
 * Resolves a player lookup query by:
 * 1. Exact Unique Player ID (HF-XXXX-XXXX)
 * 2. Active 6-char Game / Room Code (resolves to the room host's uniqueId)
 * 3. Case-insensitive exact Username match
 */
export function resolvePlayerLookupQuery(
  rawQuery: string,
  users: LookupUserRecord[],
  activeRooms: LookupRoomRecord[],
  selfUniqueId: string
): { uniqueId: string; matchedBy: 'uniqueId' | 'gameCode' | 'username' } | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;
  const upper = trimmed.toUpperCase();
  const lower = trimmed.toLowerCase();

  // 1. Unique Player ID match
  if (isValidUniquePlayerId(upper)) {
    const found = users.find(
      (u) => u.uniqueId.toUpperCase() === upper && u.uniqueId !== selfUniqueId
    );
    if (found) return { uniqueId: found.uniqueId, matchedBy: 'uniqueId' };
  }

  // 2. Active Game / Room Code match (4-8 alphanumeric chars)
  if (/^[A-Z0-9]{4,8}$/.test(upper)) {
    const room = activeRooms.find(
      (r) => r.code.toUpperCase() === upper && r.hostUniqueId !== selfUniqueId
    );
    if (room && room.hostUniqueId) {
      return { uniqueId: room.hostUniqueId, matchedBy: 'gameCode' };
    }
  }

  // 3. Exact case-insensitive username match
  const byExactName = users.find(
    (u) => u.username.toLowerCase() === lower && u.uniqueId !== selfUniqueId
  );
  if (byExactName) {
    return { uniqueId: byExactName.uniqueId, matchedBy: 'username' };
  }

  return null;
}

/**
 * Deterministically derives a slight beacon micro-offset from a uniqueId (~50m..450m)
 * so two players selecting the same Beacon Sector appear at realistic nearby distances inside 1 km.
 */
export function getBeaconCoordinatesForPlayer(
  sectorId: string,
  uniqueId: string
): { lat: number; lng: number } {
  const sector = BEACON_SECTORS.find((s) => s.id === sectorId) ?? BEACON_SECTORS[0];
  let hash = 2166136261;
  for (let i = 0; i < uniqueId.length; i++) {
    hash ^= uniqueId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normA = ((hash >>> 0) % 1000) / 1000 - 0.5;
  const normB = (((hash >>> 10) ^ 0x5a5a) % 1000) / 1000 - 0.5;
  return {
    lat: fuzzGeoCoordinate(sector.lat + normA * 0.006),
    lng: fuzzGeoCoordinate(sector.lng + normB * 0.006),
  };
}

export function createDefaultSocialProfile(
  preferredName?: string,
  randomFn: () => number = Math.random
): PlayerSocialProfile {
  const uniqueId = generateUniquePlayerId(randomFn);
  const suffix = uniqueId.slice(-4);
  const username = sanitizeUsername(preferredName || `Explorer_${suffix}`, `Explorer_${suffix}`);
  const sectorId = BEACON_SECTORS[0].id;
  const coords = getBeaconCoordinatesForPlayer(sectorId, uniqueId);
  return {
    uniqueId,
    username,
    aoeEnabled: true,
    radiusKm: 25,
    locationSource: 'beacon' as AoeLocationSource,
    gpsOnly: false,
    sectorId,
    lat: coords.lat,
    lng: coords.lng,
    accuracyMeters: null,
  };
}
