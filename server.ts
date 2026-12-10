import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  computeBearingDeg,
  computeHaversineKm,
  filterNearbyAoePlayers,
  isValidUniquePlayerId,
  normalizeUniquePlayerId,
  resolvePlayerLookupQuery,
  sanitizeRadiusKm,
  sanitizeUsername,
} from './src/game/social';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type RoomMode = 'coop' | 'pvp';
type PlayerActivity = 'lobby' | 'playing' | 'in_room';

interface ServerPlayer {
  id: string;
  uniqueId: string;
  name: string;
  ws: WebSocket;
  weaponId: string;
  outfitId: string;
  spawnIndex: number;
  x: number;
  y: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  kills: number;
  deaths: number;
  score: number;
  attackPhase: string;
  attackAngle: number;
  overdriveActive: boolean;
  poisonActive: boolean;
  lastHitAt: number;
  respawnAt: number;
}

interface GameRoom {
  code: string;
  mode: RoomMode;
  mapId: string;
  mapSeed: number;
  hostId: string;
  hostUniqueId: string;
  started: boolean;
  winnerId: string | null;
  pvpTargetKills: number;
  players: Map<string, ServerPlayer>;
  createdAt: number;
}

interface StoredFriendRequest {
  fromUniqueId: string;
  fromUsername: string;
  toUniqueId: string;
  toUsername: string;
  createdAt: number;
}

interface StoredSocialUser {
  uniqueId: string;
  username: string;
  weaponId: string;
  outfitId: string;
  friendIds: string[];
  incomingFriendRequests: StoredFriendRequest[];
  updatedAt: number;
}

interface OnlinePresence {
  uniqueId: string;
  ws: WebSocket;
  playerId: string;
  username: string;
  status: PlayerActivity;
  mapId: string;
  mode: string;
  realm: string;
  weaponId: string;
  outfitId: string;
  aoeEnabled: boolean;
  locationSource: 'gps' | 'beacon';
  gpsOnly: boolean;
  lat: number;
  lng: number;
  sectorId: string;
  radiusKm: number;
  lastNearbyIds: Set<string>;
  lastUpdatedAt: number;
}

interface PendingPlayRequest {
  id: string;
  fromUniqueId: string;
  fromUsername: string;
  toUniqueId: string;
  toUsername: string;
  mode: RoomMode;
  mapId: string;
  distanceKm: number | null;
  createdAt: number;
  expiresAt: number;
}

const rooms = new Map<string, GameRoom>();
const socialUsers = new Map<string, StoredSocialUser>();
const onlinePresence = new Map<string, OnlinePresence>();
const pendingPlayRequests = new Map<string, PendingPlayRequest>();
const wsToPlayerId = new Map<WebSocket, string>();
const wsToRoomCode = new Map<WebSocket, string | null>();
const wsToUniqueId = new Map<WebSocket, string | null>();
const aoeAlertCooldowns = new Map<string, number>();

const MAX_PLAYERS_PER_ROOM = 4;
const PVP_TARGET_KILLS = 5;
const PLAY_REQUEST_TTL_MS = 45_000;
const SOCIAL_STORE_PATH = path.resolve(__dirname, 'data', 'social-store.json');

