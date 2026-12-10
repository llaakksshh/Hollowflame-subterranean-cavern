import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AOE_RADIUS_OPTIONS,
  BEACON_SECTORS,
  bearingToCompassDirection,
  computeBearingDeg,
  computeHaversineKm,
  createDefaultSocialProfile,
  filterNearbyAoePlayers,
  formatAccuracyLabel,
  formatDistanceLabel,
  formatGpsCoordinatesLabel,
  fuzzGeoCoordinate,
  generateUniquePlayerId,
  getBeaconCoordinatesForPlayer,
  isValidUniquePlayerId,
  resolvePlayerLookupQuery,
  sanitizeRadiusKm,
  sanitizeUsername,
} from './social';

test('generateUniquePlayerId generates valid unique HF-XXXX-XXXX identifiers', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const id = generateUniquePlayerId();
    assert.equal(isValidUniquePlayerId(id), true, `Expected valid ID: ${id}`);
    seen.add(id);
  }
  assert.ok(seen.size >= 38);
  assert.equal(isValidUniquePlayerId('HF-7K3P-9M2X'), true);
  assert.equal(isValidUniquePlayerId('invalid-id'), false);
  assert.equal(isValidUniquePlayerId('HF-123-4567'), false);
});

test('computeHaversineKm and formatDistanceLabel compute accurate AoE distances', () => {
  const zero = computeHaversineKm(28.6139, 77.209, 28.6139, 77.209);
  assert.equal(zero, 0);

  // ~2.8 - 3.3 km between Obsidian Ridge and Emerald Basin
  const d1 = computeHaversineKm(
    BEACON_SECTORS[0].lat,
    BEACON_SECTORS[0].lng,
    BEACON_SECTORS[1].lat,
    BEACON_SECTORS[1].lng
  );
  assert.ok(d1 > 2 && d1 < 4.5, `Expected ~3 km, got ${d1}`);

  // ~70+ km to outer Neo-Apex Sector 09
  const dFar = computeHaversineKm(
    BEACON_SECTORS[0].lat,
    BEACON_SECTORS[0].lng,
    BEACON_SECTORS[4].lat,
    BEACON_SECTORS[4].lng
  );
  assert.ok(dFar > 50 && dFar < 90, `Expected ~70 km, got ${dFar}`);

  assert.equal(formatDistanceLabel(0.04), '< 100 m');
  assert.equal(formatDistanceLabel(0.45), '450 m');
  assert.equal(formatDistanceLabel(3.25), '3.3 km');
  assert.equal(formatDistanceLabel(24.7), '25 km');
  assert.equal(fuzzGeoCoordinate(28.6139423), 28.614);
});

test('computeBearingDeg, bearingToCompassDirection, and GPS formatters produce real-life compass bearings', () => {
  // San Francisco center -> due North, East, South, West
  const sfLat = 37.7749;
  const sfLng = -122.4194;
  assert.equal(bearingToCompassDirection(computeBearingDeg(sfLat, sfLng, sfLat + 0.02, sfLng)), 'N');
  assert.equal(bearingToCompassDirection(computeBearingDeg(sfLat, sfLng, sfLat, sfLng + 0.02)), 'E');
  assert.equal(bearingToCompassDirection(computeBearingDeg(sfLat, sfLng, sfLat - 0.02, sfLng)), 'S');
  assert.equal(bearingToCompassDirection(computeBearingDeg(sfLat, sfLng, sfLat, sfLng - 0.02)), 'W');
  assert.equal(
    bearingToCompassDirection(computeBearingDeg(sfLat, sfLng, sfLat + 0.015, sfLng + 0.015)),
    'NE'
  );

  assert.equal(formatGpsCoordinatesLabel(37.775, -122.419), '37.775° N, 122.419° W');
  assert.equal(formatGpsCoordinatesLabel(-33.868, 151.209), '33.868° S, 151.209° E');
  assert.equal(formatAccuracyLabel(28.4), '±28 m');
  assert.equal(formatAccuracyLabel(1450), '±1.5 km');
  assert.equal(formatAccuracyLabel(null), '');
});

