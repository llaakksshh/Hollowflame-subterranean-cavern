import type {
  BountyQuest,
  FriendRequestSummary,
  GameMode,
  GameRealm,
  MapId,
  MultiplayerRoomState,
  NearbyPlayerSummary,
  OutfitId,
  PlayerActivityStatus,
  PlayRequestSummary,
  SocialStateSnapshot,
  WeaponId,
} from './types';

export interface PvpHitEvent {
  attackerId: string;
  attackerName: string;
  targetId: string;
  targetName: string;
  damage: number;
  targetHp: number;
  targetMaxHp: number;
  poison: boolean;
  killed: boolean;
  knockX: number;
  knockY: number;
  attackerKills: number;
  winnerId: string | null;
  winnerName: string | null;
}

export interface PeerAttackEvent {
  attackerId: string;
  x: number;
  y: number;
  angle: number;
  range: number;
  halfArc: number;
  slashColor: string;
}

export interface PvpRespawnEvent {
  playerId: string;
  hp: number;
  maxHp: number;
  spawnIndex: number;
}

export interface AoeAlertEvent {
  reason: 'entered' | 'playing';
  player: NearbyPlayerSummary;
}

export interface SocialProfileSyncPayload {
  uniqueId: string;
  username: string;
  weaponId: WeaponId;
  outfitId: OutfitId;
  status: Exclude<PlayerActivityStatus, 'offline'>;
  mapId: MapId;
  mode: GameMode;
  realm: GameRealm;
  aoeEnabled: boolean;
  locationSource: 'gps' | 'beacon';
  gpsOnly: boolean;
  lat: number;
  lng: number;
  sectorId: string;
  radiusKm: number;
}

export interface MultiplayerCallbacks {
  onConnectionChange: (connected: boolean) => void;
  onRoomUpdate: (room: MultiplayerRoomState | null, selfId: string) => void;
  onMatchStart: (room: MultiplayerRoomState, selfId: string) => void;
  onPeerState: (player: MultiplayerRoomState['players'][number]) => void;
  onPeerAttack: (event: PeerAttackEvent) => void;
  onPvpHit: (event: PvpHitEvent) => void;
  onPvpRespawn: (event: PvpRespawnEvent) => void;
  onCoopEvent: (senderName: string, event: Record<string, unknown>) => void;
  onError: (message: string) => void;
  onSocialSync?: (social: SocialStateSnapshot) => void;
  onAoeAlert?: (alert: AoeAlertEvent) => void;
  onFriendRequestReceived?: (request: FriendRequestSummary) => void;
  onPlayRequestReceived?: (request: PlayRequestSummary) => void;
  onSocialToast?: (message: string) => void;
  onSocialError?: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private selfId = '';
  private room: MultiplayerRoomState | null = null;
  private callbacks: MultiplayerCallbacks;
  private lastStateSentAt = 0;
  private lastProfilePayload: SocialProfileSyncPayload | null = null;
  private reconnectTimer: number | null = null;
  private manuallyClosed = false;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public getSelfId(): string {
    return this.selfId;
  }