function loadSocialStore(): void {
  try {
    if (!fs.existsSync(SOCIAL_STORE_PATH)) return;
    const raw = fs.readFileSync(SOCIAL_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as { users?: StoredSocialUser[] };
    if (!Array.isArray(parsed.users)) return;
    for (const u of parsed.users) {
      if (!u || typeof u.uniqueId !== 'string' || !isValidUniquePlayerId(u.uniqueId)) continue;
      const uid = normalizeUniquePlayerId(u.uniqueId);
      socialUsers.set(uid, {
        uniqueId: uid,
        username: sanitizeUsername(u.username, `Explorer_${uid.slice(-4)}`),
        weaponId: typeof u.weaponId === 'string' ? u.weaponId : 'pick_sword',
        outfitId: typeof u.outfitId === 'string' ? u.outfitId : 'miners_cloak',
        friendIds: Array.isArray(u.friendIds)
          ? Array.from(new Set(u.friendIds.filter((f) => typeof f === 'string' && isValidUniquePlayerId(f))))
          : [],
        incomingFriendRequests: Array.isArray(u.incomingFriendRequests)
          ? u.incomingFriendRequests.slice(0, 40)
          : [],
        updatedAt: Number(u.updatedAt) || Date.now(),
      });
    }
  } catch {
    // Ignore corrupt or missing store file
  }
}

let saveStoreTimer: NodeJS.Timeout | null = null;
function scheduleSaveSocialStore(): void {
  if (saveStoreTimer) return;
  saveStoreTimer = setTimeout(() => {
    saveStoreTimer = null;
    try {
      fs.mkdirSync(path.dirname(SOCIAL_STORE_PATH), { recursive: true });
      const payload = {
        users: Array.from(socialUsers.values()).slice(-500),
      };
      fs.writeFileSync(SOCIAL_STORE_PATH, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only environments
    }
  }, 400);
}

loadSocialStore();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `CV${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function makePlayerId(): string {
  return `p_${Math.random().toString(36).slice(2, 10)}`;
}

function makePlayRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim().slice(0, 24) : '';
  return s.length > 0 ? s : 'Explorer';
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function serializeRoom(room: GameRoom) {
  return {
    code: room.code,
    mode: room.mode,
    mapId: room.mapId,
    mapSeed: room.mapSeed,
    hostId: room.hostId,
    started: room.started,
    winnerId: room.winnerId,
    pvpTargetKills: room.pvpTargetKills,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      weaponId: p.weaponId,
      outfitId: p.outfitId,
      spawnIndex: p.spawnIndex,
      x: p.x,
      y: p.y,
      aimAngle: p.aimAngle,
      hp: p.hp,
      maxHp: p.maxHp,
      alive: p.alive,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score,
      attackPhase: p.attackPhase,
      attackAngle: p.attackAngle,
      overdriveActive: p.overdriveActive,
      poisonActive: p.poisonActive,
    })),
  };
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: GameRoom, payload: unknown, excludeId?: string): void {
  const raw = JSON.stringify(payload);
  for (const player of room.players.values()) {
    if (excludeId && player.id === excludeId) continue;
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(raw);
    }
  }
}

function assignNextSpawnIndex(room: GameRoom): number {
  const used = new Set(Array.from(room.players.values()).map((p) => p.spawnIndex));
  for (let i = 0; i < MAX_PLAYERS_PER_ROOM; i++) {
    if (!used.has(i)) return i;
  }
  return room.players.size % MAX_PLAYERS_PER_ROOM;
}

function cleanupPlayerFromRoom(ws: WebSocket): void {
  const roomCode = wsToRoomCode.get(ws) ?? null;
  const playerId = wsToPlayerId.get(ws);
  if (!roomCode || !playerId) {
    wsToRoomCode.set(ws, null);
    return;
  }
  wsToRoomCode.set(ws, null);
  const room = rooms.get(roomCode);
  if (!room) return;
  room.players.delete(playerId);
  if (room.players.size === 0) {
    rooms.delete(roomCode);
    return;
  }
  if (room.hostId === playerId) {
    const first = room.players.values().next().value as ServerPlayer | undefined;
    if (first) {
      room.hostId = first.id;
      room.hostUniqueId = first.uniqueId;
    }
  }
  broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
}

function pruneExpiredPlayRequests(): void {
  const now = Date.now();
  for (const [id, req] of pendingPlayRequests.entries()) {
    if (req.expiresAt <= now) {
      pendingPlayRequests.delete(id);
    }
  }
}

function getOrCreateSocialUser(uniqueId: string, username: string, weaponId: string, outfitId: string): StoredSocialUser {
  const normalized = normalizeUniquePlayerId(uniqueId);
  const existing = socialUsers.get(normalized);
  if (existing) {
    existing.username = sanitizeUsername(username, existing.username);
    existing.weaponId = weaponId || existing.weaponId;
    existing.outfitId = outfitId || existing.outfitId;
    existing.updatedAt = Date.now();
    return existing;
  }
  const created: StoredSocialUser = {
    uniqueId: normalized,
    username: sanitizeUsername(username, `Explorer_${normalized.slice(-4)}`),
    weaponId: weaponId || 'pick_sword',
    outfitId: outfitId || 'miners_cloak',
    friendIds: [],
    incomingFriendRequests: [],
    updatedAt: Date.now(),
  };
  socialUsers.set(normalized, created);
  return created;
}

function buildSocialSnapshotFor(uniqueId: string) {
  pruneExpiredPlayRequests();
  const user = socialUsers.get(uniqueId);
  const meOnline = onlinePresence.get(uniqueId);
  const friendSet = new Set(user?.friendIds ?? []);

  const friends = (user?.friendIds ?? [])
    .map((fid) => {
      const fUser = socialUsers.get(fid);
      const fOnline = onlinePresence.get(fid);
      if (!fUser && !fOnline) return null;
      let distanceKm: number | null = null;
      if (meOnline && meOnline.aoeEnabled && fOnline && fOnline.aoeEnabled) {
        distanceKm = computeHaversineKm(meOnline.lat, meOnline.lng, fOnline.lat, fOnline.lng);
      }
      return {
        uniqueId: fid,
        username: fOnline?.username ?? fUser?.username ?? `Explorer_${fid.slice(-4)}`,
        online: Boolean(fOnline && fOnline.ws.readyState === WebSocket.OPEN),
        status: fOnline ? fOnline.status : 'offline',
        mapId: fOnline?.mapId ?? 'obsidian',
        mode: fOnline?.mode ?? 'solo',
        realm: fOnline?.realm ?? 'cavern',
        roomCode: fOnline ? wsToRoomCode.get(fOnline.ws) ?? null : null,
        weaponId: fOnline?.weaponId ?? fUser?.weaponId ?? 'pick_sword',
        outfitId: fOnline?.outfitId ?? fUser?.outfitId ?? 'miners_cloak',
        distanceKm,
      };
    })
    .filter((f): f is NonNullable<typeof f> => f !== null);

  // Sort online friends first, then alphabetical
  friends.sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1;
    return a.username.localeCompare(b.username);
  });

  const incomingFriendRequests = (user?.incomingFriendRequests ?? []).map((r) => ({ ...r }));
  const outgoingFriendRequests: StoredFriendRequest[] = [];
  for (const other of socialUsers.values()) {
    if (other.uniqueId === uniqueId) continue;
    for (const req of other.incomingFriendRequests) {
      if (req.fromUniqueId === uniqueId) {
        outgoingFriendRequests.push({ ...req });
      }
    }
  }

  let nearbyPlayers: Array<{
    uniqueId: string;
    username: string;
    status: PlayerActivity;
    mapId: string;
    mode: string;
    realm: string;
    roomCode: string | null;
    weaponId: string;
    outfitId: string;
    distanceKm: number;
    bearingDeg: number;
    locationSource: 'gps' | 'beacon';
    isFriend: boolean;
  }> = [];

  if (meOnline && meOnline.aoeEnabled) {
    const candidates = Array.from(onlinePresence.values()).filter(
      (p) => p.ws.readyState === WebSocket.OPEN
    );
    const filtered = filterNearbyAoePlayers(
      uniqueId,
      meOnline.lat,
      meOnline.lng,
      meOnline.radiusKm,
      candidates,
      meOnline.gpsOnly
    );
    nearbyPlayers = filtered.map((p) => ({
      uniqueId: p.uniqueId,
      username: p.username,
      status: p.status,
      mapId: p.mapId,
      mode: p.mode,
      realm: p.realm,
      roomCode: wsToRoomCode.get(p.ws) ?? null,
      weaponId: p.weaponId,
      outfitId: p.outfitId,
      distanceKm: p.distanceKm,
      bearingDeg: p.bearingDeg,
      locationSource: p.locationSource,
      isFriend: friendSet.has(p.uniqueId),
    }));
  }

  const incomingPlayRequests = Array.from(pendingPlayRequests.values()).filter(
    (r) => r.toUniqueId === uniqueId
  );
  const outgoingPlayRequests = Array.from(pendingPlayRequests.values()).filter(
    (r) => r.fromUniqueId === uniqueId
  );

  return {
    friends,
    incomingFriendRequests,
    outgoingFriendRequests,
    nearbyPlayers,
    incomingPlayRequests,
    outgoingPlayRequests,
  };
}

function pushSocialSync(uniqueId: string): void {
  const pres = onlinePresence.get(uniqueId);
  if (!pres || pres.ws.readyState !== WebSocket.OPEN) return;
  const snapshot = buildSocialSnapshotFor(uniqueId);
  pres.lastNearbyIds = new Set(snapshot.nearbyPlayers.map((p) => p.uniqueId));
  sendJson(pres.ws, { type: 'social_sync', social: snapshot });
}

function broadcastPresenceAndAoeUpdates(changedUniqueId: string, emitAlerts: boolean): void {
  const changed = onlinePresence.get(changedUniqueId);
  const changedUser = socialUsers.get(changedUniqueId);
  const friendIds = new Set(changedUser?.friendIds ?? []);
  const now = Date.now();

  for (const [otherUid, other] of onlinePresence.entries()) {
    if (other.ws.readyState !== WebSocket.OPEN) continue;
    if (otherUid === changedUniqueId) {
      pushSocialSync(otherUid);
      continue;
    }

    const wasNearby = other.lastNearbyIds.has(changedUniqueId);
    const isNowNearby = Boolean(
      changed &&
        changed.aoeEnabled &&
        other.aoeEnabled &&
        (!other.gpsOnly || changed.locationSource === 'gps') &&
        computeHaversineKm(other.lat, other.lng, changed.lat, changed.lng) <= other.radiusKm
    );

    if (wasNearby || isNowNearby || friendIds.has(otherUid)) {
      pushSocialSync(otherUid);

      const changedRoom = changed ? (wsToRoomCode.get(changed.ws) ?? null) : null;
      const otherRoom = wsToRoomCode.get(other.ws) ?? null;
      const inSameRoom = Boolean(changedRoom && otherRoom && changedRoom === otherRoom);

      if (
        emitAlerts &&
        changed &&
        isNowNearby &&
        !inSameRoom &&
        (!wasNearby || changed.status === 'playing')
      ) {
        const pairKey = `${otherUid}->${changedUniqueId}:${changed.status}:${changed.mapId}`;
        const lastAlertAt = aoeAlertCooldowns.get(pairKey) ?? 0;
        if (now - lastAlertAt > 12_000) {
          aoeAlertCooldowns.set(pairKey, now);
          const distKm = computeHaversineKm(other.lat, other.lng, changed.lat, changed.lng);
          const bearingDeg = computeBearingDeg(other.lat, other.lng, changed.lat, changed.lng);
          const otherFriends = new Set(socialUsers.get(otherUid)?.friendIds ?? []);
          sendJson(other.ws, {
            type: 'aoe_alert',
            reason: !wasNearby ? 'entered' : 'playing',
            player: {
              uniqueId: changed.uniqueId,
              username: changed.username,
              status: changed.status,
              mapId: changed.mapId,
              mode: changed.mode,
              realm: changed.realm,
              roomCode: wsToRoomCode.get(changed.ws) ?? null,
              weaponId: changed.weaponId,
              outfitId: changed.outfitId,
              distanceKm: distKm,
              bearingDeg,
              locationSource: changed.locationSource,
              isFriend: otherFriends.has(changed.uniqueId),
            },
          });
        }
      }
    }
  }
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      activeRooms: rooms.size,
      onlinePlayers: onlinePresence.size,
      registeredPlayers: socialUsers.size,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    const publicList = Array.from(rooms.values())
      .filter((r) => r.players.size < MAX_PLAYERS_PER_ROOM && !r.winnerId)
      .slice(0, 12)
      .map((r) => {
        const host = r.players.get(r.hostId);
        return {
          code: r.code,
          mode: r.mode,
          mapId: r.mapId,
          players: r.players.size,
          playerCount: r.players.size,
          maxPlayers: MAX_PLAYERS_PER_ROOM,
          hostName: host?.name ?? 'Explorer',
          started: r.started,
        };
      });
    res.json({ rooms: publicList });
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    let pathname = '/';
    try {
      pathname = new URL(request.url || '/', 'http://localhost').pathname;
    } catch {
      pathname = '/';
    }
    if (pathname === '/ws/multiplayer') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (process.env.NODE_ENV === 'production') {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    const playerId = makePlayerId();
    wsToPlayerId.set(ws, playerId);
    wsToRoomCode.set(ws, null);
    wsToUniqueId.set(ws, null);

    sendJson(ws, { type: 'welcome', playerId });

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      // --- 1. Social Profile, Unique ID & AoE Presence Registration ---
      if (type === 'register_profile' || type === 'update_aoe_presence') {
        const rawUid = typeof msg.uniqueId === 'string' ? normalizeUniquePlayerId(msg.uniqueId) : '';
        if (!isValidUniquePlayerId(rawUid)) {
          return;
        }
        const prevUid = wsToUniqueId.get(ws);
        if (prevUid && prevUid !== rawUid) {
          onlinePresence.delete(prevUid);
        }
        wsToUniqueId.set(ws, rawUid);

        const prevPres = onlinePresence.get(rawUid);
        const username = sanitizeUsername(
          msg.username,
          prevPres?.username ?? socialUsers.get(rawUid)?.username ?? `Explorer_${rawUid.slice(-4)}`
        );
        const weaponId =
          typeof msg.weaponId === 'string' ? msg.weaponId : prevPres?.weaponId ?? 'pick_sword';
        const outfitId =
          typeof msg.outfitId === 'string' ? msg.outfitId : prevPres?.outfitId ?? 'miners_cloak';

        getOrCreateSocialUser(rawUid, username, weaponId, outfitId);
        scheduleSaveSocialStore();

        const statusRaw = String(msg.status || prevPres?.status || 'lobby');
        const status: PlayerActivity =
          statusRaw === 'playing' || statusRaw === 'in_room' ? statusRaw : 'lobby';
        const lat = Number.isFinite(Number(msg.lat)) ? Number(msg.lat) : prevPres?.lat ?? 28.614;
        const lng = Number.isFinite(Number(msg.lng)) ? Number(msg.lng) : prevPres?.lng ?? 77.209;
        const aoeEnabled =
          typeof msg.aoeEnabled === 'boolean' ? msg.aoeEnabled : prevPres?.aoeEnabled ?? true;
        const locationSource: 'gps' | 'beacon' =
          msg.locationSource === 'gps'
            ? 'gps'
            : msg.locationSource === 'beacon'
              ? 'beacon'
              : prevPres?.locationSource ?? 'beacon';
        const gpsOnly =
          typeof msg.gpsOnly === 'boolean' ? msg.gpsOnly : prevPres?.gpsOnly ?? false;
        const radiusKm = sanitizeRadiusKm(msg.radiusKm ?? prevPres?.radiusKm ?? 25);
        const mapId = typeof msg.mapId === 'string' ? msg.mapId : prevPres?.mapId ?? 'obsidian';
        const mode = typeof msg.mode === 'string' ? msg.mode : prevPres?.mode ?? 'solo';
        const realm = typeof msg.realm === 'string' ? msg.realm : prevPres?.realm ?? 'cavern';
        const sectorId =
          typeof msg.sectorId === 'string' ? msg.sectorId : prevPres?.sectorId ?? 'obsidian_ridge';

        const statusChangedToPlaying = prevPres?.status !== 'playing' && status === 'playing';
        const newlyOnline = !prevPres;
        const gpsJustLocked = prevPres?.locationSource !== 'gps' && locationSource === 'gps';

        onlinePresence.set(rawUid, {
          uniqueId: rawUid,
          ws,
          playerId,
          username,
          status,
          mapId,
          mode,
          realm,
          weaponId,
          outfitId,
          aoeEnabled,
          locationSource,
          gpsOnly,
          lat,
          lng,
          sectorId,
          radiusKm,
          lastNearbyIds: prevPres?.lastNearbyIds ?? new Set(),
          lastUpdatedAt: Date.now(),
        });

        broadcastPresenceAndAoeUpdates(rawUid, newlyOnline || statusChangedToPlaying || gpsJustLocked);
        return;
      }

      // --- 2. Friend Requests (by Username, Unique Player ID, OR Active Game Code) ---
      if (type === 'send_friend_request') {
        const selfUid = wsToUniqueId.get(ws);
        if (!selfUid) {
          sendJson(ws, { type: 'social_error', message: 'Profile not registered yet.' });
          return;
        }
        const selfUser = socialUsers.get(selfUid);
        if (!selfUser) return;

        const query = String(msg.query || '').trim();
        if (!query) {
          sendJson(ws, { type: 'social_error', message: 'Enter a username, Unique ID, or Game Code.' });
          return;
        }

        const lookupUsers = Array.from(socialUsers.values()).map((u) => ({
          uniqueId: u.uniqueId,
          username: u.username,
        }));
        const lookupRooms = Array.from(rooms.values()).map((r) => ({
          code: r.code,
          hostUniqueId: r.hostUniqueId,
        }));

        const resolved = resolvePlayerLookupQuery(query, lookupUsers, lookupRooms, selfUid);
        if (!resolved) {
          sendJson(ws, {
            type: 'social_error',
            message: `No player found for "${query}". Check their username, Unique ID (HF-XXXX-XXXX), or active Game Code.`,
          });
          return;
        }

        const targetUser = socialUsers.get(resolved.uniqueId);
        if (!targetUser) {
          sendJson(ws, { type: 'social_error', message: 'Target player profile not found.' });
          return;
        }

        if (selfUser.friendIds.includes(targetUser.uniqueId)) {
          sendJson(ws, {
            type: 'social_toast',
            message: `${targetUser.username} is already on your Friends List!`,
          });
          return;
        }

        // If target already sent us a friend request, auto-accept symmetrically!
        const reciprocalIdx = selfUser.incomingFriendRequests.findIndex(
          (r) => r.fromUniqueId === targetUser.uniqueId
        );
        if (reciprocalIdx >= 0) {
          selfUser.incomingFriendRequests.splice(reciprocalIdx, 1);
          if (!selfUser.friendIds.includes(targetUser.uniqueId)) {
            selfUser.friendIds.push(targetUser.uniqueId);
          }
          if (!targetUser.friendIds.includes(selfUser.uniqueId)) {
            targetUser.friendIds.push(selfUser.uniqueId);
          }
          scheduleSaveSocialStore();
          sendJson(ws, {
            type: 'social_toast',
            message: `You and ${targetUser.username} are now friends!`,
          });
          const targetOnline = onlinePresence.get(targetUser.uniqueId);
          if (targetOnline) {
            sendJson(targetOnline.ws, {
              type: 'social_toast',
              message: `${selfUser.username} accepted your friend request!`,
            });
          }
          pushSocialSync(selfUid);
          pushSocialSync(targetUser.uniqueId);
          return;
        }

        // Guard duplicate outgoing request
        const alreadyPending = targetUser.incomingFriendRequests.some(
          (r) => r.fromUniqueId === selfUid
        );
        if (alreadyPending) {
          sendJson(ws, {
            type: 'social_toast',
            message: `Friend request already pending for ${targetUser.username}.`,
          });
          return;
        }

        const reqRecord: StoredFriendRequest = {
          fromUniqueId: selfUid,
          fromUsername: selfUser.username,
          toUniqueId: targetUser.uniqueId,
          toUsername: targetUser.username,
          createdAt: Date.now(),
        };
        targetUser.incomingFriendRequests.unshift(reqRecord);
        if (targetUser.incomingFriendRequests.length > 40) {
          targetUser.incomingFriendRequests.length = 40;
        }
        scheduleSaveSocialStore();

        const viaLabel =
          resolved.matchedBy === 'gameCode'
            ? 'via Game Code'
            : resolved.matchedBy === 'uniqueId'
              ? 'via Unique ID'
              : 'via Username';
        sendJson(ws, {
          type: 'social_toast',
          message: `Friend request sent to ${targetUser.username} (${viaLabel})!`,
        });
        pushSocialSync(selfUid);

        const targetOnline = onlinePresence.get(targetUser.uniqueId);
        if (targetOnline) {
          sendJson(targetOnline.ws, {
            type: 'friend_request_received',
            request: reqRecord,
          });
          pushSocialSync(targetUser.uniqueId);
        }
        return;
      }

      if (type === 'respond_friend_request') {
        const selfUid = wsToUniqueId.get(ws);
        if (!selfUid) return;
        const selfUser = socialUsers.get(selfUid);
        if (!selfUser) return;
        const fromUid = normalizeUniquePlayerId(String(msg.fromUniqueId || ''));
        const accept = Boolean(msg.accept);

        const idx = selfUser.incomingFriendRequests.findIndex((r) => r.fromUniqueId === fromUid);
        if (idx < 0) return;
        selfUser.incomingFriendRequests.splice(idx, 1);

        const otherUser = socialUsers.get(fromUid);
        if (accept && otherUser) {
          if (!selfUser.friendIds.includes(fromUid)) selfUser.friendIds.push(fromUid);
          if (!otherUser.friendIds.includes(selfUid)) otherUser.friendIds.push(selfUid);
          sendJson(ws, {
            type: 'social_toast',
            message: `${otherUser.username} added to your Friends List!`,
          });
          const otherOnline = onlinePresence.get(fromUid);
          if (otherOnline) {
            sendJson(otherOnline.ws, {
              type: 'social_toast',
              message: `${selfUser.username} accepted your friend request!`,
            });
          }
        } else if (otherUser) {
          sendJson(ws, {
            type: 'social_toast',
            message: `Declined friend request from ${otherUser.username}.`,
          });
        }
        scheduleSaveSocialStore();
        pushSocialSync(selfUid);
        pushSocialSync(fromUid);
        return;
      }

      if (type === 'remove_friend') {
        const selfUid = wsToUniqueId.get(ws);
        if (!selfUid) return;
        const selfUser = socialUsers.get(selfUid);
        if (!selfUser) return;
        const targetUid = normalizeUniquePlayerId(String(msg.friendUniqueId || ''));
        selfUser.friendIds = selfUser.friendIds.filter((id) => id !== targetUid);
        const otherUser = socialUsers.get(targetUid);
        if (otherUser) {
          otherUser.friendIds = otherUser.friendIds.filter((id) => id !== selfUid);
        }
        scheduleSaveSocialStore();
        pushSocialSync(selfUid);
        pushSocialSync(targetUid);
        return;
      }

      // --- 3. Request-Based Co-Op / PvP Play Invites (strictly consent-based!) ---
      if (type === 'send_play_request') {
        pruneExpiredPlayRequests();
        const selfUid = wsToUniqueId.get(ws);
        if (!selfUid) return;
        const me = onlinePresence.get(selfUid);
        if (!me) return;

        const targetUid = normalizeUniquePlayerId(String(msg.targetUniqueId || ''));
        if (!isValidUniquePlayerId(targetUid) || targetUid === selfUid) return;

        const target = onlinePresence.get(targetUid);
        if (!target || target.ws.readyState !== WebSocket.OPEN) {
          sendJson(ws, { type: 'social_error', message: 'That player is currently offline.' });
          return;
        }

        const mode: RoomMode = msg.mode === 'pvp' ? 'pvp' : 'coop';
        const mapId = typeof msg.mapId === 'string' && msg.mapId.length > 0 ? msg.mapId : me.mapId;

        // Replace any previous pending request from same sender to same target (idempotent)
        for (const [reqId, existing] of pendingPlayRequests.entries()) {
          if (existing.fromUniqueId === selfUid && existing.toUniqueId === targetUid) {
            pendingPlayRequests.delete(reqId);
          }
        }

        const distanceKm =
          me.aoeEnabled && target.aoeEnabled
            ? computeHaversineKm(me.lat, me.lng, target.lat, target.lng)
            : null;

        const now = Date.now();
        const req: PendingPlayRequest = {
          id: makePlayRequestId(),
          fromUniqueId: selfUid,
          fromUsername: me.username,
          toUniqueId: targetUid,
          toUsername: target.username,
          mode,
          mapId,
          distanceKm,
          createdAt: now,
          expiresAt: now + PLAY_REQUEST_TTL_MS,
        };
        pendingPlayRequests.set(req.id, req);

        sendJson(target.ws, { type: 'play_request_received', request: req });
        sendJson(ws, {
          type: 'social_toast',
          message: `${mode === 'pvp' ? 'PvP Duel' : 'Co-Op'} play request sent to ${target.username}! Waiting for reply...`,
        });
        pushSocialSync(selfUid);
        pushSocialSync(targetUid);
        return;
      }

      if (type === 'respond_play_request') {
        pruneExpiredPlayRequests();
        const selfUid = wsToUniqueId.get(ws);
        if (!selfUid) return;
        const requestId = String(msg.requestId || '');
        const accept = Boolean(msg.accept);
        const req = pendingPlayRequests.get(requestId);
        if (!req || req.toUniqueId !== selfUid) {
          sendJson(ws, { type: 'social_error', message: 'Play request expired or already handled.' });
          pushSocialSync(selfUid);
          return;
        }
        pendingPlayRequests.delete(requestId);

        const sender = onlinePresence.get(req.fromUniqueId);
        const receiver = onlinePresence.get(req.toUniqueId);

        if (!accept) {
          if (sender && sender.ws.readyState === WebSocket.OPEN) {
            sendJson(sender.ws, {
              type: 'social_toast',
              message: `${req.toUsername} declined your play request.`,
            });
          }
          sendJson(ws, {
            type: 'social_toast',
            message: `Declined play request from ${req.fromUsername}.`,
          });
          pushSocialSync(req.fromUniqueId);
          pushSocialSync(req.toUniqueId);
          return;
        }

        if (!sender || sender.ws.readyState !== WebSocket.OPEN || !receiver) {
          sendJson(ws, {
            type: 'social_error',
            message: `${req.fromUsername} went offline before the match could start.`,
          });
          pushSocialSync(selfUid);
          return;
        }

        // Accepted! Authoritatively create a shared private room and launch both players together.
        cleanupPlayerFromRoom(sender.ws);
        cleanupPlayerFromRoom(receiver.ws);

        const code = generateRoomCode();
        const seed = Math.floor(1000 + Math.random() * 899999);
        const senderPlayer: ServerPlayer = {
          id: sender.playerId,
          uniqueId: sender.uniqueId,
          name: sanitizeName(sender.username),
          ws: sender.ws,
          weaponId: sender.weaponId,
          outfitId: sender.outfitId,
          spawnIndex: 0,
          x: 0,
          y: 0,
          aimAngle: 0,
          hp: 100,
          maxHp: 100,
          alive: true,
          kills: 0,
          deaths: 0,
          score: 0,
          attackPhase: 'idle',
          attackAngle: 0,
          overdriveActive: false,
          poisonActive: false,
          lastHitAt: 0,
          respawnAt: 0,
        };
        const receiverPlayer: ServerPlayer = {
          id: receiver.playerId,
          uniqueId: receiver.uniqueId,
          name: sanitizeName(receiver.username),
          ws: receiver.ws,
          weaponId: receiver.weaponId,
          outfitId: receiver.outfitId,
          spawnIndex: 1,
          x: 0,
          y: 0,
          aimAngle: 0,
          hp: 100,
          maxHp: 100,
          alive: true,
          kills: 0,
          deaths: 0,
          score: 0,
          attackPhase: 'idle',
          attackAngle: 0,
          overdriveActive: false,
          poisonActive: false,
          lastHitAt: 0,
          respawnAt: 0,
        };

        const room: GameRoom = {
          code,
          mode: req.mode,
          mapId: req.mapId,
          mapSeed: seed,
          hostId: sender.playerId,
          hostUniqueId: sender.uniqueId,
          started: true,
          winnerId: null,
          pvpTargetKills: PVP_TARGET_KILLS,
          players: new Map([
            [sender.playerId, senderPlayer],
            [receiver.playerId, receiverPlayer],
          ]),
          createdAt: Date.now(),
        };

        rooms.set(code, room);
        wsToRoomCode.set(sender.ws, code);
        wsToRoomCode.set(receiver.ws, code);
        sender.status = 'playing';
        sender.mapId = req.mapId;
        sender.mode = req.mode;
        receiver.status = 'playing';
        receiver.mapId = req.mapId;
        receiver.mode = req.mode;

        const serialized = serializeRoom(room);
        sendJson(sender.ws, {
          type: 'social_toast',
          message: `${receiver.username} accepted! Launching ${req.mode === 'pvp' ? 'PvP Duel' : 'Co-Op'}...`,
        });
        sendJson(sender.ws, { type: 'room_joined', playerId: sender.playerId, room: serialized });
        sendJson(receiver.ws, { type: 'room_joined', playerId: receiver.playerId, room: serialized });
        broadcastRoom(room, { type: 'match_start', room: serialized });

        pushSocialSync(req.fromUniqueId);
        pushSocialSync(req.toUniqueId);
        return;
      }

      // --- 4. Standard Multiplayer Room Flow ---
      if (type === 'create_room') {
        cleanupPlayerFromRoom(ws);
        const mode: RoomMode = msg.mode === 'pvp' ? 'pvp' : 'coop';
        const mapId = typeof msg.mapId === 'string' ? msg.mapId : 'obsidian';
        const code = generateRoomCode();
        const seed = Math.floor(1000 + Math.random() * 899999);
        const selfUid = wsToUniqueId.get(ws) ?? '';
        const player: ServerPlayer = {
          id: playerId,
          uniqueId: selfUid,
          name: sanitizeName(msg.playerName),
          ws,
          weaponId: typeof msg.weaponId === 'string' ? msg.weaponId : 'pick_sword',
          outfitId: typeof msg.outfitId === 'string' ? msg.outfitId : 'miners_cloak',
          spawnIndex: 0,
          x: 0,
          y: 0,
          aimAngle: 0,
          hp: 100,
          maxHp: 100,
          alive: true,
          kills: 0,
          deaths: 0,
          score: 0,
          attackPhase: 'idle',
          attackAngle: 0,
          overdriveActive: false,
          poisonActive: false,
          lastHitAt: 0,
          respawnAt: 0,
        };
        const room: GameRoom = {
          code,
          mode,
          mapId,
          mapSeed: seed,
          hostId: playerId,
          hostUniqueId: selfUid,
          started: false,
          winnerId: null,
          pvpTargetKills: PVP_TARGET_KILLS,
          players: new Map([[playerId, player]]),
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        wsToRoomCode.set(ws, code);
        if (selfUid) {
          const pres = onlinePresence.get(selfUid);
          if (pres) {
            pres.status = 'in_room';
            pres.mapId = mapId;
            pres.mode = mode;
            broadcastPresenceAndAoeUpdates(selfUid, false);
          }
        }
        sendJson(ws, { type: 'room_joined', playerId, room: serializeRoom(room) });
        return;
      }

      if (type === 'join_room') {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room_error', message: `Room "${code}" not found.` });
          return;
        }
        if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
          sendJson(ws, { type: 'room_error', message: 'Room is full (4/4 players).' });
          return;
        }
        cleanupPlayerFromRoom(ws);
        const spawnIndex = assignNextSpawnIndex(room);
        const selfUid = wsToUniqueId.get(ws) ?? '';
        const player: ServerPlayer = {
          id: playerId,
          uniqueId: selfUid,
          name: sanitizeName(msg.playerName),
          ws,
          weaponId: typeof msg.weaponId === 'string' ? msg.weaponId : 'pick_sword',
          outfitId: typeof msg.outfitId === 'string' ? msg.outfitId : 'miners_cloak',
          spawnIndex,
          x: 0,
          y: 0,
          aimAngle: 0,
          hp: 100,
          maxHp: 100,
          alive: true,
          kills: 0,
          deaths: 0,
          score: 0,
          attackPhase: 'idle',
          attackAngle: 0,
          overdriveActive: false,
          poisonActive: false,
          lastHitAt: 0,
          respawnAt: 0,
        };
        room.players.set(playerId, player);
        wsToRoomCode.set(ws, code);
        const serialized = serializeRoom(room);
        sendJson(ws, { type: 'room_joined', playerId, room: serialized });
        broadcastRoom(room, { type: 'room_state', room: serialized }, playerId);
        if (room.started && !room.winnerId) {
          sendJson(ws, {
            type: 'match_start',
            room: serialized,
          });
        }
        if (selfUid) {
          const pres = onlinePresence.get(selfUid);
          if (pres) {
            pres.status = room.started ? 'playing' : 'in_room';
            pres.mapId = room.mapId;
            pres.mode = room.mode;
            broadcastPresenceAndAoeUpdates(selfUid, false);
          }
        }
        return;
      }

      if (type === 'leave_room') {
        cleanupPlayerFromRoom(ws);
        const selfUid = wsToUniqueId.get(ws);
        if (selfUid) {
          const pres = onlinePresence.get(selfUid);
          if (pres) {
            pres.status = 'lobby';
            broadcastPresenceAndAoeUpdates(selfUid, false);
          }
        }
        return;
      }

      const currentRoomCode = wsToRoomCode.get(ws) ?? null;
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const self = room.players.get(playerId);
      if (!self) return;

      if (type === 'update_room_config' && room.hostId === playerId && !room.started) {
        if (msg.mode === 'coop' || msg.mode === 'pvp') {
          room.mode = msg.mode;
        }
        if (typeof msg.mapId === 'string' && msg.mapId.length > 0) {
          room.mapId = msg.mapId;
        }
        broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
        return;
      }

      if (type === 'start_match' && room.hostId === playerId) {
        room.started = true;
        room.winnerId = null;
        room.mapSeed = Math.floor(1000 + Math.random() * 899999);
        for (const p of room.players.values()) {
          p.kills = 0;
          p.deaths = 0;
          p.score = 0;
          p.alive = true;
          p.hp = p.maxHp;
          p.respawnAt = 0;
          if (p.uniqueId) {
            const pres = onlinePresence.get(p.uniqueId);
            if (pres) {
              pres.status = 'playing';
              pres.mapId = room.mapId;
              pres.mode = room.mode;
            }
          }
        }
        broadcastRoom(room, { type: 'match_start', room: serializeRoom(room) });
        return;
      }

      if (type === 'player_state') {
        self.x = Number(msg.x) || 0;
        self.y = Number(msg.y) || 0;
        self.aimAngle = Number(msg.aimAngle) || 0;
        if (room.mode === 'coop') {
          self.hp = Math.max(0, Number(msg.hp) || 0);
          self.maxHp = Math.max(50, Number(msg.maxHp) || 100);
          self.alive = msg.alive !== false;
          self.kills = Math.max(0, Number(msg.kills) || 0);
          self.score = Math.max(0, Number(msg.score) || 0);
        } else {
          const incomingMax = Math.max(80, Math.min(500, Number(msg.maxHp) || 100));
          if (incomingMax !== self.maxHp) {
            self.maxHp = incomingMax;
            self.hp = Math.min(self.maxHp, self.hp);
          }
        }
        if (typeof msg.weaponId === 'string') self.weaponId = msg.weaponId;
        if (typeof msg.outfitId === 'string') self.outfitId = msg.outfitId;
        self.attackPhase = typeof msg.attackPhase === 'string' ? msg.attackPhase : 'idle';
        self.attackAngle = Number(msg.attackAngle) || 0;
        self.overdriveActive = Boolean(msg.overdriveActive);
        self.poisonActive = Boolean(msg.poisonActive);

        broadcastRoom(
          room,
          {
            type: 'peer_state',
            player: {
              id: self.id,
              name: self.name,
              weaponId: self.weaponId,
              outfitId: self.outfitId,
              spawnIndex: self.spawnIndex,
              x: self.x,
              y: self.y,
              aimAngle: self.aimAngle,
              hp: self.hp,
              maxHp: self.maxHp,
              alive: self.alive,
              kills: self.kills,
              deaths: self.deaths,
              score: self.score,
              attackPhase: self.attackPhase,
              attackAngle: self.attackAngle,
              overdriveActive: self.overdriveActive,
              poisonActive: self.poisonActive,
            },
          },
          playerId
        );
        return;
      }

      if (type === 'player_attack' && room.started && !room.winnerId) {
        const ax = Number(msg.x) || self.x;
        const ay = Number(msg.y) || self.y;
        const angle = Number(msg.angle) || self.aimAngle;
        const range = Math.max(40, Math.min(140, Number(msg.range) || 72));
        const halfArc = Math.max(0.4, Math.min(2.2, Number(msg.halfArc) || 1.35));
        const rawDamage = Math.max(10, Math.min(220, Number(msg.damage) || 34));
        const poison = Boolean(msg.poison);
        const slashColor = typeof msg.slashColor === 'string' ? msg.slashColor : '#fde047';

        broadcastRoom(
          room,
          {
            type: 'peer_attack',
            attackerId: self.id,
            x: ax,
            y: ay,
            angle,
            range,
            halfArc,
            slashColor,
          },
          playerId
        );

        // Server-authoritative PvP combat hit check
        if (room.mode === 'pvp' && self.alive) {
          const now = Date.now();
          for (const target of room.players.values()) {
            if (target.id === self.id || !target.alive) continue;
            if (now - target.lastHitAt < 260) continue;
            const dx = target.x - ax;
            const dy = target.y - ay;
            const dist = Math.hypot(dx, dy);
            if (dist > range + 18) continue;
            const angToTarget = Math.atan2(dy, dx);
            const diff = Math.abs(normalizeAngle(angToTarget - angle));
            if (dist > 28 && diff > halfArc + 0.35) continue;

            target.lastHitAt = now;
            const dmg = Math.round(rawDamage * 0.72);
            target.hp = Math.max(0, target.hp - dmg);
            const killed = target.hp <= 0;

            if (killed) {
              target.alive = false;
              target.deaths += 1;
              self.kills += 1;
              self.score += 250;
              target.respawnAt = now + 2600;
              if (self.kills >= room.pvpTargetKills) {
                room.winnerId = self.id;
              }
            }

            broadcastRoom(room, {
              type: 'pvp_hit',
              attackerId: self.id,
              attackerName: self.name,
              targetId: target.id,
              targetName: target.name,
              damage: dmg,
              targetHp: target.hp,
              targetMaxHp: target.maxHp,
              poison,
              killed,
              knockX: dist > 1 ? dx / dist : Math.cos(angle),
              knockY: dist > 1 ? dy / dist : Math.sin(angle),
              attackerKills: self.kills,
              winnerId: room.winnerId,
              winnerName: room.winnerId === self.id ? self.name : null,
            });

            if (killed && !room.winnerId) {
              setTimeout(() => {
                const liveRoom = rooms.get(room.code);
                if (!liveRoom || liveRoom.winnerId) return;
                const respTarget = liveRoom.players.get(target.id);
                if (!respTarget) return;
                respTarget.alive = true;
                respTarget.hp = respTarget.maxHp;
                broadcastRoom(liveRoom, {
                  type: 'pvp_respawn',
                  playerId: respTarget.id,
                  hp: respTarget.hp,
                  maxHp: respTarget.maxHp,
                  spawnIndex: Math.floor(Math.random() * 4),
                });
              }, 2600);
            }
          }
        }
        return;
      }

      if (type === 'coop_event' && room.mode === 'coop') {
        broadcastRoom(
          room,
          {
            type: 'coop_event',
            senderId: self.id,
            senderName: self.name,
            event: msg.event,
          },
          playerId
        );
      }
    });

    ws.on('close', () => {
      cleanupPlayerFromRoom(ws);
      const selfUid = wsToUniqueId.get(ws);
      wsToPlayerId.delete(ws);
      wsToRoomCode.delete(ws);
      wsToUniqueId.delete(ws);
      if (selfUid) {
        const active = onlinePresence.get(selfUid);
        if (active && active.ws === ws) {
          onlinePresence.delete(selfUid);
          broadcastPresenceAndAoeUpdates(selfUid, false);
        }
      }
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : true,
        ws: { server },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Hollowflame server running on http://localhost:${PORT}`);
  });
}

void startServer();