test('filterNearbyAoePlayers enforces radius, gpsOnly mode, computes bearingDeg, and sorts nearest first', () => {
  const selfId = 'HF-AAAA-1111';
  const base = BEACON_SECTORS[0];
  const candidates = [
    { uniqueId: selfId, aoeEnabled: true, lat: base.lat, lng: base.lng, locationSource: 'gps' as const },
    { uniqueId: 'HF-NEAR-0001', aoeEnabled: true, lat: base.lat + 0.003, lng: base.lng, locationSource: 'gps' as const }, // ~0.33 km N
    { uniqueId: 'HF-MIDD-0002', aoeEnabled: true, lat: BEACON_SECTORS[1].lat, lng: BEACON_SECTORS[1].lng, locationSource: 'beacon' as const }, // ~3 km NE
    { uniqueId: 'HF-OFFF-0003', aoeEnabled: false, lat: base.lat + 0.001, lng: base.lng, locationSource: 'gps' as const }, // disabled
    { uniqueId: 'HF-FARR-0004', aoeEnabled: true, lat: BEACON_SECTORS[4].lat, lng: BEACON_SECTORS[4].lng, locationSource: 'gps' as const }, // ~70 km
  ];

  const within1Km = filterNearbyAoePlayers(selfId, base.lat, base.lng, 1, candidates);
  assert.deepEqual(
    within1Km.map((p) => p.uniqueId),
    ['HF-NEAR-0001']
  );
  assert.equal(bearingToCompassDirection(within1Km[0].bearingDeg), 'N');

  const within5Km = filterNearbyAoePlayers(selfId, base.lat, base.lng, 5, candidates);
  assert.deepEqual(
    within5Km.map((p) => p.uniqueId),
    ['HF-NEAR-0001', 'HF-MIDD-0002']
  );
  assert.ok(within5Km[0].distanceKm < within5Km[1].distanceKm);

  // Real-Life GPS Only strictly filters out virtual beacon players
  const within5KmGpsOnly = filterNearbyAoePlayers(selfId, base.lat, base.lng, 5, candidates, true);
  assert.deepEqual(
    within5KmGpsOnly.map((p) => p.uniqueId),
    ['HF-NEAR-0001']
  );

  const within100Km = filterNearbyAoePlayers(selfId, base.lat, base.lng, 100, candidates);
  assert.deepEqual(
    within100Km.map((p) => p.uniqueId),
    ['HF-NEAR-0001', 'HF-MIDD-0002', 'HF-FARR-0004']
  );
});

test('resolvePlayerLookupQuery finds friends by Unique ID, Username, or Active Game Code and rejects self', () => {
  const selfId = 'HF-SELF-0001';
  const users = [
    { uniqueId: selfId, username: 'LanternHost' },
    { uniqueId: 'HF-9X2K-4M7P', username: 'FrostScout' },
    { uniqueId: 'HF-3B8Q-5V2N', username: 'CyberViper' },
  ];
  const rooms = [
    { code: 'AB7K9P', hostUniqueId: 'HF-3B8Q-5V2N' },
    { code: 'MYROOM', hostUniqueId: selfId },
  ];

  // Lookup by Unique ID (case-insensitive)
  const byId = resolvePlayerLookupQuery('hf-9x2k-4m7p', users, rooms, selfId);
  assert.deepEqual(byId, { uniqueId: 'HF-9X2K-4M7P', matchedBy: 'uniqueId' });

  // Lookup by Username (case-insensitive)
  const byName = resolvePlayerLookupQuery('frostscout', users, rooms, selfId);
  assert.deepEqual(byName, { uniqueId: 'HF-9X2K-4M7P', matchedBy: 'username' });

  // Lookup by Game Code
  const byCode = resolvePlayerLookupQuery('ab7k9p', users, rooms, selfId);
  assert.deepEqual(byCode, { uniqueId: 'HF-3B8Q-5V2N', matchedBy: 'gameCode' });

  // Self lookup rejected
  assert.equal(resolvePlayerLookupQuery(selfId, users, rooms, selfId), null);
  assert.equal(resolvePlayerLookupQuery('LanternHost', users, rooms, selfId), null);
  assert.equal(resolvePlayerLookupQuery('MYROOM', users, rooms, selfId), null);
});

test('createDefaultSocialProfile and beacon coordinates produce deterministic nearby positions', () => {
  const profile = createDefaultSocialProfile('Shadow Knight!');
  assert.equal(isValidUniquePlayerId(profile.uniqueId), true);
  assert.equal(profile.username, 'Shadow Knight');
  assert.equal(profile.aoeEnabled, true);
  assert.equal(AOE_RADIUS_OPTIONS.includes(profile.radiusKm as 25), true);
  assert.equal(sanitizeRadiusKm(999), 25);
  assert.equal(sanitizeUsername('  ', 'FallbackHero'), 'FallbackHero');

  const c1 = getBeaconCoordinatesForPlayer('obsidian_ridge', 'HF-1111-AAAA');
  const c2 = getBeaconCoordinatesForPlayer('obsidian_ridge', 'HF-2222-BBBB');
  const dist = computeHaversineKm(c1.lat, c1.lng, c2.lat, c2.lng);
  assert.ok(dist <= 1.0, `Same-sector players should be within 1 km, got ${dist}`);
});