  public getRoom(): MultiplayerRoomState | null {
    return this.room;
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public connect(): Promise<void> {
    this.manuallyClosed = false;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return new Promise((resolve, reject) => {
        const current = this.ws!;
        current.addEventListener('open', () => resolve(), { once: true });
        current.addEventListener('error', () => reject(new Error('Connection failed')), {
          once: true,
        });
      });
    }

    return new Promise((resolve, reject) => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws/multiplayer`;
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        this.callbacks.onConnectionChange(true);
        if (this.lastProfilePayload) {
          this.send({ type: 'register_profile', ...this.lastProfilePayload });
        }
        resolve();
      };

      socket.onerror = () => {
        this.callbacks.onConnectionChange(false);
        this.callbacks.onError('Could not connect to multiplayer server.');
        reject(new Error('WebSocket error'));
      };

      socket.onclose = () => {
        this.callbacks.onConnectionChange(false);
        if (this.ws === socket) {
          this.ws = null;
        }
        if (!this.manuallyClosed && typeof window !== 'undefined') {
          if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.manuallyClosed) {
              void this.connect().catch(() => {});
            }
          }, 2600);
        }
      };

      socket.onmessage = (evt) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(msg.type || '');
        if (type === 'welcome' && typeof msg.playerId === 'string') {
          this.selfId = msg.playerId;
        } else if (type === 'room_joined') {
          if (typeof msg.playerId === 'string') this.selfId = msg.playerId;
          this.room = msg.room as MultiplayerRoomState;
          this.callbacks.onRoomUpdate(this.room, this.selfId);
        } else if (type === 'room_state') {
          this.room = msg.room as MultiplayerRoomState;
          this.callbacks.onRoomUpdate(this.room, this.selfId);
        } else if (type === 'match_start') {
          this.room = msg.room as MultiplayerRoomState;
          this.callbacks.onMatchStart(this.room, this.selfId);
        } else if (type === 'peer_state') {
          this.callbacks.onPeerState(
            msg.player as MultiplayerRoomState['players'][number]
          );
        } else if (type === 'peer_attack') {
          this.callbacks.onPeerAttack(msg as unknown as PeerAttackEvent);
        } else if (type === 'pvp_hit') {
          this.callbacks.onPvpHit(msg as unknown as PvpHitEvent);
        } else if (type === 'pvp_respawn') {
          this.callbacks.onPvpRespawn(msg as unknown as PvpRespawnEvent);
        } else if (type === 'coop_event') {
          this.callbacks.onCoopEvent(
            String(msg.senderName || 'Ally'),
            (msg.event as Record<string, unknown>) || {}
          );
        } else if (type === 'room_error') {
          this.callbacks.onError(String(msg.message || 'Multiplayer error'));
        } else if (type === 'social_sync' && msg.social) {
          this.callbacks.onSocialSync?.(msg.social as SocialStateSnapshot);
        } else if (type === 'aoe_alert' && msg.player) {
          this.callbacks.onAoeAlert?.({
            reason: msg.reason === 'playing' ? 'playing' : 'entered',
            player: msg.player as NearbyPlayerSummary,
          });
        } else if (type === 'friend_request_received' && msg.request) {
          this.callbacks.onFriendRequestReceived?.(msg.request as FriendRequestSummary);
        } else if (type === 'play_request_received' && msg.request) {
          this.callbacks.onPlayRequestReceived?.(msg.request as PlayRequestSummary);
        } else if (type === 'social_toast' && typeof msg.message === 'string') {
          this.callbacks.onSocialToast?.(msg.message);
        } else if (type === 'social_error' && typeof msg.message === 'string') {
          this.callbacks.onSocialError?.(msg.message);
        }
      };
    });
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public syncSocialProfile(payload: SocialProfileSyncPayload): void {
    this.lastProfilePayload = payload;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({ type: 'update_aoe_presence', ...payload });
    } else {
      void this.connect().catch(() => {});
    }
  }

  public async sendFriendRequest(query: string): Promise<void> {
    await this.connect();
    this.send({ type: 'send_friend_request', query });
  }

  public async respondFriendRequest(fromUniqueId: string, accept: boolean): Promise<void> {
    await this.connect();
    this.send({ type: 'respond_friend_request', fromUniqueId, accept });
  }

  public async removeFriend(friendUniqueId: string): Promise<void> {
    await this.connect();
    this.send({ type: 'remove_friend', friendUniqueId });
  }

  public async sendPlayRequest(params: {
    targetUniqueId: string;
    mode: 'coop' | 'pvp';
    mapId: MapId;
  }): Promise<void> {
    await this.connect();
    this.send({ type: 'send_play_request', ...params });
  }

  public async respondPlayRequest(requestId: string, accept: boolean): Promise<void> {
    await this.connect();
    this.send({ type: 'respond_play_request', requestId, accept });
  }

  public async createRoom(params: {
    mode: 'coop' | 'pvp';
    mapId: MapId;
    playerName: string;
    weaponId: WeaponId;
    outfitId: OutfitId;
  }): Promise<void> {
    await this.connect();
    this.send({ type: 'create_room', ...params });
  }

  public async joinRoom(params: {
    code: string;
    playerName: string;
    weaponId: WeaponId;
    outfitId: OutfitId;
  }): Promise<void> {
    await this.connect();
    this.send({ type: 'join_room', ...params });
  }

  public updateRoomConfig(mode: 'coop' | 'pvp', mapId: MapId): void {
    this.send({ type: 'update_room_config', mode, mapId });
  }

  public startMatch(): void {
    this.send({ type: 'start_match' });
  }

  public leaveRoom(): void {
    this.send({ type: 'leave_room' });
    this.room = null;
    this.callbacks.onRoomUpdate(null, this.selfId);
  }

  public sendPlayerState(state: {
    x: number;
    y: number;
    aimAngle: number;
    hp: number;
    maxHp: number;
    alive: boolean;
    kills: number;
    score: number;
    weaponId: WeaponId;
    outfitId: OutfitId;
    attackPhase: string;
    attackAngle: number;
    overdriveActive: boolean;
    poisonActive: boolean;
  }): void {
    const now = performance.now();
    if (now - this.lastStateSentAt < 45) return; // ~22Hz sync
    this.lastStateSentAt = now;
    this.send({ type: 'player_state', ...state });
  }

  public sendPlayerAttack(attack: {
    x: number;
    y: number;
    angle: number;
    range: number;
    halfArc: number;
    damage: number;
    poison: boolean;
    slashColor: string;
  }): void {
    this.send({ type: 'player_attack', ...attack });
  }

  public sendCoopEvent(event: Record<string, unknown>): void {
    this.send({ type: 'coop_event', event });
  }

  public disconnect(): void {
    this.manuallyClosed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.room = null;
  }
}

export const DEFAULT_BOUNTIES: BountyQuest[] = [
  {
    id: 'bounty_slay_20',
    title: 'Slay 20 Cavern Mobs',
    kind: 'kills',
    target: 20,
    progress: 0,
    rewardCoins: 120,
    claimed: false,
  },
  {
    id: 'bounty_potions_4',
    title: 'Drink 4 Power Potions',
    kind: 'potions',
    target: 4,
    progress: 0,
    rewardCoins: 150,
    claimed: false,
  },
  {
    id: 'bounty_overdrive_1',
    title: 'Unleash Hollowflame Overdrive',
    kind: 'overdrive',
    target: 1,
    progress: 0,
    rewardCoins: 180,
    claimed: false,
  },
];
