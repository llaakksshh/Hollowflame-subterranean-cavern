import { GameAudio } from './audio';
import {
  CAVERN_OUTFITS,
  CAVERN_WEAPONS,
  createDefaultInventory,
  CYBER_OUTFITS,
  CYBER_WEAPONS,
  equipOutfit,
  equipWeapon,
  getGrenadeDef,
  getMapDef,
  getOutfitDef,
  getWeaponDef,
  POTION_DEFS,
  purchaseGrenade,
  purchaseOutfit,
  purchaseWeapon,
  START_BOOST_DEFS,
} from './catalog';
import type { PeerAttackEvent, PvpHitEvent, PvpRespawnEvent } from './multiplayer';
import { detectMobilePlatform, resolveTargetDpr } from './platform';
import {
  computeImpactJuice,
  formatTintedShadow,
  getBiomeLightingPalette,
  stepCameraWithLookAhead,
  stepPhysicsVelocity,
  stepShellCasing,
  stepSpringScale,
} from './gameFeel';
import { createFilmGrainTile, createProceduralTerrainGrainTile } from './textures';
import {
  advanceOverdriveOnKill,
  applyDamageToPlayer,
  applyPickupToPlayer,
  applyPotionEffect,
  COIN_DROP_LIFETIME,
  COIN_GOLD_VALUE,
  combineMoveInput,
  computeDepthLevel,
  computeEnemyCap,
  computeGrenadeAoEDamage,
  computeGrenadeArcHeight,
  computeLanternRadius,
  computeViewportZoom,
  createEmptyPotionBuffs,
  createRng,
  CRYSTAL_SCORE_VALUE,
  generateCaveMap,
  generatePvpArenaMap,
  getComboCallout,
  getOverdriveThreshold,
  getSplatterKindForEnemy,
  getStartBoostModifiers,
  hasLineOfSight,
  isPointInAttackArc,
  isWallTile,
  moveWithCollision,
  pickEnemyKindForMap,
  pickRandomPotionKind,
  PLAYER_MAX_FUEL,
  PLAYER_RADIUS,
  POTION_SCORE_VALUE,
  scaleEnemyStatsForMap,
  START_BOOST_DURATION,
  START_BOOST_OFFER_WINDOW,
  stepFuel,
  TILE_SIZE,
  WORLD_COLS,
  WORLD_ROWS,
} from './rules';
import type {
  CaveMap,
  EnemyEntity,
  EnemyKind,
  EnemyProjectile,
  FloatingText,
  FloorSplatter,
  GameMode,
  GamePhase,
  GameRealm,
  GrenadeEntity,
  GrenadeId,
  HudSnapshot,
  KillBurstEffect,
  KillEffectKind,
  MapId,
  MultiplayerRoomState,
  OutfitDef,
  OutfitId,
  Particle,
  PickupEntity,
  PickupKind,
  PlayerInventory,
  PlayerProjectile,
  PlayerState,
  PotionKind,
  RemotePlayerState,
  RoomPlayerSummary,
  ShellCasing,
  ShockwaveEffect,
  SlashArcEffect,
  SplatterKind,
  StartBoostKind,
  WeaponDef,
  WeaponId,
} from './types';

const MAX_PARTICLES = 320;
const MAX_SPLATTERS = 84;
const MAX_CASINGS = 48;
const MAX_PROJECTILES = 36;
const MAX_PLAYER_PROJECTILES = 48;
const MAX_GRENADES = 12;
const MAX_KILL_BURSTS = 24;
const MAX_SHOCKWAVES = 20;
const MAX_FLOAT_TEXTS = 28;
const MAX_ATTACK_TOKENS = 4;
const STORAGE_INVENTORY_KEY = 'hollowflame_inventory_v1';
const STORAGE_BEST_KEY = 'hollowflame_best_score';

export interface RunProgressDelta {
  kills?: number;
  christmasKills?: number;
  coins?: number;
  potions?: number;
  overdrive?: number;
}

export interface EngineCallbacks {
  onHudChange: (snapshot: HudSnapshot) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onToggleShop?: () => void;
  onFrameBars?: (hpRatio: number, ghostHpRatio: number, fuelRatio: number) => void;
  onInventoryMutation?: (inventory: PlayerInventory, bestScore: number) => void;
  onRunProgress?: (delta: RunProgressDelta) => void;
  onLocalStateSync?: (state: {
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
  }) => void;
  onLocalAttackSync?: (attack: {
    x: number;
    y: number;
    angle: number;
    range: number;
    halfArc: number;
    damage: number;
    poison: boolean;
    slashColor: string;
  }) => void;
}

export class CavernGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private terrainCanvas: HTMLCanvasElement;
  private terrainCtx: CanvasRenderingContext2D;

  private audio = new GameAudio();
  private callbacks: EngineCallbacks;

  private phase: GamePhase = 'title';
  private realm: GameRealm = 'cavern';
  private mode: GameMode = 'solo';
  private shopOpen = false;
  private lowPowerMode = false;
  private selectedMap: MapId = 'obsidian';
  private grenadeKey = 'KeyG';
  private lastKillEffect: KillEffectKind | null = null;
  private inventory: PlayerInventory = createDefaultInventory();

  private map!: CaveMap;
  private player!: PlayerState;
  private enemies: EnemyEntity[] = [];
  private pickups: PickupEntity[] = [];
  private remotePlayers = new Map<string, RemotePlayerState>();

  private roomCode: string | null = null;
  private selfNetId = '';
  private selfSpawnIndex = 0;
  private pvpKills = 0;
  private pvpDeaths = 0;
  private pvpTargetKills = 5;
  private pvpWinnerName: string | null = null;
  private pvpRespawnTimer = 0;
  private pvpPoisonTicks = 0;
  private pvpPoisonAccum = 0;

  private particles: Particle[] = [];
  private particleCursor = 0;

  private splatters: FloorSplatter[] = [];
  private splatterCursor = 0;

  private casings: ShellCasing[] = [];
  private casingCursor = 0;

  private filmGrainTile: HTMLCanvasElement | null = null;

  private projectiles: EnemyProjectile[] = [];
  private projectileCursor = 0;

  private playerProjectiles: PlayerProjectile[] = [];
  private playerProjectileCursor = 0;

  private grenades: GrenadeEntity[] = [];
  private grenadeCursor = 0;

  private killBursts: KillBurstEffect[] = [];
  private killBurstCursor = 0;

  private shockwaves: ShockwaveEffect[] = [];
  private shockwaveCursor = 0;

  private floatTexts: FloatingText[] = [];
  private floatTextCursor = 0;

  private slashEffect: SlashArcEffect = {
    active: false,
    x: 0,
    y: 0,
    angle: 0,
    sign: 1,
    progress: 0,
    duration: 0.18,
    range: 66,
    halfArc: Math.PI * 0.44,
    color: 'rgba(253, 224, 71, 0.9)',
  };

  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchAttackHeld = false;
  private touchAttackAutoRepeat = true;

  private viewWidth = 1280;
  private viewHeight = 720;
  private dpr = 1;

  private camX = 0;
  private camY = 0;
  private camLookX = 0;
  private camLookY = 0;
  private trauma = 0;
  private hitstopTimer = 0;
  private deathDelayTimer = 0;
  private pendingGameOver = false;

  private simTime = 0;
  private elapsedRunSeconds = 0;
  private spawnTimer = 0;
  private pickupRefreshTimer = 0;
  private nextEntityId = 1;
  private mapSeed = 4219;
  private bestScore = 0;
  private ghostHp = 100;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudSyncAccum = 0;
  private lastEmittedSig = '';
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
    this.callbacks = callbacks;

    this.terrainCanvas = document.createElement('canvas');
    const tCtx = this.terrainCanvas.getContext('2d');
    if (!tCtx) throw new Error('Could not initialize terrain cache context');
    this.terrainCtx = tCtx;

    // Pre-allocate zero-GC ring buffers
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        life: 0,
        maxLife: 1,
        color: '#ffd166',
        glow: true,
        drag: 0.94,
      });
    }
    for (let i = 0; i < MAX_SPLATTERS; i++) {
      this.splatters.push({
        active: false,
        kind: 'blood',
        x: 0,
        y: 0,
        radius: 16,
        rotation: 0,
        seed: 0,
        alpha: 0.9,
        age: 0,
        maxAge: 26,
      });
    }
    for (let i = 0; i < MAX_CASINGS; i++) {
      this.casings.push({
        active: false,
        kind: 'brass',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rotation: 0,
        vRot: 0,
        age: 0,
        maxAge: 4.5,
        alpha: 0.9,
        color: '#eab308',
      });
    }
    this.filmGrainTile = createFilmGrainTile();
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this.projectiles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 5,
        damage: 14,
        life: 0,
        color: '#fb7185',
      });
    }
    for (let i = 0; i < MAX_PLAYER_PROJECTILES; i++) {
      this.playerProjectiles.push({
        active: false,
        x: 0,
        y: 0,
        prevX: 0,
        prevY: 0,
        vx: 0,
        vy: 0,
        radius: 4.5,
        damage: 40,
        life: 0,
        color: '#22d3ee',
        coreColor: '#f5efe2',
        piercing: false,
        killEffect: 'electric_zap',
        applyPoison: false,
        applyFrost: false,
        applyShock: false,
        hitIds: new Set<number>(),
      });
    }
    for (let i = 0; i < MAX_GRENADES; i++) {
      this.grenades.push({
        active: false,
        grenadeId: 'frag_grenade',
        x: 0,
        y: 0,
        startX: 0,
        startY: 0,
        vx: 0,
        vy: 0,
        elapsed: 0,
        fuseTime: 0.72,
        blastRadius: 128,
        damage: 165,
        primaryColor: '#22d3ee',
        glowColor: '#67e8f9',
        killEffect: 'plasma_explosion',
        empStun: false,
        burnDot: false,
      });
    }
    for (let i = 0; i < MAX_KILL_BURSTS; i++) {
      this.killBursts.push({
        active: false,
        kind: 'forge_sparks',
        x: 0,
        y: 0,
        age: 0,
        duration: 0.55,
        seed: 0,
        angle: 0,
      });
    }
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      this.shockwaves.push({
        active: false,
        x: 0,
        y: 0,
        radius: 0,
        maxRadius: 48,
        alpha: 0,
        color: '#f59e0b',
      });
    }
    for (let i = 0; i < MAX_FLOAT_TEXTS; i++) {
      this.floatTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -24,
        text: '',
        color: '#fff',
        life: 0,
        maxLife: 0.8,
      });
    }

    this.loadPersistentState();
    this.initWorld(4219);
    this.attachListeners();
    this.handleResize();
    this.emitHud(true);
  }

  private loadPersistentState(): void {
    try {
      const savedBest = window.localStorage.getItem(STORAGE_BEST_KEY);
      if (savedBest) this.bestScore = Math.max(0, parseInt(savedBest, 10) || 0);

      const rawInv = window.localStorage.getItem(STORAGE_INVENTORY_KEY);
      if (rawInv) {
        const parsed = JSON.parse(rawInv) as Partial<PlayerInventory>;
        const defaults = createDefaultInventory();
        const ownedWeapons = Array.from(
          new Set<WeaponId>([
            ...(Array.isArray(parsed.ownedWeapons) && parsed.ownedWeapons.length > 0
              ? parsed.ownedWeapons
              : defaults.ownedWeapons),
            'pick_sword',
            'pulse_pistol',
          ])
        );
        const ownedOutfits = Array.from(
          new Set<OutfitId>([
            ...(Array.isArray(parsed.ownedOutfits) && parsed.ownedOutfits.length > 0
              ? parsed.ownedOutfits
              : defaults.ownedOutfits),
            'miners_cloak',
            'cyber_recon',
          ])
        );
        const ownedGrenades = Array.from(
          new Set<GrenadeId>([
            ...(Array.isArray(parsed.ownedGrenades) && parsed.ownedGrenades.length > 0
              ? parsed.ownedGrenades
              : defaults.ownedGrenades),
            'frag_grenade',
          ])
        );
        this.inventory = {
          coins:
            typeof parsed.coins === 'number' && parsed.coins >= 0
              ? Math.floor(parsed.coins)
              : defaults.coins,
          ownedWeapons,
          ownedOutfits,
          equippedWeapon:
            parsed.equippedWeapon && ownedWeapons.includes(parsed.equippedWeapon)
              ? parsed.equippedWeapon
              : defaults.equippedWeapon,
          equippedOutfit:
            parsed.equippedOutfit && ownedOutfits.includes(parsed.equippedOutfit)
              ? parsed.equippedOutfit
              : defaults.equippedOutfit,
          ownedGrenades,
          equippedGrenade:
            parsed.equippedGrenade && ownedGrenades.includes(parsed.equippedGrenade)
              ? parsed.equippedGrenade
              : defaults.equippedGrenade,
          totalKills:
            typeof parsed.totalKills === 'number' && parsed.totalKills >= 0
              ? Math.floor(parsed.totalKills)
              : 0,
          pvpWins:
            typeof parsed.pvpWins === 'number' && parsed.pvpWins >= 0
              ? Math.floor(parsed.pvpWins)
              : 0,
          dailyStreak:
            typeof parsed.dailyStreak === 'number' && parsed.dailyStreak >= 0
              ? Math.floor(parsed.dailyStreak)
              : 0,
          lastDailyClaim: typeof parsed.lastDailyClaim === 'string' ? parsed.lastDailyClaim : '',
        };
      }
    } catch {
      // Ignore storage access failures
    }
  }

  private saveInventory(notifyCloud = true): void {
    try {
      window.localStorage.setItem(STORAGE_INVENTORY_KEY, JSON.stringify(this.inventory));
    } catch {
      // Ignore storage failures
    }
    if (notifyCloud) {
      this.callbacks.onInventoryMutation?.({ ...this.inventory }, this.bestScore);
    }
  }

  public getInventory(): PlayerInventory {
    return {
      ...this.inventory,
      ownedWeapons: [...this.inventory.ownedWeapons],
      ownedOutfits: [...this.inventory.ownedOutfits],
      ownedGrenades: [...this.inventory.ownedGrenades],
    };
  }

  public getBestScore(): number {
    return Math.round(this.bestScore);
  }

  public hydrateCloudProgress(cloud: {
    coins: number;
    bestScore: number;
    totalKills: number;
    pvpWins: number;
    dailyStreak: number;
    lastDailyClaim: string;
    equippedWeapon: WeaponId;
    equippedOutfit: OutfitId;
    ownedWeapons: WeaponId[];
    ownedOutfits: OutfitId[];
  }): void {
    const mergedWeapons = Array.from(
      new Set<WeaponId>([
        ...this.inventory.ownedWeapons,
        ...cloud.ownedWeapons,
        'pick_sword',
        'pulse_pistol',
      ])
    );
    const mergedOutfits = Array.from(
      new Set<OutfitId>([
        ...this.inventory.ownedOutfits,
        ...cloud.ownedOutfits,
        'miners_cloak',
        'cyber_recon',
      ])
    );
    this.inventory = {
      coins: Math.max(this.inventory.coins, cloud.coins),
      ownedWeapons: mergedWeapons,
      ownedOutfits: mergedOutfits,
      equippedWeapon: mergedWeapons.includes(cloud.equippedWeapon)
        ? cloud.equippedWeapon
        : this.inventory.equippedWeapon,
      equippedOutfit: mergedOutfits.includes(cloud.equippedOutfit)
        ? cloud.equippedOutfit
        : this.inventory.equippedOutfit,
      ownedGrenades:
        this.inventory.ownedGrenades.length > 0
          ? this.inventory.ownedGrenades
          : ['frag_grenade'],
      equippedGrenade: this.inventory.equippedGrenade || 'frag_grenade',
      totalKills: Math.max(this.inventory.totalKills, cloud.totalKills),
      pvpWins: Math.max(this.inventory.pvpWins, cloud.pvpWins),
      dailyStreak: Math.max(this.inventory.dailyStreak, cloud.dailyStreak),
      lastDailyClaim:
        cloud.lastDailyClaim > this.inventory.lastDailyClaim
          ? cloud.lastDailyClaim
          : this.inventory.lastDailyClaim,
    };
    if (cloud.bestScore > this.bestScore) {
      this.bestScore = cloud.bestScore;
      try {
        window.localStorage.setItem(STORAGE_BEST_KEY, String(this.bestScore));
      } catch {
        // Ignore storage errors
      }
    }
    this.saveInventory(false);
    this.emitHud(true);
  }

  public grantBonusCoins(amount: number, label?: string): void {
    if (amount <= 0) return;
    this.audio.unlock();
    this.audio.playChestClaim();
    this.inventory.coins += Math.round(amount);
    this.saveInventory(true);
    if (this.phase === 'playing') {
      this.spawnFloatText(
        this.player.x,
        this.player.y - 24,
        label ?? `+${Math.round(amount)} GOLD!`,
        '#fde047'
      );
    }
    this.emitHud(true);
  }

  public claimDailyChest(coins: number, nextStreak: number, todayDate: string): void {
    this.audio.unlock();
    this.audio.playChestClaim();
    this.inventory.coins += Math.round(coins);
    this.inventory.dailyStreak = nextStreak;
    this.inventory.lastDailyClaim = todayDate;
    this.saveInventory(true);
    this.emitHud(true);
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = Math.max(0, (now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);
      // Always render the live animated game world (including behind the title screen)
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.detachListeners();
    this.resizeObserver?.disconnect();
  }

  public setLowPowerMode(enabled: boolean): void {
    if (this.lowPowerMode === enabled) return;
    this.lowPowerMode = enabled;
    this.handleResize();
  }

  public setMode(mode: GameMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    if (mode === 'solo') {
      this.remotePlayers.clear();
      this.roomCode = null;
    }
    this.emitHud(true);
  }

  public setRealm(realm: GameRealm, playSound = true): void {
    if (this.realm === realm) return;
    this.realm = realm;
    if (playSound) {
      this.audio.unlock();
      this.audio.playChainSwitch(realm === 'cyber');
    }

    if (realm === 'cyber') {
      this.selectedMap = 'cyber_citadel';
      const curWeapon = getWeaponDef(this.inventory.equippedWeapon);
      if (curWeapon.realm !== 'cyber') {
        const ownedCyberWeapons = CYBER_WEAPONS.filter((w) =>
          this.inventory.ownedWeapons.includes(w.id)
        );
        this.inventory.equippedWeapon =
          ownedCyberWeapons[ownedCyberWeapons.length - 1]?.id ?? 'pulse_pistol';
      }
      const curOutfit = getOutfitDef(this.inventory.equippedOutfit);
      if (curOutfit.realm !== 'cyber') {
        const ownedCyberOutfits = CYBER_OUTFITS.filter((o) =>
          this.inventory.ownedOutfits.includes(o.id)
        );
        this.inventory.equippedOutfit =
          ownedCyberOutfits[ownedCyberOutfits.length - 1]?.id ?? 'cyber_recon';
      }
    } else {
      if (this.selectedMap === 'cyber_citadel') {
        this.selectedMap = 'obsidian';
      }
      const curWeapon = getWeaponDef(this.inventory.equippedWeapon);
      if (curWeapon.realm !== 'cavern') {
        const ownedCavernWeapons = CAVERN_WEAPONS.filter((w) =>
          this.inventory.ownedWeapons.includes(w.id)
        );
        this.inventory.equippedWeapon =
          ownedCavernWeapons[ownedCavernWeapons.length - 1]?.id ?? 'pick_sword';
      }
      const curOutfit = getOutfitDef(this.inventory.equippedOutfit);
      if (curOutfit.realm !== 'cavern') {
        const ownedCavernOutfits = CAVERN_OUTFITS.filter((o) =>
          this.inventory.ownedOutfits.includes(o.id)
        );
        this.inventory.equippedOutfit =
          ownedCavernOutfits[ownedCavernOutfits.length - 1]?.id ?? 'miners_cloak';
      }
    }
    this.saveInventory(false);
    if (this.phase === 'title') {
      this.initWorld(this.mapSeed);
    }
    this.emitHud(true);
  }

  public setGrenadeKey(code: string): void {
    this.grenadeKey = code || 'KeyG';
    this.emitHud(true);
  }

  public setMap(mapId: MapId): void {
    if (this.selectedMap === mapId) return;
    this.selectedMap = mapId;
    if (mapId === 'cyber_citadel' && this.realm !== 'cyber') {
      this.setRealm('cyber', false);
      return;
    }
    if (this.phase === 'title') {
      this.initWorld(this.mapSeed);
    }
    this.emitHud(true);
  }

  public setShopOpen(open: boolean): void {
    this.shopOpen = open;
    if (open) {
      this.clearInputs();
    } else if (this.phase === 'playing') {
      this.canvas.focus();
    }
  }

  public buyOrEquipGrenade(grenadeId: GrenadeId): { ok: boolean; reason?: string } {
    this.audio.unlock();
    const alreadyOwned = this.inventory.ownedGrenades.includes(grenadeId);
    const res = purchaseGrenade(this.inventory, grenadeId);
    if (res.ok) {
      if (!alreadyOwned) {
        this.audio.playShopBuy();
      }
      this.saveInventory();
      this.emitHud(true);
    }
    return res;
  }

  public buyOrEquipWeapon(weaponId: WeaponId): { ok: boolean; reason?: string } {
    this.audio.unlock();
    const alreadyOwned = this.inventory.ownedWeapons.includes(weaponId);
    if (alreadyOwned) {
      equipWeapon(this.inventory, weaponId);
      this.saveInventory();
      this.emitHud(true);
      return { ok: true };
    }
    const res = purchaseWeapon(this.inventory, weaponId);
    if (res.ok) {
      this.audio.playShopBuy();
      this.saveInventory();
      this.emitHud(true);
    }
    return res;
  }

  public buyOrEquipOutfit(outfitId: OutfitId): { ok: boolean; reason?: string } {
    this.audio.unlock();
    const prevBaseMaxHp = getOutfitDef(this.inventory.equippedOutfit).maxHp;
    const alreadyOwned = this.inventory.ownedOutfits.includes(outfitId);
    let res: { ok: boolean; reason?: string };

    if (alreadyOwned) {
      equipOutfit(this.inventory, outfitId);
      res = { ok: true };
    } else {
      res = purchaseOutfit(this.inventory, outfitId);
      if (res.ok) {
        this.audio.playShopBuy();
      }
    }

    if (res.ok) {
      const nextBaseMaxHp = getOutfitDef(this.inventory.equippedOutfit).maxHp;
      const mult = this.player.buffs.doubleHpTimer > 0 ? 2 : 1;
      const nextMaxHp = nextBaseMaxHp * mult;
      const diff = (nextBaseMaxHp - prevBaseMaxHp) * mult;
      this.player.maxHp = nextMaxHp;
      if (diff > 0) {
        this.player.hp = Math.min(nextMaxHp, this.player.hp + diff);
      } else {
        this.player.hp = Math.min(nextMaxHp, this.player.hp);
      }
      this.ghostHp = Math.min(nextMaxHp, Math.max(this.player.hp, this.ghostHp));
      this.saveInventory();
      this.emitHud(true);
    }
    return res;
  }

  public startGame(freshSeed = true, fromUserGesture = true): void {
    if (fromUserGesture) {
      this.audio.unlock();
    }
    this.shopOpen = false;
    this.clearInputs();
    if (this.mode === 'solo') {
      this.remotePlayers.clear();
      this.roomCode = null;
      this.selfSpawnIndex = 0;
    }
    if (freshSeed && this.mode === 'solo') {
      this.mapSeed = (this.mapSeed * 1664525 + 1013904223) >>> 0;
    }
    this.initWorld(this.mapSeed);
    this.setPhase('playing');
    this.canvas.focus();
  }

  public startMultiplayerMatch(room: MultiplayerRoomState, selfId: string): void {
    this.audio.unlock();
    this.shopOpen = false;
    this.clearInputs();
    this.mode = room.mode;
    this.selectedMap = room.mapId;
    this.mapSeed = room.mapSeed;
    this.roomCode = room.code;
    this.selfNetId = selfId;
    this.pvpTargetKills = room.pvpTargetKills || 5;
    this.pvpKills = 0;
    this.pvpDeaths = 0;
    this.pvpWinnerName = null;
    this.pvpRespawnTimer = 0;
    this.pvpPoisonTicks = 0;

    const me = room.players.find((pl) => pl.id === selfId);
    this.selfSpawnIndex = me ? me.spawnIndex : 0;

    this.remotePlayers.clear();
    this.initWorld(room.mapSeed);

    const spawns = this.map.spawnPoints ?? [{ x: this.map.spawnX, y: this.map.spawnY }];
    for (const pl of room.players) {
      if (pl.id === selfId) continue;
      const sp = spawns[pl.spawnIndex % spawns.length];
      this.upsertRemotePlayer({ ...pl, x: pl.x || sp.x, y: pl.y || sp.y });
    }

    this.setPhase('playing');
    this.canvas.focus();
  }

  public syncRoomRoster(room: MultiplayerRoomState | null, selfId: string): void {
    if (!room) {
      this.remotePlayers.clear();
      this.roomCode = null;
      this.emitHud(true);
      return;
    }
    this.roomCode = room.code;
    this.selfNetId = selfId;
    const validIds = new Set(room.players.map((p) => p.id));
    for (const id of this.remotePlayers.keys()) {
      if (!validIds.has(id)) {
        this.remotePlayers.delete(id);
      }
    }
    for (const pl of room.players) {
      if (pl.id === selfId) {
        this.pvpKills = pl.kills;
        this.pvpDeaths = pl.deaths;
        continue;
      }
      this.upsertRemotePlayer(pl);
    }
    this.emitHud(true);
  }

  public upsertRemotePlayer(pl: RoomPlayerSummary): void {
    if (pl.id === this.selfNetId) return;
    const existing = this.remotePlayers.get(pl.id);
    if (existing) {
      existing.name = pl.name;
      existing.weaponId = (pl.weaponId as WeaponId) || existing.weaponId;
      existing.outfitId = (pl.outfitId as OutfitId) || existing.outfitId;
      existing.spawnIndex = pl.spawnIndex;
      existing.targetX = pl.x;
      existing.targetY = pl.y;
      existing.aimAngle = pl.aimAngle;
      existing.hp = pl.hp;
      existing.maxHp = pl.maxHp;
      existing.alive = pl.alive;
      existing.kills = pl.kills;
      existing.deaths = pl.deaths;
      existing.score = pl.score;
      existing.attackPhase = pl.attackPhase;
      existing.attackAngle = pl.attackAngle;
      existing.overdriveActive = pl.overdriveActive;
      existing.poisonActive = pl.poisonActive;
    } else {
      const spawns = this.map?.spawnPoints ?? [{ x: this.map?.spawnX ?? 400, y: this.map?.spawnY ?? 400 }];
      const fallback = spawns[pl.spawnIndex % spawns.length];
      const rx = pl.x || fallback.x;
      const ry = pl.y || fallback.y;
      this.remotePlayers.set(pl.id, {
        id: pl.id,
        name: pl.name,
        weaponId: (pl.weaponId as WeaponId) || 'pick_sword',
        outfitId: (pl.outfitId as OutfitId) || 'miners_cloak',
        spawnIndex: pl.spawnIndex,
        x: rx,
        y: ry,
        targetX: rx,
        targetY: ry,
        aimAngle: pl.aimAngle || 0,
        hp: pl.hp || 100,
        maxHp: pl.maxHp || 100,
        alive: pl.alive !== false,
        kills: pl.kills || 0,
        deaths: pl.deaths || 0,
        score: pl.score || 0,
        attackPhase: pl.attackPhase || 'idle',
        attackAngle: pl.attackAngle || 0,
        overdriveActive: Boolean(pl.overdriveActive),
        poisonActive: Boolean(pl.poisonActive),
        slashTimer: 0,
        slashColor: '#fde047',
        slashRange: 72,
        slashHalfArc: Math.PI * 0.48,
      });
    }
  }

  public triggerRemoteSlash(evt: PeerAttackEvent): void {
    const peer = this.remotePlayers.get(evt.attackerId);
    if (!peer) return;
    peer.slashTimer = 0.18;
    peer.attackAngle = evt.angle;
    peer.slashColor = evt.slashColor || '#fde047';
    peer.slashRange = evt.range || 72;
    peer.slashHalfArc = evt.halfArc || Math.PI * 0.48;
  }

  public applyPvpHit(evt: PvpHitEvent): void {
    if (this.mode !== 'pvp' || this.phase !== 'playing') return;

    if (evt.attackerId === this.selfNetId) {
      this.pvpKills = evt.attackerKills;
      this.audio.playHit(evt.killed);
      const targetPeer = this.remotePlayers.get(evt.targetId);
      if (targetPeer) {
        targetPeer.hp = evt.targetHp;
        targetPeer.alive = !evt.killed;
        this.spawnParticles(targetPeer.x, targetPeer.y, evt.killed ? 20 : 10, '#f43f5e', 50, 175, 2, 4.8, 0.25, 0.65, true);
        this.spawnFloatText(
          targetPeer.x,
          targetPeer.y - 16,
          evt.killed ? `KO! ${evt.targetName}` : `-${evt.damage}`,
          evt.killed ? '#fde047' : '#fb7185'
        );
      }
      if (evt.killed) {
        this.player.kills += 1;
        this.player.score += 250;
        this.inventory.coins += 35;
        this.inventory.totalKills += 1;
        this.saveInventory();
        this.audio.playComboChime(this.pvpKills + 2);
      }
    }

    if (evt.targetId === this.selfNetId) {
      this.player.hp = Math.max(0, evt.targetHp);
      this.player.hurtTimer = 0.28;
      this.trauma = Math.min(1, this.trauma + 0.52);
      this.audio.playPlayerHurt();
      this.spawnParticles(this.player.x, this.player.y, 14, '#ef4444', 50, 160, 2, 4.4, 0.25, 0.55, true);
      this.spawnFloatText(this.player.x, this.player.y - 16, `-${evt.damage}`, '#fca5a5');

      if (evt.poison) {
        this.pvpPoisonTicks = 3;
        this.pvpPoisonAccum = 1.0;
        this.spawnFloatText(this.player.x, this.player.y - 32, 'POISONED!', '#a3e635');
      }

      const pushed = moveWithCollision(
        this.player.x,
        this.player.y,
        evt.knockX * 26,
        evt.knockY * 26,
        this.player.radius,
        this.map
      );
      this.player.x = pushed.x;
      this.player.y = pushed.y;

      if (evt.killed) {
        this.pvpDeaths += 1;
        this.pvpRespawnTimer = 2.6;
        this.spawnFloorSplatter('blood', this.player.x, this.player.y);
        this.audio.playSplash('blood');
        this.spawnFloatText(
          this.player.x,
          this.player.y - 24,
          `SLAIN BY ${evt.attackerName}`,
          '#f87171'
        );
      }
    }

    if (evt.winnerId) {
      this.pvpWinnerName = evt.winnerName || 'Champion';
      if (evt.winnerId === this.selfNetId) {
        this.inventory.pvpWins += 1;
        this.inventory.coins += 120;
        this.saveInventory();
        this.audio.playChestClaim();
      } else {
        this.audio.playGameOver();
      }
      this.setPhase('gameover');
    }

    this.emitHud(true);
  }

  public applyPvpRespawn(evt: PvpRespawnEvent): void {
    const spawns = this.map?.spawnPoints ?? [{ x: this.map.spawnX, y: this.map.spawnY }];
    const sp = spawns[evt.spawnIndex % spawns.length];

    if (evt.playerId === this.selfNetId) {
      this.player.x = sp.x;
      this.player.y = sp.y;
      const outfit = getOutfitDef(this.inventory.equippedOutfit);
      this.player.maxHp = outfit.maxHp;
      this.player.hp = outfit.maxHp;
      this.player.invulnTimer = 1.4;
      this.pvpRespawnTimer = 0;
      this.pvpPoisonTicks = 0;
      this.ghostHp = outfit.maxHp;
      this.spawnShockwave(sp.x, sp.y, 44, '#38bdf8');
      this.spawnFloatText(sp.x, sp.y - 20, 'RESPAWNED!', '#7dd3fc');
      this.emitHud(true);
    } else {
      const peer = this.remotePlayers.get(evt.playerId);
      if (peer) {
        peer.x = sp.x;
        peer.y = sp.y;
        peer.targetX = sp.x;
        peer.targetY = sp.y;
        peer.hp = evt.hp;
        peer.maxHp = evt.maxHp;
        peer.alive = true;
        this.spawnShockwave(sp.x, sp.y, 38, '#fbbf24');
      }
    }
  }

  public leaveMultiplayer(): void {
    this.remotePlayers.clear();
    this.roomCode = null;
    this.mode = 'solo';
    this.pvpWinnerName = null;
    this.pvpRespawnTimer = 0;
    this.emitHud(true);
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.audio.unlock();
    this.clearInputs();
    this.setPhase('playing');
    this.canvas.focus();
  }

  public pauseGame(): void {
    if (this.phase !== 'playing' || this.pendingGameOver) return;
    this.clearInputs();
    this.setPhase('paused');
  }

  public returnToTitle(): void {
    this.shopOpen = false;
    this.clearInputs();
    this.setPhase('title');
  }

  public toggleMute(): boolean {
    const muted = this.audio.toggleMute();
    this.emitHud(true);
    return muted;
  }

  public setTouchMove(x: number, y: number): void {
    const len = Math.hypot(x, y);
    if (len > 0.01) {
      this.audio.unlock();
      if (len > 1) {
        this.touchMoveX = x / len;
        this.touchMoveY = y / len;
      } else {
        this.touchMoveX = x;
        this.touchMoveY = y;
      }
    } else {
      this.touchMoveX = 0;
      this.touchMoveY = 0;
    }
  }

  public setTouchAttack(held: boolean, autoRepeat = true): void {
    this.touchAttackAutoRepeat = autoRepeat;
    if (held) {
      this.audio.unlock();
      this.touchAttackHeld = autoRepeat;
      if (this.phase === 'playing' && !this.shopOpen) {
        this.triggerAttackInput();
      }
    } else {
      this.touchAttackHeld = false;
    }
  }

  public triggerGrenadeThrow(): boolean {
    if (this.phase !== 'playing' || this.shopOpen || this.pendingGameOver) return false;
    if (this.mode === 'pvp' && this.pvpRespawnTimer > 0) return false;
    const p = this.player;
    if (p.grenadeCooldown > 0 || p.grenadeAmmo <= 0) {
      if (p.grenadeAmmo <= 0) {
        this.spawnFloatText(p.x, p.y - 24, 'RECHARGING GRENADE...', '#94a3b8');
      }
      return false;
    }

    this.audio.unlock();
    const gDef = getGrenadeDef(this.inventory.equippedGrenade);
    const isOverdrive = p.overdriveTimer > 0;
    const isPower = p.buffs.doublePowerTimer > 0;
    const dmg = Math.round(gDef.damage * (isPower ? 1.5 : 1) * (isOverdrive ? 1.5 : 1));

    p.grenadeAmmo = Math.max(0, p.grenadeAmmo - 1);
    p.grenadeCooldown = 0.65;
    this.spawnGrenade(
      p.x + Math.cos(p.aimAngle) * 14,
      p.y + Math.sin(p.aimAngle) * 14,
      Math.cos(p.aimAngle) * gDef.throwSpeed,
      Math.sin(p.aimAngle) * gDef.throwSpeed,
      gDef,
      dmg
    );
    this.audio.playGrenadeThrow();
    this.emitHud(true);
    return true;
  }

  public activateStartBoost(kind: StartBoostKind): boolean {
    if (this.phase !== 'playing' || this.shopOpen || this.pendingGameOver) return false;
    if (this.mode === 'pvp') return false;
    const p = this.player;
    if (p.startBoostUsed || p.startBoostOfferTimer <= 0) return false;

    this.audio.unlock();
    const def = START_BOOST_DEFS[kind];
    p.startBoostKind = kind;
    p.startBoostTimer = START_BOOST_DURATION;
    p.startBoostOfferTimer = 0;
    p.startBoostUsed = true;
    if (kind === 'headstart' || kind === 'overcharge') {
      p.fuel = p.maxFuel;
    }
    p.lanternFlare = Math.min(1.4, p.lanternFlare + 1.0);
    p.comboBanner = `${def.name.toUpperCase()} · 15s!`;
    p.comboBannerTimer = 2.4;

    this.audio.playOverdriveActivate();
    this.spawnShockwave(p.x, p.y, 130, def.color);
    this.spawnParticles(p.x, p.y, 26, def.color, 65, 220, 2.5, 5.2, 0.3, 0.78, true);
    this.spawnFloatText(p.x, p.y - 30, `${def.shortLabel} ACTIVE (15s)!`, def.color);
    this.trauma = Math.min(1, this.trauma + 0.28);
    this.emitHud(true);
    return true;
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public getPlayerPosition(): { x: number; y: number; aimAngle: number } {
    return { x: this.player.x, y: this.player.y, aimAngle: this.player.aimAngle };
  }

  public getDebugSnapshot(): {
    realm: GameRealm;
    map: MapId;
    mode: GameMode;
    cols: number;
    rows: number;
    lowPowerMode: boolean;
    dpr: number;
    kills: number;
    overdriveKills: number;
    overdriveThreshold: number;
    overdriveActive: boolean;
    startBoostKind: StartBoostKind | null;
    startBoostTimer: number;
    startBoostAvailable: boolean;
    grenadeAmmo: number;
    equippedGrenade: GrenadeId;
    grenadeKey: string;
    lastKillEffect: KillEffectKind | null;
    activeGrenades: number;
    activePlayerProjectiles: number;
    enemies: Array<{ kind: EnemyKind; x: number; y: number; hp: number }>;
    splatters: Array<{ kind: SplatterKind; x: number; y: number }>;
    potions: Array<{ potionKind: PotionKind | undefined; x: number; y: number }>;
    remotePlayers: number;
  } {
    return {
      realm: this.realm,
      map: this.selectedMap,
      mode: this.mode,
      cols: this.map.cols,
      rows: this.map.rows,
      lowPowerMode: this.lowPowerMode,
      dpr: this.dpr,
      kills: this.player.kills,
      overdriveKills: this.player.overdriveKills,
      overdriveThreshold: this.player.overdriveThreshold,
      overdriveActive: this.player.overdriveTimer > 0,
      startBoostKind: this.player.startBoostKind,
      startBoostTimer: Number(this.player.startBoostTimer.toFixed(1)),
      startBoostAvailable:
        this.mode !== 'pvp' && !this.player.startBoostUsed && this.player.startBoostOfferTimer > 0,
      grenadeAmmo: this.player.grenadeAmmo,
      equippedGrenade: this.inventory.equippedGrenade,
      grenadeKey: this.grenadeKey,
      lastKillEffect: this.lastKillEffect,
      activeGrenades: this.grenades.filter((g) => g.active).length,
      activePlayerProjectiles: this.playerProjectiles.filter((pr) => pr.active).length,
      enemies: this.enemies.map((e) => ({ kind: e.kind, x: e.x, y: e.y, hp: e.hp })),
      splatters: this.splatters
        .filter((s) => s.active)
        .map((s) => ({ kind: s.kind, x: s.x, y: s.y })),
      potions: this.pickups
        .filter((pk) => pk.kind === 'potion')
        .map((pk) => ({ potionKind: pk.potionKind, x: pk.x, y: pk.y })),
      remotePlayers: this.remotePlayers.size,
    };
  }

  public getHudSnapshot(): HudSnapshot {
    return {
      phase: this.phase,
      realm: this.realm,
      mode: this.mode,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      ghostHp: Math.round(this.ghostHp),
      fuel: Math.round(this.player.fuel),
      maxFuel: this.player.maxFuel,
      score: Math.round(this.player.score),
      bestScore: Math.round(this.bestScore),
      crystals: this.player.crystals,
      coins: this.inventory.coins,
      runCoins: this.player.runCoins,
      kills: this.player.kills,
      totalKills: this.inventory.totalKills,
      pvpKills: this.pvpKills,
      pvpDeaths: this.pvpDeaths,
      pvpTargetKills: this.pvpTargetKills,
      pvpWinnerName: this.pvpWinnerName,
      pvpRespawnSeconds: Math.max(0, Math.ceil(this.pvpRespawnTimer)),
      depthLevel: computeDepthLevel(this.elapsedRunSeconds, this.player.crystals),
      elapsedSeconds: Math.round(this.elapsedRunSeconds),
      muted: this.audio.isMuted(),
      selectedMap: this.selectedMap,
      equippedWeapon: this.inventory.equippedWeapon,
      equippedOutfit: this.inventory.equippedOutfit,
      equippedGrenade: this.inventory.equippedGrenade,
      ownedWeapons: this.inventory.ownedWeapons,
      ownedOutfits: this.inventory.ownedOutfits,
      ownedGrenades: this.inventory.ownedGrenades,
      grenadeAmmo: this.player.grenadeAmmo,
      maxGrenadeAmmo: this.player.maxGrenadeAmmo,
      grenadeCooldown: Math.max(0, Number(this.player.grenadeCooldown.toFixed(1))),
      grenadeKey: this.grenadeKey,
      overdriveTier: this.player.overdriveTier,
      overdriveKills: this.player.overdriveKills,
      overdriveThreshold: this.player.overdriveThreshold,
      overdriveTimer: Math.max(0, Number(this.player.overdriveTimer.toFixed(1))),
      overdriveActive: this.player.overdriveTimer > 0,
      startBoostKind: this.player.startBoostTimer > 0 ? this.player.startBoostKind : null,
      startBoostTimer: Math.max(0, Number(this.player.startBoostTimer.toFixed(1))),
      startBoostOfferTimer: Math.max(0, Number(this.player.startBoostOfferTimer.toFixed(1))),
      startBoostAvailable:
        this.mode !== 'pvp' && !this.player.startBoostUsed && this.player.startBoostOfferTimer > 0,
      buffs: {
        doubleHpTimer: Math.max(0, Math.ceil(this.player.buffs.doubleHpTimer)),
        doublePowerTimer: Math.max(0, Math.ceil(this.player.buffs.doublePowerTimer)),
        poisonTimer: Math.max(0, Math.ceil(this.player.buffs.poisonTimer)),
        hasteTimer: Math.max(0, Math.ceil(this.player.buffs.hasteTimer)),
        lanternSurgeTimer: Math.max(0, Math.ceil(this.player.buffs.lanternSurgeTimer)),
      },
      comboCount: this.player.comboCount,
      comboBanner: this.player.comboBannerTimer > 0 ? this.player.comboBanner : '',
      remotePlayerCount: this.remotePlayers.size,
      roomCode: this.roomCode,
    };
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    if (typeof document !== 'undefined') {
      document.body.dataset.state = next;
    }
    this.callbacks.onPhaseChange(next);
    this.emitHud(true);
  }

  private clearInputs(): void {
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchAttackHeld = false;
  }

  private initWorld(seed: number): void {
    if (this.mode === 'pvp') {
      this.map = generatePvpArenaMap(seed, this.selectedMap, TILE_SIZE);
    } else {
      this.map = generateCaveMap(WORLD_COLS, WORLD_ROWS, TILE_SIZE, seed, this.selectedMap);
    }
    this.bakeTerrainLayer();

    const outfit = getOutfitDef(this.inventory.equippedOutfit);
    const spawns = this.map.spawnPoints ?? [{ x: this.map.spawnX, y: this.map.spawnY }];
    const startPos = spawns[this.selfSpawnIndex % spawns.length];

    this.player = {
      x: startPos.x,
      y: startPos.y,
      vx: 0,
      vy: 0,
      radius: PLAYER_RADIUS,
      hp: outfit.maxHp,
      maxHp: outfit.maxHp,
      fuel: PLAYER_MAX_FUEL,
      maxFuel: PLAYER_MAX_FUEL,
      score: 0,
      crystals: 0,
      runCoins: 0,
      kills: 0,
      potionsUsed: 0,
      overdrivesTriggered: 0,
      aimAngle: 0,
      walkPhase: 0,
      hurtTimer: 0,
      invulnTimer: this.mode === 'pvp' ? 1.0 : 0,
      attackPhase: 'idle',
      attackTimer: 0,
      attackCooldown: 0,
      attackBufferTimer: 0,
      attackComboSign: 1,
      attackAngle: 0,
      hitIdsThisSwing: new Set<number>(),
      lanternFlare: 0,
      buffs: createEmptyPotionBuffs(),
      overdriveTier: 0,
      overdriveKills: 0,
      overdriveThreshold: getOverdriveThreshold(0),
      overdriveTimer: 0,
      comboCount: 0,
      comboTimer: 0,
      comboBanner: '',
      comboBannerTimer: 0,
      grenadeAmmo: 3,
      maxGrenadeAmmo: 5,
      grenadeCooldown: 0,
      grenadeRechargeTimer: 11.0,
      startBoostKind: null,
      startBoostTimer: 0,
      startBoostOfferTimer: this.mode === 'pvp' ? 0 : START_BOOST_OFFER_WINDOW,
      startBoostUsed: false,
      scaleX: 1,
      scaleY: 1,
      scaleVelX: 0,
      scaleVelY: 0,
      recoilOffset: 0,
      footstepDist: 0,
    };

    this.ghostHp = outfit.maxHp;
    this.enemies = [];
    this.pickups = [];
    this.slashEffect.active = false;
    this.particles.forEach((p) => (p.active = false));
    this.splatters.forEach((s) => (s.active = false));
    this.casings.forEach((c) => (c.active = false));
    this.projectiles.forEach((pr) => (pr.active = false));
    this.playerProjectiles.forEach((pr) => (pr.active = false));
    this.grenades.forEach((g) => (g.active = false));
    this.killBursts.forEach((k) => (k.active = false));
    this.shockwaves.forEach((s) => (s.active = false));
    this.floatTexts.forEach((f) => (f.active = false));

    this.camX = this.player.x;
    this.camY = this.player.y;
    this.camLookX = 0;
    this.camLookY = 0;
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.deathDelayTimer = 0;
    this.pendingGameOver = false;
    this.pvpRespawnTimer = 0;
    this.pvpWinnerName = null;
    this.elapsedRunSeconds = 0;
    this.spawnTimer = 1.6;
    this.pickupRefreshTimer = 4.0;

    const rng = createRng(seed + 77);
    this.spawnInitialPickups(rng);
    if (this.mode !== 'pvp') {
      this.spawnInitialEnemies(rng);
    }
  }

  private spawnInitialPickups(rng: () => number): void {
    const mapDef = getMapDef(this.selectedMap);
    const coinVal = Math.round(COIN_GOLD_VALUE * mapDef.coinMultiplier);

    if (this.mode === 'pvp') {
      // Compact PvP arena: spawn power potions & coins in the center dueling pit
      const centerX = (this.map.cols * this.map.tileSize) / 2;
      const centerY = (this.map.rows * this.map.tileSize) / 2;
      this.spawnPickupAt('potion', centerX, centerY, rng(), POTION_SCORE_VALUE, 'double_power');
      const arenaPotions: PotionKind[] = ['double_hp', 'poison', 'haste', 'heal'];
      const arenaTiles = this.map.openTiles.filter((t) => {
        const d = Math.hypot(t.x - centerX, t.y - centerY);
        return d >= 80 && d <= 240;
      });
      for (let i = 0; i < arenaPotions.length && arenaTiles.length > 0; i++) {
        const pick = arenaTiles[Math.floor(rng() * arenaTiles.length)];
        this.spawnPickupAt('potion', pick.x, pick.y, rng(), POTION_SCORE_VALUE, arenaPotions[i]);
      }
      for (let i = 0; i < 6 && arenaTiles.length > 0; i++) {
        const pick = arenaTiles[Math.floor(rng() * arenaTiles.length)];
        this.spawnPickupAt('coin', pick.x, pick.y, rng(), coinVal);
      }
      return;
    }

    const nearTiles = this.map.openTiles.filter((t) => {
      const d = Math.hypot(t.x - this.player.x, t.y - this.player.y);
      return d >= 105 && d <= 210;
    });
    for (let i = 0; i < Math.min(2, nearTiles.length); i++) {
      const pick = nearTiles[Math.floor(rng() * nearTiles.length)];
      this.spawnPickupAt('crystal', pick.x, pick.y, rng());
    }
    if (nearTiles.length > 0) {
      const pick = nearTiles[Math.floor(rng() * nearTiles.length)];
      this.spawnPickupAt('coin', pick.x, pick.y, rng(), coinVal);
    }
    // Place one guaranteed power potion near start so players experience potions early!
    if (nearTiles.length > 0) {
      const pick = nearTiles[Math.floor(rng() * nearTiles.length)];
      this.spawnPickupAt(
        'potion',
        pick.x,
        pick.y,
        rng(),
        POTION_SCORE_VALUE,
        pickRandomPotionKind(0.35 + rng() * 0.6)
      );
    }

    const farTiles = this.map.openTiles.filter((t) => {
      const d = Math.hypot(t.x - this.player.x, t.y - this.player.y);
      return d > 210;
    });
    for (let i = 0; i < 15 && farTiles.length > 0; i++) {
      const t = farTiles[Math.floor(rng() * farTiles.length)];
      this.spawnPickupAt('crystal', t.x, t.y, rng());
    }
    for (let i = 0; i < 10 && farTiles.length > 0; i++) {
      const t = farTiles[Math.floor(rng() * farTiles.length)];
      this.spawnPickupAt('coin', t.x, t.y, rng(), coinVal);
    }
    for (let i = 0; i < 9 && farTiles.length > 0; i++) {
      const t = farTiles[Math.floor(rng() * farTiles.length)];
      this.spawnPickupAt('potion', t.x, t.y, rng(), POTION_SCORE_VALUE, pickRandomPotionKind(rng()));
    }
    // Tactical grenade resupply packs in Modern Tech Citadel
    if (this.selectedMap === 'cyber_citadel') {
      for (let i = 0; i < 6 && farTiles.length > 0; i++) {
        const t = farTiles[Math.floor(rng() * farTiles.length)];
        this.spawnPickupAt('grenade_pack', t.x, t.y, rng(), 2);
      }
    }
  }

  private spawnInitialEnemies(rng: () => number): void {
    const mapDef = getMapDef(this.selectedMap);
    const safeEnemyTiles = this.map.openTiles.filter((t) => {
      const d = Math.hypot(t.x - this.player.x, t.y - this.player.y);
      return d >= 340;
    });
    const initialCount = 7 + Math.floor(mapDef.enemyCapBonus / 2);
    for (let i = 0; i < initialCount && safeEnemyTiles.length > 0; i++) {
      const t = safeEnemyTiles[Math.floor(rng() * safeEnemyTiles.length)];
      const kind = pickEnemyKindForMap(mapDef.enemyRoster, rng());
      this.spawnEnemyAt(kind, t.x, t.y, rng());
    }
  }

  private spawnPickupAt(
    kind: PickupKind,
    x: number,
    y: number,
    seed = Math.random(),
    customValue?: number,
    potionKind?: PotionKind,
    lifetime?: number
  ): void {
    const tooClose = this.pickups.some((p) => Math.hypot(p.x - x, p.y - y) < 28);
    if (tooClose) return;
    const defaultValue =
      kind === 'crystal'
        ? CRYSTAL_SCORE_VALUE
        : kind === 'coin'
          ? COIN_GOLD_VALUE
          : POTION_SCORE_VALUE;
    this.pickups.push({
      id: this.nextEntityId++,
      kind,
      potionKind: kind === 'potion' ? potionKind ?? pickRandomPotionKind(seed) : undefined,
      x,
      y,
      radius: kind === 'coin' ? 9 : kind === 'crystal' ? 11 : 12.5,
      bobPhase: seed * Math.PI * 2,
      value: customValue ?? defaultValue,
      hueSeed: seed,
      life: lifetime,
      maxLife: lifetime,
    });
  }

  private spawnEnemyAt(kind: EnemyKind, x: number, y: number, seed = Math.random()): void {
    const mapDef = getMapDef(this.selectedMap);
    let baseHp = 32;
    let baseSpeed = 112;
    let baseDamage = 14;
    let radius = 12;

    if (kind === 'zombie') {
      baseHp = 58;
      baseSpeed = 84;
      baseDamage = 18;
      radius = 14;
    } else if (kind === 'golem') {
      baseHp = 132;
      baseSpeed = 52;
      baseDamage = 26;
      radius = 20;
    } else if (kind === 'robot') {
      baseHp = 92;
      baseSpeed = 76;
      baseDamage = 20;
      radius = 16;
    } else if (kind === 'elf') {
      baseHp = 48;
      baseSpeed = 122;
      baseDamage = 15;
      radius = 12;
    } else if (kind === 'snowman') {
      baseHp = 78;
      baseSpeed = 78;
      baseDamage = 19;
      radius = 16;
    } else if (kind === 'yeti') {
      baseHp = 145;
      baseSpeed = 62;
      baseDamage = 26;
      radius = 21;
    } else if (kind === 'drone') {
      baseHp = 52;
      baseSpeed = 136;
      baseDamage = 18;
      radius = 13;
    } else if (kind === 'cyber_mech') {
      baseHp = 112;
      baseSpeed = 86;
      baseDamage = 24;
      radius = 18;
    } else if (kind === 'apex_juggernaut') {
      baseHp = 175;
      baseSpeed = 72;
      baseDamage = 32;
      radius = 23;
    }

    const scaled = scaleEnemyStatsForMap(
      baseHp,
      baseSpeed,
      baseDamage,
      mapDef.difficultyMult
    );

    this.enemies.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      radius,
      hp: scaled.hp,
      maxHp: scaled.hp,
      speed: scaled.speed,
      damage: scaled.damage,
      state: 'patrol',
      stateTimer: 0.6 + seed * 1.4,
      hitFlash: 0,
      facingAngle: seed * Math.PI * 2,
      chargeDirX: 0,
      chargeDirY: 0,
      animSeed: seed * 10,
      deathTimer: 0.32,
      hasAttackToken: false,
      poisonTimer: 0,
      poisonTickTimer: 0,
      chillTimer: 0,
      stunTimer: 0,
    });
  }

  private bakeTerrainLayer(): void {
    const mapDef = getMapDef(this.selectedMap);
    const w = this.map.cols * this.map.tileSize;
    const h = this.map.rows * this.map.tileSize;
    this.terrainCanvas.width = w;
    this.terrainCanvas.height = h;
    const ctx = this.terrainCtx;
    const ts = this.map.tileSize;

    ctx.fillStyle = mapDef.floorBase;
    ctx.fillRect(0, 0, w, h);

    // Offscreen procedural stone/metal grain texture overlaid across the cavern floor
    const grainTile = createProceduralTerrainGrainTile(this.selectedMap);
    const grainPattern = ctx.createPattern(grainTile, 'repeat');
    if (grainPattern) {
      ctx.save();
      ctx.fillStyle = grainPattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    for (let r = 0; r < this.map.rows; r++) {
      for (let c = 0; c < this.map.cols; c++) {
        const idx = r * this.map.cols + c;
        if (this.map.tiles[idx] !== 0) continue;
        const x = c * ts;
        const y = r * ts;
        const variant = this.map.floorVariants[idx];

        if (this.selectedMap === 'cyber_citadel') {
          // Brushed titanium industrial deck plating (zero organic ovals)
          if (variant % 4 === 0) {
            ctx.fillStyle = 'rgba(20, 32, 46, 0.42)';
            ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4);
          } else if (variant % 5 === 1) {
            ctx.fillStyle = 'rgba(10, 17, 26, 0.36)';
            ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4);
          }
          // Hairline machined seam + subtle top highlight bevel
          ctx.strokeStyle = 'rgba(56, 198, 217, 0.11)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 1, y + 1, ts - 2, ts - 2);
          ctx.fillStyle = 'rgba(182, 224, 236, 0.06)';
          ctx.fillRect(x + 2, y + 2, ts - 4, 1.5);
          // Micro corner bolts on alternate floor plates
          if (variant % 3 === 0) {
            ctx.fillStyle = 'rgba(130, 164, 184, 0.22)';
            ctx.fillRect(x + 5, y + 5, 2, 2);
            ctx.fillRect(x + ts - 7, y + 5, 2, 2);
            ctx.fillRect(x + 5, y + ts - 7, 2, 2);
            ctx.fillRect(x + ts - 7, y + ts - 7, 2, 2);
          }
          // Sparse recessed conduit & hazard trim accents
          if (variant % 6 === 0) {
            ctx.strokeStyle = 'rgba(56, 198, 217, 0.22)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(x + 4, y + ts * 0.5);
            ctx.lineTo(x + ts * 0.45, y + ts * 0.5);
            ctx.lineTo(x + ts * 0.6, y + ts * 0.25);
            ctx.lineTo(x + ts - 4, y + ts * 0.25);
            ctx.stroke();
            ctx.fillStyle = 'rgba(56, 198, 217, 0.42)';
            ctx.beginPath();
            ctx.arc(x + ts - 6, y + ts * 0.25, 1.8, 0, Math.PI * 2);
            ctx.fill();
          } else if (variant === 11) {
            ctx.strokeStyle = 'rgba(232, 156, 49, 0.24)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(x + 8, y + ts - 8);
            ctx.lineTo(x + ts - 8, y + ts - 8);
            ctx.stroke();
          }
          continue;
        }

        if (variant % 4 === 0) {
          ctx.fillStyle = mapDef.patchColorA;
          ctx.beginPath();
          ctx.ellipse(
            x + ts * 0.5,
            y + ts * 0.5,
            28 + (variant % 3) * 5,
            20 + (variant % 2) * 6,
            variant * 0.4,
            0,
            Math.PI * 2
          );
          ctx.fill();
        } else if (variant % 5 === 1) {
          ctx.fillStyle = mapDef.patchColorB;
          ctx.beginPath();
          ctx.ellipse(x + ts * 0.45, y + ts * 0.55, 22, 16, variant * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }

        if (mapDef.accentVein && variant === 7) {
          ctx.strokeStyle = mapDef.accentVein;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + 8, y + 14);
          ctx.quadraticCurveTo(x + 24, y + 28, x + 40, y + 18);
          ctx.stroke();
        }

        if (this.selectedMap === 'christmas' && variant % 3 === 0) {
          ctx.fillStyle = 'rgba(224, 242, 254, 0.28)';
          ctx.beginPath();
          ctx.arc(x + 10 + (variant % 6) * 5, y + 12 + (variant % 5) * 6, 2, 0, Math.PI * 2);
          ctx.fill();
        }

        if (variant < 6) {
          ctx.strokeStyle = formatTintedShadow(this.selectedMap, 0.36);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x + 8 + variant * 2, y + 10);
          ctx.lineTo(x + 22 + variant, y + 24);
          ctx.lineTo(x + 36, y + 19 + variant);
          ctx.stroke();
        }
        if (variant > 9) {
          ctx.fillStyle = 'rgba(138, 142, 162, 0.16)';
          ctx.beginPath();
          ctx.arc(x + 12 + (variant % 5) * 6, y + 14 + (variant % 4) * 7, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Draw carved dueling circle in PvP Arena center
    if (this.mode === 'pvp') {
      const cx = w / 2;
      const cy = h / 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(234, 179, 72, 0.34)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 2.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(220, 53, 69, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 1.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    const wallContactShadow = formatTintedShadow(this.selectedMap, 0.52);

    for (let r = 0; r < this.map.rows; r++) {
      for (let c = 0; c < this.map.cols; c++) {
        if (!isWallTile(this.map, c, r)) continue;
        const x = c * ts;
        const y = r * ts;
        const variant = this.map.floorVariants[r * this.map.cols + c];

        if (!isWallTile(this.map, c, r + 1)) {
          ctx.fillStyle = wallContactShadow;
          ctx.fillRect(x, y + ts, ts, 13);
        }

        ctx.fillStyle = mapDef.wallFill;
        ctx.fillRect(x, y, ts, ts);

        const openTop = !isWallTile(this.map, c, r - 1);
        const openBottom = !isWallTile(this.map, c, r + 1);
        const openLeft = !isWallTile(this.map, c - 1, r);
        const openRight = !isWallTile(this.map, c + 1, r);

        if (openTop || openBottom || openLeft || openRight) {
          ctx.fillStyle = mapDef.wallEdge;
          ctx.beginPath();
          const padL = openLeft ? 5 : 0;
          const padR = openRight ? 5 : 0;
          const padT = openTop ? 5 : 0;
          const padB = openBottom ? 8 : 0;
          ctx.roundRect(
            x + padL,
            y + padT,
            ts - padL - padR,
            ts - padT - padB,
            this.selectedMap === 'cyber_citadel' ? 3 : 8
          );
          ctx.fill();

          if (openBottom) {
            ctx.fillStyle = mapDef.wallBevel;
            ctx.fillRect(x + padL, y + ts - 11, ts - padL - padR, 11);
            ctx.fillStyle = mapDef.accentVein ?? 'rgba(130, 140, 165, 0.14)';
            ctx.fillRect(x + padL + 2, y + ts - 12, ts - padL - padR - 4, 2);
          }

          // Cyber Citadel restrained ice-teal machined trim on bulkhead walls
          if (this.selectedMap === 'cyber_citadel') {
            ctx.strokeStyle = 'rgba(56, 198, 217, 0.38)';
            ctx.lineWidth = 1.6;
            if (openTop) {
              ctx.beginPath();
              ctx.moveTo(x + padL + 2, y + padT + 1);
              ctx.lineTo(x + ts - padR - 2, y + padT + 1);
              ctx.stroke();
            }
            if (openLeft) {
              ctx.beginPath();
              ctx.moveTo(x + padL + 1, y + padT + 2);
              ctx.lineTo(x + padL + 1, y + ts - padB - 2);
              ctx.stroke();
            }
            if (openRight) {
              ctx.beginPath();
              ctx.moveTo(x + ts - padR - 1, y + padT + 2);
              ctx.lineTo(x + ts - padR - 1, y + ts - padB - 2);
              ctx.stroke();
            }
            if (variant % 4 === 0) {
              ctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
              ctx.fillRect(x + 14, y + 14, ts - 28, 3);
            }
            continue;
          }

          // Snow cap on Christmas cavern walls
          if (this.selectedMap === 'christmas' && openTop) {
            ctx.fillStyle = 'rgba(240, 249, 255, 0.72)';
            ctx.beginPath();
            ctx.roundRect(x + padL + 2, y + padT, ts - padL - padR - 4, 7, 4);
            ctx.fill();
          }

          ctx.fillStyle =
            variant % 2 === 0 ? 'rgba(148, 163, 184, 0.10)' : 'rgba(15, 16, 22, 0.28)';
          ctx.beginPath();
          ctx.moveTo(x + 10, y + 12);
          ctx.lineTo(x + 28, y + 10);
          ctx.lineTo(x + 34, y + 26);
          ctx.lineTo(x + 14, y + 30);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    speedMin: number,
    speedMax: number,
    sizeMin: number,
    sizeMax: number,
    lifeMin: number,
    lifeMax: number,
    glow = true
  ): void {
    const actualCount = this.lowPowerMode ? Math.max(1, Math.round(count * 0.55)) : count;
    for (let i = 0; i < actualCount; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.size = sizeMin + Math.random() * (sizeMax - sizeMin);
      p.maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);
      p.life = p.maxLife;
      p.color = color;
      p.glow = glow;
      p.drag = 0.92;
    }
  }

  private spawnFloorSplatter(kind: SplatterKind, x: number, y: number, customRadius?: number): void {
    const sp = this.splatters[this.splatterCursor];
    this.splatterCursor = (this.splatterCursor + 1) % MAX_SPLATTERS;
    sp.active = true;
    sp.kind = kind;
    sp.x = x;
    sp.y = y;
    sp.radius =
      customRadius ??
      (kind === 'scorch'
        ? 30 + Math.random() * 10
        : kind === 'blood'
          ? 19 + Math.random() * 8
          : 21 + Math.random() * 8);
    sp.rotation = Math.random() * Math.PI * 2;
    sp.seed = Math.random();
    sp.alpha = kind === 'scorch' ? 0.86 : 0.9;
    sp.age = 0;
    sp.maxAge = kind === 'scorch' ? 32 : 24;
  }

  private spawnShellCasing(
    x: number,
    y: number,
    ejectAngle: number,
    kind: 'brass' | 'plasma' | 'stone' = 'brass',
    color = '#eab348'
  ): void {
    const c = this.casings[this.casingCursor];
    this.casingCursor = (this.casingCursor + 1) % MAX_CASINGS;
    const speed = 55 + Math.random() * 55;
    const spread = (Math.random() - 0.5) * 0.55;
    c.active = true;
    c.kind = kind;
    c.x = x;
    c.y = y;
    c.z = 7 + Math.random() * 4;
    c.vx = Math.cos(ejectAngle + spread) * speed;
    c.vy = Math.sin(ejectAngle + spread) * speed;
    c.vz = 75 + Math.random() * 55;
    c.rotation = Math.random() * Math.PI * 2;
    c.vRot = (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 10);
    c.age = 0;
    c.maxAge = kind === 'stone' ? 3.2 : 5.5;
    c.alpha = 0.92;
    c.color = color;
  }

  private updateCasingsAndDecals(dt: number): void {
    for (let i = 0; i < MAX_CASINGS; i++) {
      const c = this.casings[i];
      if (!c.active) continue;
      const next = stepShellCasing(
        c.x,
        c.y,
        c.z,
        c.vx,
        c.vy,
        c.vz,
        c.rotation,
        c.vRot,
        c.age,
        c.maxAge,
        dt
      );
      if (!next.alive) {
        c.active = false;
        continue;
      }
      c.x = next.x;
      c.y = next.y;
      c.z = next.z;
      c.vx = next.vx;
      c.vy = next.vy;
      c.vz = next.vz;
      c.rotation = next.rotation;
      c.vRot = next.vRot;
      c.age = next.age;
      c.alpha = next.alpha;
    }

    // Persistent splatters & scorch craters fade out naturally over time
    for (let i = 0; i < MAX_SPLATTERS; i++) {
      const sp = this.splatters[i];
      if (!sp.active) continue;
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        sp.active = false;
      } else if (sp.age > sp.maxAge * 0.65) {
        const t = (sp.age - sp.maxAge * 0.65) / (sp.maxAge * 0.35);
        sp.alpha = Math.max(0, 0.9 * (1 - t));
      }
    }
  }

  private spawnProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    damage: number,
    color = '#38bdf8'
  ): void {
    const pr = this.projectiles[this.projectileCursor];
    this.projectileCursor = (this.projectileCursor + 1) % MAX_PROJECTILES;
    pr.active = true;
    pr.x = x;
    pr.y = y;
    pr.vx = vx;
    pr.vy = vy;
    pr.radius = 5.5;
    pr.damage = damage;
    pr.life = 2.0;
    pr.color = color;
  }

  private spawnPlayerProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    damage: number,
    color: string,
    coreColor: string,
    piercing: boolean,
    killEffect: KillEffectKind,
    applyPoison: boolean,
    applyFrost: boolean,
    applyShock: boolean,
    maxRange: number
  ): void {
    const pr = this.playerProjectiles[this.playerProjectileCursor];
    this.playerProjectileCursor = (this.playerProjectileCursor + 1) % MAX_PLAYER_PROJECTILES;
    const speed = Math.max(120, Math.hypot(vx, vy));
    pr.active = true;
    pr.x = x;
    pr.y = y;
    pr.prevX = x;
    pr.prevY = y;
    pr.vx = vx;
    pr.vy = vy;
    pr.radius = piercing ? 6.2 : 4.6;
    pr.damage = damage;
    pr.life = Math.max(0.25, maxRange / speed);
    pr.color = color;
    pr.coreColor = coreColor;
    pr.piercing = piercing;
    pr.killEffect = killEffect;
    pr.applyPoison = applyPoison;
    pr.applyFrost = applyFrost;
    pr.applyShock = applyShock;
    pr.hitIds.clear();
  }

  private spawnGrenade(
    x: number,
    y: number,
    vx: number,
    vy: number,
    def: ReturnType<typeof getGrenadeDef>,
    damage: number
  ): void {
    const g = this.grenades[this.grenadeCursor];
    this.grenadeCursor = (this.grenadeCursor + 1) % MAX_GRENADES;
    g.active = true;
    g.grenadeId = def.id;
    g.x = x;
    g.y = y;
    g.startX = x;
    g.startY = y;
    g.vx = vx;
    g.vy = vy;
    g.elapsed = 0;
    g.fuseTime = def.fuseTime;
    g.blastRadius = def.blastRadius;
    g.damage = damage;
    g.primaryColor = def.primaryColor;
    g.glowColor = def.glowColor;
    g.killEffect = def.killEffect;
    g.empStun = Boolean(def.empStun);
    g.burnDot = Boolean(def.burnDot);
  }

  private spawnKillBurst(kind: KillEffectKind, x: number, y: number, angle = 0): void {
    const kb = this.killBursts[this.killBurstCursor];
    this.killBurstCursor = (this.killBurstCursor + 1) % MAX_KILL_BURSTS;
    kb.active = true;
    kb.kind = kind;
    kb.x = x;
    kb.y = y;
    kb.age = 0;
    kb.duration = kind === 'void_implosion' || kind === 'solar_nova' ? 0.62 : 0.52;
    kb.seed = Math.random() * Math.PI * 2;
    kb.angle = angle;
    this.lastKillEffect = kind;
  }

  private spawnShockwave(x: number, y: number, maxRadius: number, color: string): void {
    const sw = this.shockwaves[this.shockwaveCursor];
    this.shockwaveCursor = (this.shockwaveCursor + 1) % MAX_SHOCKWAVES;
    sw.active = true;
    sw.x = x;
    sw.y = y;
    sw.radius = 6;
    sw.maxRadius = maxRadius;
    sw.alpha = 0.85;
    sw.color = color;
  }

  private spawnFloatText(x: number, y: number, text: string, color: string): void {
    const ft = this.floatTexts[this.floatTextCursor];
    this.floatTextCursor = (this.floatTextCursor + 1) % MAX_FLOAT_TEXTS;
    ft.active = true;
    ft.x = x;
    ft.y = y;
    ft.vy = -28;
    ft.text = text;
    ft.color = color;
    ft.maxLife = 0.92;
    ft.life = 0.92;
  }

  private triggerAttackInput(): void {
    if (this.phase !== 'playing' || this.shopOpen || this.pendingGameOver) return;
    if (this.mode === 'pvp' && this.pvpRespawnTimer > 0) return;
    this.player.attackBufferTimer = 0.14;
  }

  private update(dt: number): void {
    this.simTime += dt;

    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    this.updateParticles(dt);
    this.updateCasingsAndDecals(dt);
    this.updateShockwaves(dt);
    this.updateKillBursts(dt);
    this.updateFloatTexts(dt);

    // Live animated title screen diorama: explorer stands ready in the cavern with drifting atmosphere & slow camera pan
    if (this.phase === 'title') {
      const pal = getBiomeLightingPalette(this.selectedMap);
      for (const item of this.pickups) {
        item.bobPhase += dt * 2.6;
      }
      // Subtle idle lantern look-around on the explorer
      this.player.aimAngle = -0.35 + Math.sin(this.simTime * 0.55) * 0.42;
      // Offset camera slightly to the left of the explorer so the hero sits cleanly in the right focal third
      // while the left/center-left provides calm negative space for the HOLLOWFLAME title lockup!
      const orbitX = Math.cos(this.simTime * 0.24) * 34 - 92;
      const orbitY = Math.sin(this.simTime * 0.19) * 24 + 8;
      const targetX = this.player.x + orbitX;
      const targetY = this.player.y + orbitY;
      this.camX += (targetX - this.camX) * Math.min(1, dt * 2.4);
      this.camY += (targetY - this.camY) * Math.min(1, dt * 2.4);

      if (!this.lowPowerMode && Math.random() < dt * 11) {
        const fx = this.camX + (Math.random() - 0.5) * this.viewWidth * 0.95;
        const fy = this.camY + (Math.random() - 0.5) * this.viewHeight * 0.85;
        const isSnow = this.selectedMap === 'christmas';
        const p = this.particles[this.particleCursor];
        this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
        p.active = true;
        p.x = fx;
        p.y = isSnow ? this.camY - this.viewHeight * 0.45 : fy;
        p.vx = isSnow ? 14 + Math.random() * 18 : (Math.random() - 0.5) * 14;
        p.vy = isSnow ? 38 + Math.random() * 28 : -10 - Math.random() * 18;
        p.size = 1.4 + Math.random() * 2.0;
        p.maxLife = 2.6 + Math.random() * 1.4;
        p.life = p.maxLife;
        p.color = Math.random() < 0.65 ? pal.ambientMoteColors[0] : pal.ambientMoteColors[1];
        p.glow = !isSnow;
        p.drag = 0.995;
      }
      return;
    }

    if (this.slashEffect.active) {
      this.slashEffect.progress += dt / this.slashEffect.duration;
      if (this.slashEffect.progress >= 1) {
        this.slashEffect.active = false;
      }
    }

    if (this.phase !== 'playing' || this.shopOpen) {
      return;
    }

    if (this.pendingGameOver) {
      this.deathDelayTimer -= dt;
      if (this.deathDelayTimer <= 0) {
        this.pendingGameOver = false;
        this.audio.playGameOver();
        this.setPhase('gameover');
      }
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.elapsedRunSeconds += dt;

    if (this.ghostHp > this.player.hp) {
      this.ghostHp = Math.max(this.player.hp, this.ghostHp - dt * 42);
    } else {
      this.ghostHp = this.player.hp;
    }

    this.updateRemotePlayers(dt);
    this.updatePlayer(dt);
    this.updatePlayerProjectiles(dt);
    this.updateGrenades(dt);
    this.updatePickups(dt);

    if (this.mode !== 'pvp') {
      this.updateEnemies(dt);
      this.updateProjectiles(dt);
    }
    this.updateSpawners(dt);

    // Biome-specific ambient environmental particles (dust motes, spores, embers, snow, reactor sparks)
    if (!this.lowPowerMode) {
      const pal = getBiomeLightingPalette(this.selectedMap);
      const rate = this.selectedMap === 'christmas' ? 16 : 9;
      if (Math.random() < dt * rate) {
        const isSnow = this.selectedMap === 'christmas';
        const fx = this.camX + (Math.random() - 0.5) * this.viewWidth * 1.05;
        const fy = isSnow
          ? this.camY - this.viewHeight * 0.55
          : this.camY + (Math.random() - 0.5) * this.viewHeight * 0.95;
        const p = this.particles[this.particleCursor];
        this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
        p.active = true;
        p.x = fx;
        p.y = fy;
        p.vx = isSnow ? 18 + Math.random() * 24 : (Math.random() - 0.5) * 18;
        p.vy = isSnow ? 52 + Math.random() * 44 : -8 - Math.random() * 20;
        p.size = isSnow ? 1.6 + Math.random() * 2.2 : 1.2 + Math.random() * 1.8;
        p.maxLife = isSnow ? 3.2 : 2.1 + Math.random() * 1.2;
        p.life = p.maxLife;
        p.color = Math.random() < 0.65 ? pal.ambientMoteColors[0] : pal.ambientMoteColors[1];
        p.glow = !isSnow;
        p.drag = 0.996;
      }
    }

    const outfit = getOutfitDef(this.inventory.equippedOutfit);
    const nextCam = stepCameraWithLookAhead(
      this.camX,
      this.camY,
      this.camLookX,
      this.camLookY,
      this.player.x,
      this.player.y,
      this.player.vx,
      this.player.vy,
      this.player.aimAngle,
      outfit.speed,
      dt
    );
    this.camX = nextCam.camX;
    this.camY = nextCam.camY;
    this.camLookX = nextCam.lookX;
    this.camLookY = nextCam.lookY;

    // Broadcast local state to multiplayer peers at ~22Hz
    if (this.mode !== 'solo' && this.roomCode) {
      this.callbacks.onLocalStateSync?.({
        x: this.player.x,
        y: this.player.y,
        aimAngle: this.player.aimAngle,
        hp: Math.round(this.player.hp),
        maxHp: this.player.maxHp,
        alive: this.pvpRespawnTimer <= 0 && this.player.hp > 0,
        kills: this.mode === 'pvp' ? this.pvpKills : this.player.kills,
        score: Math.round(this.player.score),
        weaponId: this.inventory.equippedWeapon,
        outfitId: this.inventory.equippedOutfit,
        attackPhase: this.player.attackPhase,
        attackAngle: this.player.attackAngle,
        overdriveActive: this.player.overdriveTimer > 0,
        poisonActive: this.player.buffs.poisonTimer > 0,
      });
    }

    this.callbacks.onFrameBars?.(
      this.player.hp / Math.max(1, this.player.maxHp),
      this.ghostHp / Math.max(1, this.player.maxHp),
      this.player.fuel / this.player.maxFuel
    );

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.08) {
      this.hudSyncAccum = 0;
      this.emitHud(false);
    }
  }

  private updateRemotePlayers(dt: number): void {
    const lerpFactor = Math.min(1, dt * 16);
    for (const peer of this.remotePlayers.values()) {
      peer.x += (peer.targetX - peer.x) * lerpFactor;
      peer.y += (peer.targetY - peer.y) * lerpFactor;
      if (peer.slashTimer > 0) {
        peer.slashTimer = Math.max(0, peer.slashTimer - dt);
      }
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const outfit = getOutfitDef(this.inventory.equippedOutfit);
    const weapon = getWeaponDef(this.inventory.equippedWeapon);

    // PvP Respawn wait state
    if (this.mode === 'pvp' && this.pvpRespawnTimer > 0) {
      this.pvpRespawnTimer = Math.max(0, this.pvpRespawnTimer - dt);
      return;
    }

    // PvP Poison DoT tick on self
    if (this.mode === 'pvp' && this.pvpPoisonTicks > 0) {
      this.pvpPoisonAccum -= dt;
      if (this.pvpPoisonAccum <= 0) {
        this.pvpPoisonAccum = 1.0;
        this.pvpPoisonTicks -= 1;
        p.hp = Math.max(1, p.hp - 6);
        this.spawnParticles(p.x, p.y, 5, '#84cc16', 25, 70, 2, 3.6, 0.25, 0.5, true);
        this.spawnFloatText(p.x, p.y - 16, '-6 VENOM', '#a3e635');
      }
    }

    p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    p.attackBufferTimer = Math.max(0, p.attackBufferTimer - dt);
    p.lanternFlare = Math.max(0, p.lanternFlare - dt * 2.2);
    p.grenadeCooldown = Math.max(0, p.grenadeCooldown - dt);

    // Passive grenade recharge in Modern Tech mode (1 grenade every 11s up to maxGrenadeAmmo)
    if (p.grenadeAmmo < p.maxGrenadeAmmo) {
      p.grenadeRechargeTimer -= dt;
      if (p.grenadeRechargeTimer <= 0) {
        p.grenadeAmmo += 1;
        p.grenadeRechargeTimer = 11.0;
        if (this.realm === 'cyber') {
          this.spawnFloatText(p.x, p.y - 22, '+1 GRENADE', '#67e8f9');
        }
      }
    }

    // Tick Opening 15s Launch Boost-Up offer & active timers
    if (p.startBoostOfferTimer > 0 && !p.startBoostUsed) {
      p.startBoostOfferTimer = Math.max(0, p.startBoostOfferTimer - dt);
    }
    if (p.startBoostTimer > 0) {
      p.startBoostTimer = Math.max(0, p.startBoostTimer - dt);
      const boostDef = p.startBoostKind ? START_BOOST_DEFS[p.startBoostKind] : null;
      if (boostDef && Math.random() < dt * 16) {
        this.spawnParticles(p.x, p.y, 1, boostDef.color, 26, 78, 2.0, 4.0, 0.22, 0.48, true);
      }
      if (p.startBoostTimer <= 0) {
        p.startBoostKind = null;
        this.spawnFloatText(p.x, p.y - 22, 'BOOST ENDED', '#94a3b8');
      }
    }
    const boostMods = getStartBoostModifiers(p.startBoostKind, p.startBoostTimer);

    // Tick Combo & Overdrive timers
    if (p.overdriveTimer > 0) {
      p.overdriveTimer = Math.max(0, p.overdriveTimer - dt);
      if (Math.random() < dt * 18) {
        this.spawnParticles(p.x, p.y, 1, this.realm === 'cyber' ? '#22d3ee' : '#fde047', 24, 65, 2, 3.8, 0.25, 0.55, true);
      }
    }
    if (p.comboTimer > 0) {
      p.comboTimer = Math.max(0, p.comboTimer - dt);
      if (p.comboTimer <= 0) {
        p.comboCount = 0;
      }
    }
    if (p.comboBannerTimer > 0) {
      p.comboBannerTimer = Math.max(0, p.comboBannerTimer - dt);
    }

    // Tick Potion Buff timers
    const prevDoubleHp = p.buffs.doubleHpTimer > 0;
    p.buffs.doubleHpTimer = Math.max(0, p.buffs.doubleHpTimer - dt);
    p.buffs.doublePowerTimer = Math.max(0, p.buffs.doublePowerTimer - dt);
    p.buffs.poisonTimer = Math.max(0, p.buffs.poisonTimer - dt);
    p.buffs.hasteTimer = Math.max(0, p.buffs.hasteTimer - dt);
    p.buffs.lanternSurgeTimer = Math.max(0, p.buffs.lanternSurgeTimer - dt);

    if (prevDoubleHp && p.buffs.doubleHpTimer <= 0) {
      p.maxHp = outfit.maxHp;
      p.hp = Math.min(p.maxHp, p.hp);
      this.ghostHp = Math.min(p.maxHp, this.ghostHp);
      this.spawnFloatText(p.x, p.y - 20, '2x HP ENDED', '#94a3b8');
    }

    // Fuel drains in PvE/Co-Op unless Solar Draught, Infinite-Fuel Launch Boost, or PvP arena
    if (this.mode !== 'pvp' && p.buffs.lanternSurgeTimer <= 0 && !boostMods.infiniteFuel) {
      p.fuel = stepFuel(p.fuel, dt);
    } else if (this.mode === 'pvp' || boostMods.infiniteFuel) {
      p.fuel = p.maxFuel;
    }

    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;

    const combined = combineMoveInput(kx, ky, this.touchMoveX, this.touchMoveY);
    const ix = combined.x;
    const iy = combined.y;

    if (combined.active) {
      p.aimAngle = Math.atan2(iy, ix);
    }

    const hasteMult = p.buffs.hasteTimer > 0 ? 1.42 : 1;
    const overdriveSpeedMult = p.overdriveTimer > 0 ? 1.24 : 1;
    const attackSlow = weapon.combatType === 'melee' && p.attackPhase === 'active' ? 0.76 : 1;
    const totalSpeed =
      outfit.speed * hasteMult * overdriveSpeedMult * boostMods.speedMult * attackSlow;

    const vel = stepPhysicsVelocity(p.vx, p.vy, ix, iy, totalSpeed, dt);
    p.vx = vel.vx;
    p.vy = vel.vy;

    const spring = stepSpringScale(p.scaleX, p.scaleY, p.scaleVelX, p.scaleVelY, dt);
    p.scaleX = spring.scaleX;
    p.scaleY = spring.scaleY;
    p.scaleVelX = spring.velX;
    p.scaleVelY = spring.velY;
    p.recoilOffset *= Math.exp(-18 * dt);
    if (Math.abs(p.recoilOffset) < 0.08) p.recoilOffset = 0;

    const moved = moveWithCollision(
      p.x,
      p.y,
      p.vx * dt,
      p.vy * dt,
      p.radius,
      this.map
    );
    const distMoved = Math.hypot(moved.x - p.x, moved.y - p.y);
    p.x = moved.x;
    p.y = moved.y;
    p.walkPhase += distMoved * 0.14;

    if (distMoved > 0.15) {
      p.footstepDist += distMoved;
      if (p.footstepDist >= 38) {
        p.footstepDist = 0;
        this.audio.playFootstep(this.realm === 'cyber');
        const dustColor =
          this.selectedMap === 'christmas'
            ? '#dbeafe'
            : this.selectedMap === 'basalt'
              ? '#a8765c'
              : this.selectedMap === 'cyber_citadel'
                ? '#47657a'
                : '#8b8378';
        this.spawnParticles(
          p.x - Math.cos(p.aimAngle) * 5,
          p.y + 6,
          2,
          dustColor,
          8,
          28,
          1.4,
          2.8,
          0.18,
          0.38,
          false
        );
      }
    }

    // Jet Headstart Invincible Ram Shield slams mobs on contact!
    if (boostMods.shieldActive && this.mode !== 'pvp') {
      for (const enemy of this.enemies) {
        if (enemy.state === 'dying') continue;
        const edx = enemy.x - p.x;
        const edy = enemy.y - p.y;
        const edist = Math.hypot(edx, edy);
        if (edist < p.radius + enemy.radius + 14 && enemy.hitFlash <= 0) {
          enemy.hp -= 55;
          enemy.hitFlash = 0.24;
          const nx = edist > 0.1 ? edx / edist : 1;
          const ny = edist > 0.1 ? edy / edist : 0;
          const knocked = moveWithCollision(
            enemy.x,
            enemy.y,
            nx * 36,
            ny * 36,
            enemy.radius,
            this.map
          );
          enemy.x = knocked.x;
          enemy.y = knocked.y;
          this.spawnParticles(enemy.x, enemy.y, 10, '#38bdf8', 50, 150, 2, 4, 0.2, 0.42, true);
          if (enemy.hp <= 0) {
            this.handleEnemyKilled(enemy, false, undefined, Math.atan2(ny, nx));
          } else {
            this.audio.playHit(false);
            this.spawnFloatText(enemy.x, enemy.y - 14, 'SHIELD RAM!', '#7dd3fc');
          }
        }
      }
    }

    if (
      (this.touchAttackHeld && this.touchAttackAutoRepeat) ||
      (weapon.combatType === 'ranged' && this.keys.has('Space'))
    ) {
      if (p.attackPhase === 'idle' && p.attackCooldown <= 0) {
        p.attackBufferTimer = 0.14;
      }
    }

    // Ranged Gun / Blaster Firing Path (Modern Tech Weapons)
    if (weapon.combatType === 'ranged') {
      if (p.attackPhase === 'idle' && p.attackCooldown <= 0 && p.attackBufferTimer > 0) {
        p.attackBufferTimer = 0;
        p.attackPhase = 'active';
        p.attackTimer = 0.06;
        p.attackAngle = p.aimAngle;
        p.lanternFlare = Math.min(1, p.lanternFlare + 0.42);

        const isOverdrive = p.overdriveTimer > 0;
        const isPower = p.buffs.doublePowerTimer > 0;
        const isPoison = p.buffs.poisonTimer > 0 || weapon.innateEffect === 'poison';
        const isFrost = weapon.innateEffect === 'frost';
        const isShock = weapon.innateEffect === 'shock';
        const effectiveDamage = Math.round(
          weapon.damage * (isPower ? 2 : 1) * (isOverdrive ? 1.85 : 1) * boostMods.damageMult
        );
        const speed = weapon.projectileSpeed ?? 660;
        const pellets = (weapon.pelletCount ?? 1) + (isOverdrive && weapon.style !== 'arc_railgun' ? 1 : 0);
        const spread = weapon.spreadAngle ?? 0.04;
        const boltColor = isOverdrive
          ? '#fde047'
          : isPoison
            ? '#84cc16'
            : weapon.bladeColor;

        const muzzleX = p.x + Math.cos(p.aimAngle) * 20;
        const muzzleY = p.y + Math.sin(p.aimAngle) * 20;

        for (let k = 0; k < pellets; k++) {
          const offset =
            pellets === 1
              ? (Math.random() - 0.5) * spread
              : ((k / (pellets - 1)) - 0.5) * spread + (Math.random() - 0.5) * 0.03;
          const a = p.aimAngle + offset;
          this.spawnPlayerProjectile(
            muzzleX,
            muzzleY,
            Math.cos(a) * speed,
            Math.sin(a) * speed,
            effectiveDamage,
            boltColor,
            weapon.bladeEdgeColor,
            Boolean(weapon.piercing),
            weapon.killEffect,
            isPoison,
            isFrost,
            isShock,
            weapon.range
          );
        }

        this.spawnParticles(muzzleX, muzzleY, 6, weapon.gemColor, 40, 140, 1.5, 3.2, 0.08, 0.22, true);
        this.audio.playGunshot(weapon.style);
        const shotJuice = computeImpactJuice(weapon.style === 'arc_railgun' ? 'medium' : 'light');
        this.trauma = Math.min(1, this.trauma + shotJuice.traumaDelta * (weapon.style === 'arc_railgun' ? 1 : 0.85));
        p.scaleX = 0.88;
        p.scaleY = 1.12;
        p.recoilOffset = weapon.style === 'arc_railgun' ? 8.5 : 5.0;
        this.spawnShellCasing(
          p.x + Math.cos(p.aimAngle + 0.5) * 6,
          p.y + Math.sin(p.aimAngle + 0.5) * 6,
          p.aimAngle + Math.PI * 0.58,
          weapon.style === 'arc_railgun' || weapon.style === 'cryo_cannon' ? 'plasma' : 'brass',
          weapon.style === 'arc_railgun' || weapon.style === 'cryo_cannon' ? '#67e8f9' : '#e6b44c'
        );

        if (this.mode !== 'solo' && this.roomCode) {
          this.callbacks.onLocalAttackSync?.({
            x: p.x,
            y: p.y,
            angle: p.attackAngle,
            range: Math.min(260, weapon.range * 0.65),
            halfArc: Math.max(0.24, weapon.halfArc),
            damage: effectiveDamage,
            poison: isPoison,
            slashColor: weapon.slashColor,
          });
        }
      } else if (p.attackPhase === 'active') {
        p.attackTimer -= dt;
        if (p.attackTimer <= 0) {
          p.attackPhase = 'idle';
          const hasteCd = p.buffs.hasteTimer > 0 ? 0.6 : 1;
          const odCd = p.overdriveTimer > 0 ? 0.72 : 1;
          p.attackCooldown = weapon.cooldown * hasteCd * odCd * boostMods.cooldownMult;
        }
      }
    } else {
      // Melee Cavern Blade Swing Path
      if (p.attackPhase === 'idle' && p.attackCooldown <= 0 && p.attackBufferTimer > 0) {
        p.attackBufferTimer = 0;
        p.attackPhase = 'windup';
        p.attackTimer = p.buffs.hasteTimer > 0 || boostMods.cooldownMult < 0.8 ? 0.025 : 0.035;
        p.attackAngle = p.aimAngle;
        p.attackComboSign = p.attackComboSign === 1 ? -1 : 1;
        p.hitIdsThisSwing.clear();
        this.audio.playSwing();
      }

      if (p.attackPhase === 'windup') {
        p.attackTimer -= dt;
        if (p.attackTimer <= 0) {
          p.attackPhase = 'active';
          p.attackTimer = 0.12;
          p.lanternFlare = Math.min(1, p.lanternFlare + 0.35);
          p.scaleX = 1.16;
          p.scaleY = 0.86;
          p.recoilOffset = -3.4;

          const isOverdrive = p.overdriveTimer > 0;
          const isPower = p.buffs.doublePowerTimer > 0;
          const isPoison = p.buffs.poisonTimer > 0 || weapon.innateEffect === 'poison';
          const effectiveRange = isOverdrive ? Math.round(weapon.range * 1.2) : weapon.range;
          const effectiveArc = isOverdrive ? Math.min(Math.PI * 0.78, weapon.halfArc * 1.25) : weapon.halfArc;
          const effectiveDamage = Math.round(
            weapon.damage * (isPower ? 2 : 1) * (isOverdrive ? 2 : 1) * boostMods.damageMult
          );
          const effectiveColor = isOverdrive
            ? 'rgba(253, 224, 71, 0.98)'
            : isPoison
              ? 'rgba(132, 204, 22, 0.96)'
              : isPower || p.startBoostKind === 'overcharge'
                ? 'rgba(249, 115, 22, 0.96)'
                : weapon.slashColor;

          this.slashEffect = {
            active: true,
            x: p.x,
            y: p.y,
            angle: p.attackAngle,
            sign: p.attackComboSign,
            progress: 0,
            duration: 0.16,
            range: effectiveRange,
            halfArc: effectiveArc,
            color: effectiveColor,
          };

          if (this.mode !== 'solo' && this.roomCode) {
            this.callbacks.onLocalAttackSync?.({
              x: p.x,
              y: p.y,
              angle: p.attackAngle,
              range: effectiveRange,
              halfArc: effectiveArc,
              damage: effectiveDamage,
              poison: isPoison,
              slashColor: effectiveColor,
            });
          }
        }
      } else if (p.attackPhase === 'active') {
        p.attackTimer -= dt;
        this.slashEffect.x = p.x;
        this.slashEffect.y = p.y;
        if (this.mode !== 'pvp') {
          this.checkPlayerAttackHits();
        }
        if (p.attackTimer <= 0) {
          p.attackPhase = 'recover';
          p.attackTimer = p.buffs.hasteTimer > 0 || boostMods.cooldownMult < 0.8 ? 0.068 : 0.10;
        }
      } else if (p.attackPhase === 'recover') {
        p.attackTimer -= dt;
        if (p.attackTimer <= 0) {
          p.attackPhase = 'idle';
          const hasteCd = p.buffs.hasteTimer > 0 ? 0.55 : 1;
          p.attackCooldown = weapon.cooldown * hasteCd * boostMods.cooldownMult;
        }
      }
    }

    if (p.fuel > 5 && Math.random() < dt * 10) {
      const lx = p.x + Math.cos(p.aimAngle + 0.55) * 14;
      const ly = p.y + Math.sin(p.aimAngle + 0.55) * 14;
      this.spawnParticles(lx, ly, 1, this.realm === 'cyber' ? '#22d3ee' : '#fbbf24', 10, 28, 1.2, 2.2, 0.3, 0.65, true);
    }
  }

  private updatePlayerProjectiles(dt: number): void {
    for (let i = 0; i < MAX_PLAYER_PROJECTILES; i++) {
      const pr = this.playerProjectiles[i];
      if (!pr.active) continue;
      pr.life -= dt;
      if (pr.life <= 0) {
        pr.active = false;
        continue;
      }
      pr.prevX = pr.x;
      pr.prevY = pr.y;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      const col = Math.floor(pr.x / this.map.tileSize);
      const row = Math.floor(pr.y / this.map.tileSize);
      if (isWallTile(this.map, col, row)) {
        pr.active = false;
        this.spawnParticles(pr.x, pr.y, 7, pr.color, 35, 115, 1.5, 3, 0.12, 0.3, true);
        continue;
      }

      if (this.mode === 'pvp') continue;

      for (const enemy of this.enemies) {
        if (enemy.state === 'dying' || pr.hitIds.has(enemy.id)) continue;
        if (Math.hypot(enemy.x - pr.x, enemy.y - pr.y) <= enemy.radius + pr.radius + 3) {
          pr.hitIds.add(enemy.id);
          enemy.hp -= pr.damage;
          enemy.hitFlash = 0.08;
          if (pr.applyPoison) {
            enemy.poisonTimer = 4.5;
            enemy.poisonTickTimer = 0.65;
          }
          if (pr.applyFrost) {
            enemy.chillTimer = 3.2;
          }
          if (pr.applyShock) {
            enemy.stunTimer = Math.max(enemy.stunTimer ?? 0, 0.25);
          }

          const len = Math.max(1, Math.hypot(pr.vx, pr.vy));
          const kb = enemy.kind === 'apex_juggernaut' ? 5 : 11;
          const pushed = moveWithCollision(
            enemy.x,
            enemy.y,
            (pr.vx / len) * kb,
            (pr.vy / len) * kb,
            enemy.radius,
            this.map
          );
          enemy.x = pushed.x;
          enemy.y = pushed.y;

          if (enemy.hp <= 0) {
            this.handleEnemyKilled(enemy, pr.applyPoison, pr.killEffect, Math.atan2(pr.vy, pr.vx));
          } else {
            this.audio.playHit(false);
            this.spawnParticles(pr.x, pr.y, 7, pr.color, 45, 130, 1.6, 3.4, 0.16, 0.38, true);
          }

          if (!pr.piercing) {
            pr.active = false;
            break;
          }
        }
      }
    }
  }

  private updateGrenades(dt: number): void {
    for (let i = 0; i < MAX_GRENADES; i++) {
      const g = this.grenades[i];
      if (!g.active) continue;
      g.elapsed += dt;

      // Apply slight ground air drag & wall ricochet
      const nextX = g.x + g.vx * dt;
      const nextY = g.y + g.vy * dt;
      const colX = Math.floor(nextX / this.map.tileSize);
      const rowY = Math.floor(g.y / this.map.tileSize);
      if (isWallTile(this.map, colX, rowY)) {
        g.vx *= -0.45;
      } else {
        g.x = nextX;
      }
      const colX2 = Math.floor(g.x / this.map.tileSize);
      const rowY2 = Math.floor(nextY / this.map.tileSize);
      if (isWallTile(this.map, colX2, rowY2)) {
        g.vy *= -0.45;
      } else {
        g.y = nextY;
      }

      const damping = Math.pow(0.955, dt * 60);
      g.vx *= damping;
      g.vy *= damping;

      if (Math.random() < dt * 22) {
        this.spawnParticles(g.x, g.y, 1, g.glowColor, 10, 35, 1.2, 2.4, 0.15, 0.35, true);
      }

      if (g.elapsed >= g.fuseTime) {
        this.detonateGrenade(g);
      }
    }
  }

  private detonateGrenade(g: GrenadeEntity): void {
    g.active = false;
    const soundKind =
      g.grenadeId === 'emp_grenade'
        ? 'emp'
        : g.grenadeId === 'thermite_grenade'
          ? 'thermite'
          : 'frag';
    this.audio.playGrenadeExplosion(soundKind);
    const boomJuice = computeImpactJuice('explosion');
    this.trauma = Math.min(1, this.trauma + boomJuice.traumaDelta);
    this.hitstopTimer = Math.max(this.hitstopTimer, boomJuice.hitstopSec);

    this.spawnFloorSplatter('scorch', g.x, g.y, g.blastRadius * 0.44);
    for (let c = 0; c < 5; c++) {
      this.spawnShellCasing(
        g.x,
        g.y,
        (c / 5) * Math.PI * 2 + Math.random() * 0.4,
        'stone',
        this.realm === 'cyber' ? '#64748b' : '#78716c'
      );
    }

    this.spawnShockwave(g.x, g.y, g.blastRadius, g.primaryColor);
    this.spawnShockwave(g.x, g.y, g.blastRadius * 0.62, g.glowColor);
    this.spawnKillBurst(g.killEffect, g.x, g.y, 0);
    this.spawnParticles(g.x, g.y, 28, g.primaryColor, 70, 250, 2.6, 5.8, 0.3, 0.78, true);
    this.spawnParticles(g.x, g.y, 16, g.glowColor, 40, 180, 2, 4.4, 0.25, 0.65, true);

    if (this.mode === 'pvp') return;

    for (const enemy of this.enemies) {
      if (enemy.state === 'dying') continue;
      const dist = Math.hypot(enemy.x - g.x, enemy.y - g.y);
      const dmg = computeGrenadeAoEDamage(dist, g.blastRadius + enemy.radius, g.damage);
      if (dmg <= 0) continue;

      enemy.hp -= dmg;
      enemy.hitFlash = 0.12;
      if (g.empStun) {
        enemy.stunTimer = 3.0;
        this.spawnFloatText(enemy.x, enemy.y - 22, 'EMP STUN!', '#818cf8');
      }
      if (g.burnDot) {
        enemy.poisonTimer = 4.0;
        enemy.poisonTickTimer = 0.55;
      }

      const ang = Math.atan2(enemy.y - g.y, enemy.x - g.x);
      const pushed = moveWithCollision(
        enemy.x,
        enemy.y,
        Math.cos(ang) * 28,
        Math.sin(ang) * 28,
        enemy.radius,
        this.map
      );
      enemy.x = pushed.x;
      enemy.y = pushed.y;

      if (enemy.hp <= 0) {
        this.handleEnemyKilled(enemy, false, g.killEffect, ang);
      } else {
        this.spawnFloatText(enemy.x, enemy.y - 12, `-${dmg}`, g.glowColor);
      }
    }
  }

  private updateKillBursts(dt: number): void {
    for (let i = 0; i < MAX_KILL_BURSTS; i++) {
      const kb = this.killBursts[i];
      if (!kb.active) continue;
      kb.age += dt;
      if (kb.age >= kb.duration) {
        kb.active = false;
      }
    }
  }

  private checkPlayerAttackHits(): void {
    const p = this.player;
    const weapon = getWeaponDef(this.inventory.equippedWeapon);
    const isOverdrive = p.overdriveTimer > 0;
    const isPower = p.buffs.doublePowerTimer > 0;
    const applyPoison = p.buffs.poisonTimer > 0 || weapon.innateEffect === 'poison';
    const applyFrost = weapon.innateEffect === 'frost';

    const boostMods = getStartBoostModifiers(p.startBoostKind, p.startBoostTimer);
    const effectiveDamage = Math.round(
      weapon.damage * (isPower ? 2 : 1) * (isOverdrive ? 2 : 1) * boostMods.damageMult
    );
    const effectiveRange = isOverdrive ? Math.round(weapon.range * 1.2) : weapon.range;
    const effectiveArc = isOverdrive
      ? Math.min(Math.PI * 0.78, weapon.halfArc * 1.25)
      : weapon.halfArc;

    for (const enemy of this.enemies) {
      if (enemy.state === 'dying' || p.hitIdsThisSwing.has(enemy.id)) continue;
      if (
        isPointInAttackArc(
          p.x,
          p.y,
          p.attackAngle,
          enemy.x,
          enemy.y,
          enemy.radius,
          effectiveRange,
          effectiveArc
        )
      ) {
        p.hitIdsThisSwing.add(enemy.id);
        enemy.hp -= effectiveDamage;
        enemy.hitFlash = 0.08;

        if (applyPoison) {
          enemy.poisonTimer = 4.5;
          enemy.poisonTickTimer = 0.65;
        }
        if (applyFrost) {
          enemy.chillTimer = 3.0;
        }

        const angle = Math.atan2(enemy.y - p.y, enemy.x - p.x);
        const kb =
          enemy.kind === 'bat' || enemy.kind === 'elf'
            ? 24
            : enemy.kind === 'zombie' || enemy.kind === 'snowman'
              ? 16
              : 10;
        const pushed = moveWithCollision(
          enemy.x,
          enemy.y,
          Math.cos(angle) * kb,
          Math.sin(angle) * kb,
          enemy.radius,
          this.map
        );
        enemy.x = pushed.x;
        enemy.y = pushed.y;

        if (enemy.hp <= 0) {
          this.handleEnemyKilled(enemy, applyPoison);
        } else {
          const hitJuice = computeImpactJuice('medium');
          this.hitstopTimer = Math.max(this.hitstopTimer, hitJuice.hitstopSec);
          this.trauma = Math.min(1, this.trauma + hitJuice.traumaDelta * 0.65);
          this.audio.playHit(false);
          const hitColor = applyPoison
            ? '#84cc16'
            : applyFrost
              ? '#7dd3fc'
              : enemy.kind === 'zombie'
                ? '#dc2626'
                : enemy.kind === 'robot'
                  ? '#1e293b'
                  : enemy.kind === 'golem'
                    ? '#f59e0b'
                    : '#fb7185';
          this.spawnParticles(
            enemy.x,
            enemy.y,
            8,
            hitColor,
            45,
            130,
            2,
            3.8,
            0.2,
            0.45,
            enemy.kind !== 'zombie'
          );
        }
      }
    }
  }

  private handleEnemyKilled(
    enemy: EnemyEntity,
    killedByPoison: boolean,
    killEffectOverride?: KillEffectKind,
    killAngle = 0
  ): void {
    const p = this.player;
    const mapDef = getMapDef(this.selectedMap);
    const activeWeapon = getWeaponDef(this.inventory.equippedWeapon);
    const killEffect: KillEffectKind = killEffectOverride ?? activeWeapon.killEffect;

    enemy.hp = 0;
    enemy.state = 'dying';
    enemy.hasAttackToken = false;
    enemy.deathTimer = 0.28;
    p.kills += 1;
    this.inventory.totalKills += 1;

    // Trigger signature per-weapon / per-grenade kill visual & audio effect!
    this.spawnKillBurst(killEffect, enemy.x, enemy.y, killAngle);
    this.audio.playKillEffect(killEffect);

    // Combo streak system (Candy-Crush-level addictive dopamine feedback!)
    p.comboCount += 1;
    p.comboTimer = 3.6;
    const callout = getComboCallout(p.comboCount, Boolean(mapDef.isFestive));
    const boostMods = getStartBoostModifiers(p.startBoostKind, p.startBoostTimer);
    if (callout && (p.comboCount === 3 || p.comboCount === 5 || p.comboCount === 8 || p.comboCount === 12 || p.comboCount % 10 === 0)) {
      p.comboBanner = `${p.comboCount}x ${callout}`;
      p.comboBannerTimer = 2.0;
      this.audio.playComboChime(p.comboCount);
      const streakGold = Math.round(Math.min(32, p.comboCount * 2) * boostMods.goldMult);
      this.inventory.coins += streakGold;
      p.runCoins += streakGold;
      this.spawnFloatText(p.x, p.y - 30, `+${streakGold} STREAK GOLD!`, '#fde047');
    }

    // Overdrive Power-Up progression: 20 -> 40 -> 60 -> 80... kills, 15s active!
    const od = advanceOverdriveOnKill(p);
    let overdriveDelta = 0;
    if (od.triggered) {
      overdriveDelta = 1;
      p.overdrivesTriggered += 1;
      p.comboBanner =
        this.realm === 'cyber'
          ? 'NEO-APEX HYPERDRIVE · 15s!'
          : 'HOLLOWFLAME OVERDRIVE · 15s!';
      p.comboBannerTimer = 2.8;
      this.audio.playOverdriveActivate();
      this.spawnShockwave(p.x, p.y, 145, this.realm === 'cyber' ? '#22d3ee' : '#fde047');
      this.spawnParticles(p.x, p.y, 28, this.realm === 'cyber' ? '#22d3ee' : '#fde047', 65, 220, 2.6, 5.4, 0.35, 0.85, true);
      this.spawnFloatText(p.x, p.y - 34, 'OVERDRIVE UNLOCKED (15s)!', '#fef08a');
    }

    const baseBonus =
      enemy.kind === 'apex_juggernaut'
        ? 220
        : enemy.kind === 'golem' || enemy.kind === 'yeti' || enemy.kind === 'cyber_mech'
          ? 160
          : enemy.kind === 'robot' || enemy.kind === 'snowman' || enemy.kind === 'drone'
            ? 135
            : enemy.kind === 'zombie'
              ? 85
              : 65;
    const overdriveScoreMult = p.overdriveTimer > 0 ? 2 : 1;
    const bonus = Math.round(
      baseBonus * mapDef.difficultyMult * overdriveScoreMult * boostMods.scoreMult
    );
    p.score += bonus;
    this.updateBestScore();
    const isHeavyFoe =
      enemy.kind === 'golem' ||
      enemy.kind === 'yeti' ||
      enemy.kind === 'cyber_mech' ||
      enemy.kind === 'apex_juggernaut';
    const killJuice = computeImpactJuice(isHeavyFoe ? 'heavy' : 'medium');
    this.hitstopTimer = Math.max(this.hitstopTimer, killJuice.hitstopSec);
    this.trauma = Math.min(1, this.trauma + killJuice.traumaDelta);
    p.scaleX = killJuice.squashX;
    p.scaleY = killJuice.squashY;

    // Blood for Zombies, Oil for Robots/Cyber mobs, Frost for Christmas Mobs, Poison pool when venom-slain
    const isMech =
      enemy.kind === 'robot' ||
      enemy.kind === 'drone' ||
      enemy.kind === 'cyber_mech' ||
      enemy.kind === 'apex_juggernaut';
    const splatterKind =
      killedByPoison && enemy.kind !== 'zombie' && !isMech
        ? 'poison'
        : getSplatterKindForEnemy(enemy.kind);

    if (splatterKind === 'blood') {
      this.spawnFloorSplatter('blood', enemy.x, enemy.y);
      this.audio.playSplash('blood');
      this.spawnParticles(enemy.x, enemy.y, 16, '#dc2626', 45, 195, 2.5, 5.5, 0.3, 0.75, false);
    } else if (splatterKind === 'oil') {
      this.spawnFloorSplatter('oil', enemy.x, enemy.y);
      this.audio.playSplash('oil');
      this.spawnParticles(enemy.x, enemy.y, 16, '#090a0f', 45, 195, 2.8, 5.8, 0.32, 0.8, false);
      this.spawnParticles(enemy.x, enemy.y, 10, '#22d3ee', 55, 185, 1.5, 3.2, 0.2, 0.5, true);
    } else if (splatterKind === 'frost') {
      this.spawnFloorSplatter('frost', enemy.x, enemy.y);
      this.audio.playSplash('frost');
      this.spawnParticles(enemy.x, enemy.y, 16, '#bae6fd', 45, 190, 2.4, 5.2, 0.3, 0.75, true);
    } else if (splatterKind === 'poison') {
      this.spawnFloorSplatter('poison', enemy.x, enemy.y);
      this.audio.playSplash('poison');
      this.spawnParticles(enemy.x, enemy.y, 16, '#84cc16', 40, 170, 2.4, 5.0, 0.3, 0.75, true);
    } else {
      this.audio.playHit(true);
    }

    this.spawnFloatText(enemy.x, enemy.y - 12, `+${bonus}`, '#fde68a');

    // Loot Drops (dropped coins expire after COIN_DROP_LIFETIME so players must actively snatch them)
    const coinVal = Math.round(COIN_GOLD_VALUE * mapDef.coinMultiplier);
    const roll = Math.random();
    if (
      enemy.kind === 'golem' ||
      enemy.kind === 'robot' ||
      enemy.kind === 'yeti' ||
      enemy.kind === 'cyber_mech' ||
      enemy.kind === 'apex_juggernaut'
    ) {
      this.spawnPickupAt('coin', enemy.x + 12, enemy.y, Math.random(), Math.round(coinVal * 1.6), undefined, COIN_DROP_LIFETIME);
      if (this.selectedMap === 'cyber_citadel' && roll < 0.35) {
        this.spawnPickupAt('grenade_pack', enemy.x - 10, enemy.y, Math.random(), 2);
      } else {
        this.spawnPickupAt(
          roll < 0.5 ? 'potion' : 'crystal',
          enemy.x - 10,
          enemy.y,
          Math.random(),
          undefined,
          pickRandomPotionKind(Math.random())
        );
      }
    } else if (this.selectedMap === 'cyber_citadel' && roll < 0.18) {
      this.spawnPickupAt('grenade_pack', enemy.x, enemy.y, Math.random(), 1);
    } else if (roll < 0.42) {
      this.spawnPickupAt('coin', enemy.x, enemy.y, Math.random(), coinVal, undefined, COIN_DROP_LIFETIME);
    } else if (roll < 0.72) {
      this.spawnPickupAt('crystal', enemy.x, enemy.y);
    } else {
      this.spawnPickupAt('potion', enemy.x, enemy.y, Math.random(), undefined, pickRandomPotionKind(Math.random()));
    }

    const isChristmasMob =
      enemy.kind === 'elf' || enemy.kind === 'snowman' || enemy.kind === 'yeti';
    this.callbacks.onRunProgress?.({
      kills: 1,
      christmasKills: isChristmasMob ? 1 : 0,
      overdrive: overdriveDelta,
    });
    this.saveInventory(true);
    this.emitHud(true);
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    const outfit = getOutfitDef(this.inventory.equippedOutfit);
    const boostMods = getStartBoostModifiers(p.startBoostKind, p.startBoostTimer);

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const item = this.pickups[i];
      item.bobPhase += dt * 3.2;

      if (item.life !== undefined) {
        item.life -= dt;
        if (item.life <= 0) {
          this.pickups.splice(i, 1);
          continue;
        }
      }

      const dist = Math.hypot(item.x - p.x, item.y - p.y);
      const pullRadius =
        item.kind === 'coin'
          ? boostMods.coinPullRadius
          : item.kind === 'crystal' && p.startBoostKind === 'magnet' && p.startBoostTimer > 0
            ? 150
            : 48;
      if (dist < pullRadius && dist > 1) {
        const pullStrength =
          item.kind === 'coin' && p.startBoostKind === 'magnet' && p.startBoostTimer > 0
            ? 4.6
            : item.kind === 'coin'
              ? 2.2
              : 3.4;
        const pull = (pullRadius - dist) * pullStrength * dt;
        item.x += ((p.x - item.x) / dist) * pull;
        item.y += ((p.y - item.y) / dist) * pull;
      }

      const contactPad = item.kind === 'coin' ? 2 : 6;
      if (dist <= p.radius + item.radius + contactPad) {
        if (item.kind === 'grenade_pack') {
          const added = Math.min(p.maxGrenadeAmmo - p.grenadeAmmo, Math.max(1, item.value));
          p.grenadeAmmo = Math.min(p.maxGrenadeAmmo, p.grenadeAmmo + Math.max(1, item.value));
          this.audio.playCoinPickup();
          this.spawnParticles(item.x, item.y, 14, '#22d3ee', 40, 130, 2, 4, 0.2, 0.55, true);
          this.spawnFloatText(
            item.x,
            item.y - 12,
            added > 0 ? `+${added} GRENADE` : 'GRENADES FULL',
            '#67e8f9'
          );
        } else if (item.kind === 'potion') {
          const pKind = item.potionKind ?? 'heal';
          const effect = applyPotionEffect(p, outfit.maxHp, pKind);
          p.score += Math.round(item.value * boostMods.scoreMult);
          p.potionsUsed += 1;
          this.ghostHp = Math.max(this.ghostHp, p.hp);
          this.updateBestScore();
          this.audio.playPotionPickup();
          const pDef = POTION_DEFS[pKind];
          this.spawnShockwave(p.x, p.y, 48, pDef.color);
          this.spawnParticles(item.x, item.y, 18, pDef.color, 45, 150, 2.2, 4.4, 0.25, 0.65, true);
          this.spawnFloatText(item.x, item.y - 14, effect.label, effect.color);
          this.callbacks.onRunProgress?.({ potions: 1 });
        } else {
          const effectivePickup =
            item.kind === 'coin'
              ? { kind: item.kind, value: Math.round(item.value * boostMods.goldMult) }
              : { kind: item.kind, value: Math.round(item.value * boostMods.scoreMult) };
          const res = applyPickupToPlayer(p, effectivePickup);
          this.updateBestScore();
          if (item.kind === 'crystal') {
            this.audio.playCrystalPickup();
            this.spawnParticles(item.x, item.y, 14, '#38bdf8', 40, 140, 2, 4, 0.25, 0.65, true);
            this.spawnFloatText(
              item.x,
              item.y - 10,
              `+${res.scoreAdded} · +${Math.round(res.fuelAdded)}% Fuel`,
              '#7dd3fc'
            );
          } else if (item.kind === 'coin') {
            this.inventory.coins += res.coinsAdded;
            this.saveInventory();
            this.audio.playCoinPickup();
            this.spawnParticles(item.x, item.y, 12, '#facc15', 40, 125, 2, 3.8, 0.25, 0.55, true);
            this.spawnFloatText(
              item.x,
              item.y - 10,
              boostMods.goldMult > 1 ? `+${res.coinsAdded} Gold (2x!)` : `+${res.coinsAdded} Gold`,
              '#fde047'
            );
            this.callbacks.onRunProgress?.({ coins: res.coinsAdded });
          }
        }
        this.pickups.splice(i, 1);
        this.emitHud(true);
      }
    }
  }

  private countActiveAttackTokens(): number {
    let used = 0;
    for (const e of this.enemies) {
      if (e.hasAttackToken) used++;
    }
    return used;
  }

  private updateEnemies(dt: number): void {
    const p = this.player;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.state === 'dying') {
        e.deathTimer -= dt;
        if (e.deathTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Tick Poison DoT, Frost Chill & EMP Stun
      if ((e.stunTimer ?? 0) > 0) {
        e.stunTimer = Math.max(0, (e.stunTimer ?? 0) - dt);
        continue;
      }
      if (e.chillTimer > 0) {
        e.chillTimer = Math.max(0, e.chillTimer - dt);
      }
      if (e.poisonTimer > 0) {
        e.poisonTimer = Math.max(0, e.poisonTimer - dt);
        e.poisonTickTimer -= dt;
        if (e.poisonTickTimer <= 0) {
          e.poisonTickTimer = 0.7;
          const poisonDmg = 14;
          e.hp -= poisonDmg;
          e.hitFlash = 0.05;
          this.spawnParticles(e.x, e.y, 5, '#84cc16', 20, 65, 1.8, 3.6, 0.25, 0.5, true);
          this.spawnFloatText(e.x, e.y - 14, `-${poisonDmg}`, '#a3e635');
          if (e.hp <= 0) {
            this.handleEnemyKilled(e, true);
            continue;
          }
        }
      }

      const effDt = e.chillTimer > 0 ? dt * 0.65 : dt;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy);
      const dirX = dist > 0.001 ? dx / dist : 1;
      const dirY = dist > 0.001 ? dy / dist : 0;

      if (e.kind === 'bat') {
        this.updateBatBehavior(e, effDt, dx, dy, dist, dirX, dirY);
      } else if (e.kind === 'zombie') {
        this.updateZombieBehavior(e, effDt, dx, dy, dist, dirX, dirY);
      } else if (
        e.kind === 'robot' ||
        e.kind === 'snowman' ||
        e.kind === 'elf' ||
        e.kind === 'drone' ||
        e.kind === 'cyber_mech'
      ) {
        this.updateRangedBehavior(e, effDt, dx, dy, dist, dirX, dirY);
      } else {
        this.updateGolemBehavior(e, effDt, dx, dy, dist, dirX, dirY);
      }

      for (let j = i - 1; j >= 0; j--) {
        const other = this.enemies[j];
        if (other.state === 'dying') continue;
        const sdx = e.x - other.x;
        const sdy = e.y - other.y;
        const sdist = Math.hypot(sdx, sdy);
        const minSep = e.radius + other.radius + 4;
        if (sdist > 0.01 && sdist < minSep) {
          const push = (minSep - sdist) * 0.5;
          const nx = sdx / sdist;
          const ny = sdy / sdist;
          const m1 = moveWithCollision(e.x, e.y, nx * push, ny * push, e.radius, this.map);
          e.x = m1.x;
          e.y = m1.y;
        }
      }
    }
  }

  private updateBatBehavior(
    e: EnemyEntity,
    dt: number,
    dx: number,
    dy: number,
    dist: number,
    dirX: number,
    dirY: number
  ): void {
    const p = this.player;
    const canSee = dist < 340 && hasLineOfSight(e.x, e.y, p.x, p.y, this.map);

    if (e.state === 'patrol') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.stateTimer = 1.2 + Math.random() * 1.3;
        e.facingAngle += (Math.random() - 0.5) * 2.4;
      }
      const move = moveWithCollision(
        e.x,
        e.y,
        Math.cos(e.facingAngle) * e.speed * 0.48 * dt,
        Math.sin(e.facingAngle) * e.speed * 0.48 * dt,
        e.radius,
        this.map
      );
      e.x = move.x;
      e.y = move.y;
      if (move.hitWall) e.facingAngle += Math.PI * 0.75;
      if (canSee) e.state = 'chase';
    } else if (e.state === 'chase') {
      e.facingAngle = Math.atan2(dy, dx);
      const perpX = -dirY;
      const perpY = dirX;
      const weave = Math.sin(this.simTime * 8 + e.animSeed) * 0.55;
      const move = moveWithCollision(
        e.x,
        e.y,
        (dirX + perpX * weave) * e.speed * dt,
        (dirY + perpY * weave) * e.speed * dt,
        e.radius,
        this.map
      );
      e.x = move.x;
      e.y = move.y;

      if (dist < 155 && canSee && this.countActiveAttackTokens() < MAX_ATTACK_TOKENS) {
        e.state = 'windup';
        e.stateTimer = 0.35;
        e.hasAttackToken = true;
        e.chargeDirX = dirX;
        e.chargeDirY = dirY;
        this.audio.playBatTelegraph();
      } else if (dist > 440) {
        e.state = 'patrol';
      }
    } else if (e.state === 'windup') {
      e.facingAngle = Math.atan2(dy, dx);
      e.chargeDirX = dirX;
      e.chargeDirY = dirY;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'charge';
        e.stateTimer = 0.34;
      }
    } else if (e.state === 'charge') {
      e.stateTimer -= dt;
      const chargeSpeed = 325;
      const move = moveWithCollision(
        e.x,
        e.y,
        e.chargeDirX * chargeSpeed * dt,
        e.chargeDirY * chargeSpeed * dt,
        e.radius,
        this.map
      );
      e.x = move.x;
      e.y = move.y;

      if (Math.hypot(p.x - e.x, p.y - e.y) <= p.radius + e.radius + 3) {
        this.hurtPlayer(e.damage, e.chargeDirX, e.chargeDirY);
        e.state = 'recover';
        e.stateTimer = 0.55;
        e.hasAttackToken = false;
        return;
      }

      if (move.hitWall || e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = 0.5;
        e.hasAttackToken = false;
      }
    } else if (e.state === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = canSee ? 'chase' : 'patrol';
    }
  }

  private updateZombieBehavior(
    e: EnemyEntity,
    dt: number,
    dx: number,
    dy: number,
    dist: number,
    dirX: number,
    dirY: number
  ): void {
    const p = this.player;
    const aggroRange = 360;

    if (e.state === 'patrol') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.stateTimer = 1.6 + Math.random() * 1.6;
        e.facingAngle += (Math.random() - 0.5) * 2.0;
      }
      const move = moveWithCollision(
        e.x,
        e.y,
        Math.cos(e.facingAngle) * e.speed * 0.42 * dt,
        Math.sin(e.facingAngle) * e.speed * 0.42 * dt,
        e.radius,
        this.map
      );
      e.x = move.x;
      e.y = move.y;
      if (move.hitWall) e.facingAngle += Math.PI * 0.7;
      if (dist < aggroRange && hasLineOfSight(e.x, e.y, p.x, p.y, this.map)) {
        e.state = 'chase';
      }
    } else if (e.state === 'chase') {
      e.facingAngle = Math.atan2(dy, dx);
      const shamble = 0.75 + 0.35 * Math.abs(Math.sin(this.simTime * 5 + e.animSeed));
      const move = moveWithCollision(
        e.x,
        e.y,
        dirX * e.speed * shamble * dt,
        dirY * e.speed * shamble * dt,
        e.radius,
        this.map
      );
      e.x = move.x;
      e.y = move.y;

      if (dist < 82 && this.countActiveAttackTokens() < MAX_ATTACK_TOKENS) {
        e.state = 'windup';
        e.stateTimer = 0.36;
        e.hasAttackToken = true;
        e.chargeDirX = dirX;
        e.chargeDirY = dirY;
        this.audio.playZombieTelegraph();
      } else if (dist > 450) {
        e.state = 'patrol';
      }
    } else if (e.state === 'windup') {
      e.facingAngle = Math.atan2(dy, dx);
      e.chargeDirX = dirX;
      e.chargeDirY = dirY;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'charge';
        e.stateTimer = 0.24;
      }
    } else if (e.state === 'charge') {
      e.stateTimer -= dt;
      const lungeSpeed = 235;
      const move = moveWithCollision(
        e.x,
        e.y,
        e.chargeDirX * lungeSpeed * dt,
        e.chargeDirY * lungeSpeed * dt,
        e.radius,
        this.map
      );
      e.x = move.x;
      e.y = move.y;

      if (Math.hypot(p.x - e.x, p.y - e.y) <= p.radius + e.radius + 4) {
        this.hurtPlayer(e.damage, e.chargeDirX, e.chargeDirY);
        e.state = 'recover';
        e.stateTimer = 0.58;
        e.hasAttackToken = false;
        return;
      }
      if (move.hitWall || e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = 0.52;
        e.hasAttackToken = false;
      }
    } else if (e.state === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = 'chase';
    }
  }

  private updateRangedBehavior(
    e: EnemyEntity,
    dt: number,
    dx: number,
    dy: number,
    dist: number,
    dirX: number,
    dirY: number
  ): void {
    const p = this.player;
    const canSee = dist < 390 && hasLineOfSight(e.x, e.y, p.x, p.y, this.map);
    const isElf = e.kind === 'elf';
    const isSnowman = e.kind === 'snowman';
    const isDrone = e.kind === 'drone';
    const isCyberMech = e.kind === 'cyber_mech';

    if (e.state === 'patrol') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.stateTimer = 1.6 + Math.random() * 1.4;
        e.facingAngle += (Math.random() < 0.5 ? 1 : -1) * (Math.PI * 0.5);
      }
      const move = moveWithCollision(
        e.x,
        e.y,
        Math.cos(e.facingAngle) * e.speed * 0.5 * dt,
        Math.sin(e.facingAngle) * e.speed * 0.5 * dt,
        e.radius,
        this.map
      );
      e.x = move.x;
      e.y = move.y;
      if (move.hitWall) e.facingAngle += Math.PI * 0.5;
      if (canSee) e.state = 'chase';
    } else if (e.state === 'chase') {
      e.facingAngle = Math.atan2(dy, dx);
      const desiredDist = isElf || isDrone ? 150 : 195;
      const moveSign = dist > desiredDist ? 1 : dist < 110 ? -0.6 : 0;
      const strafe =
        isElf || isDrone ? Math.sin(this.simTime * (isDrone ? 9 : 7) + e.animSeed) * 0.75 : 0;
      if (moveSign !== 0 || strafe !== 0) {
        const move = moveWithCollision(
          e.x,
          e.y,
          (dirX * moveSign - dirY * strafe) * e.speed * dt,
          (dirY * moveSign + dirX * strafe) * e.speed * dt,
          e.radius,
          this.map
        );
        e.x = move.x;
        e.y = move.y;
      }

      if (canSee && dist < 340 && this.countActiveAttackTokens() < MAX_ATTACK_TOKENS) {
        e.state = 'windup';
        e.stateTimer = isDrone ? 0.34 : isElf ? 0.42 : isCyberMech ? 0.48 : 0.56;
        e.hasAttackToken = true;
        e.chargeDirX = dirX;
        e.chargeDirY = dirY;
        this.audio.playRobotTelegraph();
      } else if (dist > 470) {
        e.state = 'patrol';
      }
    } else if (e.state === 'windup') {
      e.facingAngle = Math.atan2(dy, dx);
      e.chargeDirX = dirX;
      e.chargeDirY = dirY;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        const boltSpeed = isDrone ? 355 : isCyberMech ? 340 : isElf ? 310 : isSnowman ? 255 : 290;
        const boltColor = isDrone
          ? '#22d3ee'
          : isCyberMech
            ? '#fb923c'
            : isElf
              ? '#f87171'
              : isSnowman
                ? '#bae6fd'
                : '#38bdf8';
        if (isCyberMech) {
          // Twin-barrel plasma salvo for Extreme Cyber-Mech!
          const baseAng = Math.atan2(e.chargeDirY, e.chargeDirX);
          for (const off of [-0.14, 0.14]) {
            const a = baseAng + off;
            this.spawnProjectile(
              e.x + Math.cos(a) * 18,
              e.y + Math.sin(a) * 18,
              Math.cos(a) * boltSpeed,
              Math.sin(a) * boltSpeed,
              e.damage,
              boltColor
            );
          }
        } else {
          this.spawnProjectile(
            e.x + e.chargeDirX * 18,
            e.y + e.chargeDirY * 18,
            e.chargeDirX * boltSpeed,
            e.chargeDirY * boltSpeed,
            e.damage,
            boltColor
          );
        }
        this.audio.playRobotShot();
        e.state = 'recover';
        e.stateTimer = isDrone ? 0.58 : isCyberMech ? 0.72 : isElf ? 0.72 : 0.85;
        e.hasAttackToken = false;
      }
    } else if (e.state === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = canSee ? 'chase' : 'patrol';
    }
  }

  private updateGolemBehavior(
    e: EnemyEntity,
    dt: number,
    dx: number,
    dy: number,
    dist: number,
    dirX: number,
    dirY: number
  ): void {
    const p = this.player;
    const isYeti = e.kind === 'yeti';
    const isJuggernaut = e.kind === 'apex_juggernaut';
    const aggroRange = isJuggernaut ? 380 : 310;
    const slamTriggerRange = isJuggernaut ? 86 : 68;
    const slamHitRadius = isJuggernaut ? 96 : 76;

    if (e.state === 'patrol') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.stateTimer = 2.0 + Math.random() * 2.0;
        e.facingAngle += (Math.random() - 0.5) * 1.8;
      }
      const move = moveWithCollision(
        e.x,
        e.y,
        Math.cos(e.facingAngle) * e.speed * 0.4 * dt,
        Math.sin(e.facingAngle) * e.speed * 0.4 * dt,
        e.radius,
        this.map
      );
      e.x = move.x;
      e.y = move.y;
      if (move.hitWall) e.facingAngle += Math.PI * 0.65;
      if (dist < aggroRange && hasLineOfSight(e.x, e.y, p.x, p.y, this.map)) {
        e.state = 'chase';
      }
    } else if (e.state === 'chase') {
      e.facingAngle = Math.atan2(dy, dx);
      const move = moveWithCollision(
        e.x,
        e.y,
        dirX * e.speed * dt,
        dirY * e.speed * dt,
        e.radius,
        this.map
      );
      e.x = move.x;
      e.y = move.y;

      if (dist <= slamTriggerRange && this.countActiveAttackTokens() < MAX_ATTACK_TOKENS) {
        e.state = 'windup';
        e.stateTimer = isJuggernaut ? 0.5 : 0.58;
        e.hasAttackToken = true;
        this.audio.playGolemTelegraph();
      } else if (dist > 450) {
        e.state = 'patrol';
      }
    } else if (e.state === 'windup') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'slam';
        e.stateTimer = 0.16;
        this.audio.playGolemSlam();
        const slamJuice = computeImpactJuice(isJuggernaut ? 'explosion' : 'heavy');
        this.trauma = Math.min(1, this.trauma + slamJuice.traumaDelta * 0.85);
        this.spawnFloorSplatter('scorch', e.x, e.y, slamHitRadius * 0.36);
        for (let c = 0; c < 4; c++) {
          this.spawnShellCasing(
            e.x,
            e.y,
            (c / 4) * Math.PI * 2 + Math.random() * 0.6,
            'stone',
            isYeti ? '#cbd5e1' : '#78716c'
          );
        }
        this.spawnShockwave(
          e.x,
          e.y,
          slamHitRadius,
          isJuggernaut ? '#38c6d9' : isYeti ? '#38bdf8' : '#e89c31'
        );
        this.spawnParticles(
          e.x,
          e.y,
          18,
          isJuggernaut ? '#fb923c' : isYeti ? '#bae6fd' : '#fb923c',
          50,
          165,
          2.5,
          5.2,
          0.25,
          0.55,
          true
        );

        if (Math.hypot(p.x - e.x, p.y - e.y) <= slamHitRadius + p.radius) {
          this.hurtPlayer(e.damage, dirX, dirY);
        }
      }
    } else if (e.state === 'slam') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = 0.72;
        e.hasAttackToken = false;
      }
    } else if (e.state === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = 'chase';
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const pr = this.projectiles[i];
      if (!pr.active) continue;
      pr.life -= dt;
      if (pr.life <= 0) {
        pr.active = false;
        continue;
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      const col = Math.floor(pr.x / this.map.tileSize);
      const row = Math.floor(pr.y / this.map.tileSize);
      if (isWallTile(this.map, col, row)) {
        pr.active = false;
        this.spawnParticles(pr.x, pr.y, 6, pr.color, 30, 95, 1.5, 3, 0.15, 0.35, true);
        continue;
      }

      if (Math.hypot(p.x - pr.x, p.y - pr.y) <= p.radius + pr.radius) {
        const len = Math.max(1, Math.hypot(pr.vx, pr.vy));
        this.hurtPlayer(pr.damage, pr.vx / len, pr.vy / len);
        pr.active = false;
      }
    }
  }

  private hurtPlayer(rawAmount: number, knockX: number, knockY: number): void {
    const p = this.player;
    const boostMods = getStartBoostModifiers(p.startBoostKind, p.startBoostTimer);
    if (boostMods.shieldActive) {
      this.spawnParticles(p.x, p.y, 8, '#38bdf8', 45, 120, 1.8, 3.5, 0.15, 0.35, true);
      return;
    }
    const outfit = getOutfitDef(this.inventory.equippedOutfit);
    const amount = Math.max(1, Math.round(rawAmount * outfit.damageTakenMult));
    const res = applyDamageToPlayer(p, amount);
    if (!res.applied) return;

    this.audio.playPlayerHurt();
    const hurtJuice = computeImpactJuice('heavy');
    this.hitstopTimer = Math.max(this.hitstopTimer, hurtJuice.hitstopSec);
    this.trauma = Math.min(1, this.trauma + hurtJuice.traumaDelta * 1.2);
    p.scaleX = 0.82;
    p.scaleY = 1.2;
    this.spawnParticles(p.x, p.y, 16, '#ef4444', 55, 165, 2, 4.5, 0.25, 0.55, true);
    this.spawnFloatText(p.x, p.y - 16, `-${amount}`, '#fca5a5');

    const pushed = moveWithCollision(
      p.x,
      p.y,
      knockX * 22,
      knockY * 22,
      p.radius,
      this.map
    );
    p.x = pushed.x;
    p.y = pushed.y;

    if (res.died) {
      this.pendingGameOver = true;
      this.deathDelayTimer = 0.45;
      this.clearInputs();
    }
    this.emitHud(true);
  }

  private updateSpawners(dt: number): void {
    const mapDef = getMapDef(this.selectedMap);

    if (this.mode === 'pvp') {
      // Refresh arena power potions every 6s so PvP stays tactical & action-packed
      this.pickupRefreshTimer -= dt;
      if (this.pickupRefreshTimer <= 0) {
        this.pickupRefreshTimer = 6.0;
        const potionCount = this.pickups.filter((pk) => pk.kind === 'potion').length;
        if (potionCount < 4 && this.map.openTiles.length > 0) {
          const spot = this.map.openTiles[Math.floor(Math.random() * this.map.openTiles.length)];
          this.spawnPickupAt(
            'potion',
            spot.x,
            spot.y,
            Math.random(),
            POTION_SCORE_VALUE,
            pickRandomPotionKind(Math.random())
          );
        }
      }
      return;
    }

    const depth = computeDepthLevel(this.elapsedRunSeconds, this.player.crystals);
    const enemyCap = computeEnemyCap(depth, mapDef.enemyCapBonus);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < enemyCap) {
      this.spawnTimer = Math.max(1.0, (3.2 - depth * 0.22) * mapDef.spawnIntervalScale);
      const candidates = this.map.openTiles.filter((t) => {
        const d = Math.hypot(t.x - this.player.x, t.y - this.player.y);
        return d >= 280 && d <= 640;
      });
      if (candidates.length > 0) {
        const spot = candidates[Math.floor(Math.random() * candidates.length)];
        const kind = pickEnemyKindForMap(mapDef.enemyRoster, Math.random());
        this.spawnEnemyAt(kind, spot.x, spot.y);
      }
    }

    this.pickupRefreshTimer -= dt;
    if (this.pickupRefreshTimer <= 0) {
      this.pickupRefreshTimer = 3.0;
      const crystalCount = this.pickups.filter((pk) => pk.kind === 'crystal').length;
      const coinCount = this.pickups.filter((pk) => pk.kind === 'coin').length;
      const potionCount = this.pickups.filter((pk) => pk.kind === 'potion').length;
      const candidates = this.map.openTiles.filter((t) => {
        const d = Math.hypot(t.x - this.player.x, t.y - this.player.y);
        return d >= 210;
      });
      if (candidates.length > 0) {
        if (crystalCount < 14) {
          const spot = candidates[Math.floor(Math.random() * candidates.length)];
          this.spawnPickupAt('crystal', spot.x, spot.y);
        } else if (coinCount < 9) {
          const spot = candidates[Math.floor(Math.random() * candidates.length)];
          const coinVal = Math.round(COIN_GOLD_VALUE * mapDef.coinMultiplier);
          this.spawnPickupAt('coin', spot.x, spot.y, Math.random(), coinVal);
        } else if (potionCount < 7) {
          const spot = candidates[Math.floor(Math.random() * candidates.length)];
          this.spawnPickupAt(
            'potion',
            spot.x,
            spot.y,
            Math.random(),
            POTION_SCORE_VALUE,
            pickRandomPotionKind(Math.random())
          );
        }
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const damping = Math.pow(p.drag, dt * 60);
      p.vx *= damping;
      p.vy *= damping;
    }
  }

  private updateShockwaves(dt: number): void {
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 11);
      sw.alpha -= dt * 3.1;
      if (sw.alpha <= 0.02) {
        sw.active = false;
      }
    }
  }

  private updateFloatTexts(dt: number): void {
    for (let i = 0; i < MAX_FLOAT_TEXTS; i++) {
      const ft = this.floatTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) {
        ft.active = false;
      }
    }
  }

  private updateBestScore(): void {
    if (this.player.score > this.bestScore) {
      this.bestScore = Math.round(this.player.score);
      try {
        window.localStorage.setItem(STORAGE_BEST_KEY, String(this.bestScore));
      } catch {
        // Ignore storage errors
      }
    }
  }

  private emitHud(force: boolean): void {
    const snap = this.getHudSnapshot();
    const sig = [
      snap.phase,
      snap.realm,
      snap.mode,
      snap.hp,
      snap.maxHp,
      snap.fuel,
      snap.score,
      snap.crystals,
      snap.coins,
      snap.kills,
      snap.grenadeAmmo,
      snap.grenadeCooldown,
      snap.grenadeKey,
      snap.equippedGrenade,
      snap.overdriveKills,
      snap.overdriveThreshold,
      snap.overdriveTimer,
      snap.startBoostKind ?? '',
      snap.startBoostTimer,
      snap.startBoostOfferTimer,
      snap.startBoostAvailable ? 1 : 0,
      snap.comboCount,
      snap.comboBanner,
      snap.pvpKills,
      snap.pvpDeaths,
      snap.pvpRespawnSeconds,
      snap.remotePlayerCount,
      snap.buffs.doubleHpTimer,
      snap.buffs.doublePowerTimer,
      snap.buffs.poisonTimer,
      snap.buffs.hasteTimer,
      snap.buffs.lanternSurgeTimer,
    ].join('|');

    if (force || sig !== this.lastEmittedSig) {
      this.lastEmittedSig = sig;
      this.callbacks.onHudChange(snap);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    const w = this.viewWidth;
    const h = this.viewHeight;
    const zoom = computeViewportZoom(w, h);
    const viewW = w / zoom;
    const viewH = h / zoom;
    const pal = getBiomeLightingPalette(this.selectedMap);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Biome-tinted deep chasm backdrop (zero pure #000000)
    ctx.fillStyle = `rgb(${pal.fogRgb})`;
    ctx.fillRect(0, 0, w, h);

    const shakeMag = this.trauma * this.trauma * 12;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeY = (Math.random() * 2 - 1) * shakeMag;

    const camLeft = this.camX - viewW / 2 + shakeX;
    const camTop = this.camY - viewH / 2 + shakeY;

    // Far parallax atmospheric cavern strata / cyber superstructure
    this.renderParallaxBackdrop(ctx, w, h, camLeft, camTop);

    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-camLeft, -camTop);

    const sx = Math.max(0, Math.floor(camLeft));
    const sy = Math.max(0, Math.floor(camTop));
    const sw = Math.min(this.terrainCanvas.width - sx, Math.ceil(camLeft + viewW) - sx);
    const sh = Math.min(this.terrainCanvas.height - sy, Math.ceil(camTop + viewH) - sy);
    if (sw > 0 && sh > 0) {
      ctx.drawImage(this.terrainCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
    }

    const visMinX = camLeft - 96;
    const visMaxX = camLeft + viewW + 96;
    const visMinY = camTop - 96;
    const visMaxY = camTop + viewH + 96;

    this.renderSplatters(ctx, visMinX, visMaxX, visMinY, visMaxY);
    this.renderCasings(ctx, visMinX, visMaxX, visMinY, visMaxY);
    this.renderShockwaves(ctx);
    this.renderEnemyTelegraphs(ctx, visMinX, visMaxX, visMinY, visMaxY);
    this.renderPickups(ctx, visMinX, visMaxX, visMinY, visMaxY);
    this.renderEnemies(ctx, visMinX, visMaxX, visMinY, visMaxY);
    this.renderProjectiles(ctx);
    this.renderPlayerProjectiles(ctx);
    this.renderGrenades(ctx);
    this.renderRemotePlayers(ctx);
    if (!(this.mode === 'pvp' && this.pvpRespawnTimer > 0)) {
      this.renderPlayer(ctx);
    }
    this.renderSlashArc(ctx);
    this.renderKillBursts(ctx);
    this.renderParticles(ctx, visMinX, visMaxX, visMinY, visMaxY);

    ctx.restore();

    this.renderDarknessMask(ctx, camLeft, camTop, zoom);
    this.renderForegroundSilhouettes(ctx, w, h, camLeft, camTop);
    this.renderPostProcessing(ctx, w, h);

    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-camLeft, -camTop);
    if (this.mode === 'pvp') {
      this.renderPvpRivalCompass(ctx);
    }
    if (this.phase !== 'title') {
      this.renderFloatTexts(ctx);
    }
    ctx.restore();

    ctx.restore();
  }

  private renderParallaxBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camLeft: number,
    camTop: number
  ): void {
    ctx.save();
    const ox = -((camLeft * 0.34) % 240);
    const oy = -((camTop * 0.34) % 240);
    ctx.strokeStyle =
      this.selectedMap === 'cyber_citadel'
        ? 'rgba(56, 198, 217, 0.055)'
        : this.selectedMap === 'fungal'
          ? 'rgba(52, 211, 153, 0.045)'
          : this.selectedMap === 'basalt'
            ? 'rgba(232, 130, 58, 0.05)'
            : 'rgba(186, 166, 138, 0.04)';
    ctx.lineWidth = 1;
    for (let x = ox - 240; x < w + 240; x += 240) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 42, h);
      ctx.stroke();
    }
    for (let y = oy - 240; y < h + 240; y += 240) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderForegroundSilhouettes(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camLeft: number,
    camTop: number
  ): void {
    const pal = getBiomeLightingPalette(this.selectedMap);
    const shiftX = Math.sin(camLeft * 0.0022) * 14;
    const shiftY = Math.cos(camTop * 0.0022) * 10;

    ctx.save();
    ctx.fillStyle = `rgba(${pal.fogRgb}, 0.56)`;

    // Top-right overhanging stalactite / girder silhouette
    ctx.beginPath();
    ctx.moveTo(w + 20, -10);
    ctx.lineTo(w - 150 + shiftX, -10);
    ctx.lineTo(w - 102 + shiftX, 34 + shiftY);
    ctx.lineTo(w - 64 + shiftX, 18 + shiftY);
    ctx.lineTo(w - 30 + shiftX, 66 + shiftY);
    ctx.lineTo(w + 20, 88 + shiftY);
    ctx.closePath();
    ctx.fill();

    // Bottom-left foreground crag silhouette
    ctx.beginPath();
    ctx.moveTo(-20, h + 12);
    ctx.lineTo(148 - shiftX, h + 12);
    ctx.lineTo(92 - shiftX, h - 26 - shiftY);
    ctx.lineTo(44 - shiftX, h - 18 - shiftY);
    ctx.lineTo(16 - shiftX, h - 62 - shiftY);
    ctx.lineTo(-20, h - 76 - shiftY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private renderPostProcessing(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number
  ): void {
    const pal = getBiomeLightingPalette(this.selectedMap);

    // Subtle filmic biome tint pass
    ctx.save();
    ctx.fillStyle = pal.gradeTintRgba;
    ctx.fillRect(0, 0, w, h);

    // Tinted edge vignette (never pure black)
    const vig = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.34,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.74
    );
    vig.addColorStop(0, `rgba(${pal.fogRgb}, 0)`);
    vig.addColorStop(0.75, `rgba(${pal.fogRgb}, 0.16)`);
    vig.addColorStop(1, `rgba(${pal.fogRgb}, 0.52)`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Fast single-blit film grain overlay (avoids slow full-screen pattern fill on software GPUs)
    if (!this.lowPowerMode && this.filmGrainTile) {
      ctx.globalAlpha = this.realm === 'cyber' ? 0.032 : 0.04;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.filmGrainTile, 0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
    }
    ctx.restore();
  }

  private renderCasings(
    ctx: CanvasRenderingContext2D,
    visMinX: number,
    visMaxX: number,
    visMinY: number,
    visMaxY: number
  ): void {
    const shadowCol = formatTintedShadow(this.selectedMap, 0.36);
    for (let i = 0; i < MAX_CASINGS; i++) {
      const c = this.casings[i];
      if (
        !c.active ||
        c.x < visMinX ||
        c.x > visMaxX ||
        c.y < visMinY ||
        c.y > visMaxY
      ) {
        continue;
      }
      ctx.save();
      ctx.globalAlpha = c.alpha;
      // Ground contact shadow beneath bouncing casing
      ctx.fillStyle = shadowCol;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + 1.5, 2.4, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(c.x, c.y - c.z * 0.65);
      ctx.rotate(c.rotation);
      ctx.fillStyle = c.color;
      if (c.kind === 'stone') {
        ctx.fillRect(-2.2, -1.8, 4.4, 3.6);
      } else {
        ctx.fillRect(-2.6, -1.1, 5.2, 2.2);
      }
      ctx.restore();
    }
  }

  private renderSplatters(
    ctx: CanvasRenderingContext2D,
    visMinX: number,
    visMaxX: number,
    visMinY: number,
    visMaxY: number
  ): void {
    const pal = getBiomeLightingPalette(this.selectedMap);
    for (let i = 0; i < MAX_SPLATTERS; i++) {
      const sp = this.splatters[i];
      if (
        !sp.active ||
        sp.x < visMinX ||
        sp.x > visMaxX ||
        sp.y < visMinY ||
        sp.y > visMaxY
      ) {
        continue;
      }

      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.rotation);
      ctx.globalAlpha = sp.alpha;

      if (sp.kind === 'scorch') {
        const scorchGrad = ctx.createRadialGradient(0, 0, sp.radius * 0.12, 0, 0, sp.radius);
        scorchGrad.addColorStop(0, `rgba(${pal.shadowRgb}, 0.84)`);
        scorchGrad.addColorStop(0.58, `rgba(${pal.shadowRgb}, 0.48)`);
        scorchGrad.addColorStop(1, `rgba(${pal.shadowRgb}, 0)`);
        ctx.fillStyle = scorchGrad;
        ctx.beginPath();
        ctx.arc(0, 0, sp.radius, 0, Math.PI * 2);
        ctx.fill();

        // Radial fracture lines
        ctx.strokeStyle =
          this.realm === 'cyber'
            ? 'rgba(56, 198, 217, 0.24)'
            : 'rgba(232, 156, 49, 0.22)';
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 6; k++) {
          const a = sp.seed * 6.28 + (k / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * sp.radius * 0.18, Math.sin(a) * sp.radius * 0.18);
          ctx.lineTo(Math.cos(a) * sp.radius * 0.82, Math.sin(a) * sp.radius * 0.82);
          ctx.stroke();
        }
      } else if (sp.kind === 'blood') {
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.ellipse(0, 0, sp.radius, sp.radius * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#c82828';
        ctx.beginPath();
        ctx.ellipse(-2, -1, sp.radius * 0.72, sp.radius * 0.5, 0.3, 0, Math.PI * 2);
        ctx.fill();

        for (let k = 0; k < 5; k++) {
          const a = sp.seed * 6.28 + k * 1.25;
          const d = sp.radius * (0.85 + (k % 3) * 0.25);
          ctx.beginPath();
          ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 2.2 + (k % 2) * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (sp.kind === 'frost') {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.52)';
        ctx.beginPath();
        ctx.ellipse(0, 0, sp.radius, sp.radius * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(234, 246, 255, 0.72)';
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * sp.radius * 0.9, Math.sin(a) * sp.radius * 0.9);
          ctx.stroke();
        }
      } else if (sp.kind === 'poison') {
        ctx.fillStyle = 'rgba(63, 98, 18, 0.75)';
        ctx.beginPath();
        ctx.ellipse(0, 0, sp.radius, sp.radius * 0.76, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(163, 230, 53, 0.58)';
        ctx.beginPath();
        ctx.ellipse(-2, -1, sp.radius * 0.62, sp.radius * 0.45, 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgb(${pal.shadowRgb})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, sp.radius, sp.radius * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(56, 198, 217, 0.32)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(-3, -2, sp.radius * 0.62, sp.radius * 0.42, -0.35, 0, Math.PI * 1.4);
        ctx.stroke();

        ctx.fillStyle = '#111b28';
        for (let k = 0; k < 5; k++) {
          const a = sp.seed * 6.28 + k * 1.3;
          const d = sp.radius * (0.85 + (k % 2) * 0.32);
          ctx.beginPath();
          ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 2.5 + (k % 2) * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private renderDarknessMask(
    mainCtx: CanvasRenderingContext2D,
    camLeft: number,
    camTop: number,
    zoom: number
  ): void {
    const w = this.viewWidth;
    const h = this.viewHeight;
    const outfit = getOutfitDef(this.inventory.equippedOutfit);
    const pal = getBiomeLightingPalette(this.selectedMap);

    const lanternWorldX = this.player.x + Math.cos(this.player.aimAngle + 0.35) * 10;
    const lanternWorldY = this.player.y + Math.sin(this.player.aimAngle + 0.35) * 10;
    const lx = (lanternWorldX - camLeft) * zoom;
    const ly = (lanternWorldY - camTop) * zoom;

    const overdriveBonus = this.player.overdriveTimer > 0 ? 95 : 0;
    const solarBonus = this.player.buffs.lanternSurgeTimer > 0 ? 135 : 0;
    const startBoostBonus = getStartBoostModifiers(
      this.player.startBoostKind,
      this.player.startBoostTimer
    ).lanternBonus;
    const pvpBonus = this.mode === 'pvp' ? 190 : 0;
    const titleBonus = this.phase === 'title' ? 145 : 0;

    const radius =
      computeLanternRadius(
        this.player.fuel,
        this.player.maxFuel,
        this.simTime,
        this.player.lanternFlare,
        outfit.lanternBonus + overdriveBonus + solarBonus + startBoostBonus + pvpBonus + titleBonus
      ) * zoom;

    const outerOpacity = this.phase === 'title' ? 0.72 : this.mode === 'pvp' ? 0.56 : 0.96;
    const fogGrad = mainCtx.createRadialGradient(lx, ly, radius * 0.16, lx, ly, radius);
    fogGrad.addColorStop(0, `rgba(${pal.fogRgb}, 0)`);
    fogGrad.addColorStop(0.52, `rgba(${pal.fogRgb}, 0.08)`);
    fogGrad.addColorStop(0.82, `rgba(${pal.fogRgb}, ${(0.62 * outerOpacity).toFixed(2)})`);
    fogGrad.addColorStop(1, `rgba(${pal.fogRgb}, ${outerOpacity.toFixed(2)})`);
    mainCtx.fillStyle = fogGrad;
    mainCtx.fillRect(0, 0, w, h);

    // Restrained additive emissive bloom strictly on the actual lantern / tactical optics source
    mainCtx.save();
    mainCtx.globalCompositeOperation = 'lighter';
    const auraColor =
      this.player.overdriveTimer > 0
        ? this.realm === 'cyber'
          ? 'rgba(56, 198, 217, 0.24)'
          : 'rgba(248, 216, 118, 0.22)'
        : this.selectedMap === 'cyber_citadel'
          ? 'rgba(56, 198, 217, 0.16)'
          : this.selectedMap === 'christmas'
            ? 'rgba(186, 230, 253, 0.14)'
            : this.selectedMap === 'fungal'
              ? 'rgba(110, 231, 183, 0.14)'
              : 'rgba(245, 178, 76, 0.16)';
    const warmGlow = mainCtx.createRadialGradient(lx, ly, 4, lx, ly, radius * 0.86);
    warmGlow.addColorStop(0, auraColor);
    warmGlow.addColorStop(
      0.42,
      this.selectedMap === 'cyber_citadel'
        ? 'rgba(56, 198, 217, 0.05)'
        : 'rgba(232, 146, 48, 0.05)'
    );
    warmGlow.addColorStop(1, `rgba(${pal.fogRgb}, 0)`);
    mainCtx.fillStyle = warmGlow;
    mainCtx.beginPath();
    mainCtx.arc(lx, ly, radius * 0.86, 0, Math.PI * 2);
    mainCtx.fill();

    // Subtle emissive bloom around up to 6 visible energy crystals near lantern
    let bloomCount = 0;
    for (const pk of this.pickups) {
      if (bloomCount >= 6) break;
      if (pk.kind !== 'crystal' && pk.kind !== 'potion') continue;
      const px = (pk.x - camLeft) * zoom;
      const py = (pk.y - camTop) * zoom;
      if (px < -60 || px > w + 60 || py < -60 || py > h + 60) continue;
      const distToLantern = Math.hypot(px - lx, py - ly);
      if (distToLantern > radius * 1.05) continue;
      bloomCount += 1;
      const br = (pk.kind === 'crystal' ? 32 : 24) * zoom;
      const g = mainCtx.createRadialGradient(px, py, 2, px, py, br);
      g.addColorStop(
        0,
        pk.kind === 'crystal'
          ? this.realm === 'cyber'
            ? 'rgba(56, 198, 217, 0.14)'
            : 'rgba(125, 211, 252, 0.13)'
          : 'rgba(245, 158, 11, 0.11)'
      );
      g.addColorStop(1, `rgba(${pal.fogRgb}, 0)`);
      mainCtx.fillStyle = g;
      mainCtx.beginPath();
      mainCtx.arc(px, py, br, 0, Math.PI * 2);
      mainCtx.fill();
    }
    mainCtx.restore();

    // Teammate warm glow in Co-Op
    if (this.mode === 'coop') {
      for (const peer of this.remotePlayers.values()) {
        if (!peer.alive) continue;
        const px = (peer.x - camLeft) * zoom;
        const py = (peer.y - camTop) * zoom;
        const g = mainCtx.createRadialGradient(px, py, 6, px, py, 140 * zoom);
        g.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');
        mainCtx.fillStyle = g;
        mainCtx.beginPath();
        mainCtx.arc(px, py, 140 * zoom, 0, Math.PI * 2);
        mainCtx.fill();
      }
    }
  }

  private renderPvpRivalCompass(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    for (const peer of this.remotePlayers.values()) {
      if (!peer.alive) continue;
      const dx = peer.x - p.x;
      const dy = peer.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 85) continue;
      const angle = Math.atan2(dy, dx);
      const ax = p.x + Math.cos(angle) * 44;
      const ay = p.y + Math.sin(angle) * 44;

      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(angle);
      ctx.fillStyle = '#f43f5e';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-5, -5.5);
      ctx.lineTo(-2.5, 0);
      ctx.lineTo(-5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderPickups(
    ctx: CanvasRenderingContext2D,
    visMinX: number,
    visMaxX: number,
    visMinY: number,
    visMaxY: number
  ): void {
    const drawPickupGlow = (
      x: number,
      y: number,
      radius: number,
      innerRgba: string,
      outerRgba: string,
      fastOuterRgba: string
    ) => {
      if (this.lowPowerMode) {
        ctx.fillStyle = fastOuterRgba;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = innerRgba;
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.52, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      const g = ctx.createRadialGradient(x, y, 2, x, y, radius);
      g.addColorStop(0, innerRgba);
      g.addColorStop(1, outerRgba);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    for (const item of this.pickups) {
      if (
        item.x < visMinX ||
        item.x > visMaxX ||
        item.y < visMinY ||
        item.y > visMaxY
      ) {
        continue;
      }
      const bobY = Math.sin(item.bobPhase) * 3.5;
      const x = item.x;
      const y = item.y + bobY;

      if (item.kind === 'crystal') {
        drawPickupGlow(
          x,
          y,
          24,
          'rgba(56, 189, 248, 0.45)',
          'rgba(56, 189, 248, 0)',
          'rgba(56, 189, 248, 0.14)'
        );

        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = '#0284c7';
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -13);
        ctx.lineTo(8, -2);
        ctx.lineTo(5, 11);
        ctx.lineTo(-5, 11);
        ctx.lineTo(-8, -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(4, -2);
        ctx.lineTo(0, 7);
        ctx.lineTo(-4, -2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (item.kind === 'coin') {
        const expiringBlink =
          item.life !== undefined && item.life < 3.0 && Math.floor(this.simTime * 14) % 2 === 0;
        if (expiringBlink) {
          continue;
        }
        drawPickupGlow(
          x,
          y,
          20,
          'rgba(250, 204, 21, 0.42)',
          'rgba(250, 204, 21, 0)',
          'rgba(250, 204, 21, 0.14)'
        );

        const spinScaleX = 0.55 + 0.45 * Math.abs(Math.cos(item.bobPhase * 0.9));
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(spinScaleX, 1);
        ctx.fillStyle = '#eab308';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#a16207';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(-1.2, -3.5, 2.4, 7);
        ctx.restore();
      } else if (item.kind === 'grenade_pack') {
        drawPickupGlow(
          x,
          y,
          24,
          'rgba(34, 211, 238, 0.5)',
          'rgba(34, 211, 238, 0)',
          'rgba(34, 211, 238, 0.16)'
        );
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-8, -9, 16, 18, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(-5, -3, 10, 6);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(-4, -12, 8, 3);
        ctx.font = '800 8.5px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#050509';
        ctx.fillText('GREN', 0.8, 20.8);
        ctx.fillStyle = '#67e8f9';
        ctx.fillText('GREN', 0, 20);
        ctx.restore();
      } else {
        const pKind = item.potionKind ?? 'heal';
        const pDef = POTION_DEFS[pKind];
        const pal = getBiomeLightingPalette(this.selectedMap);
        drawPickupGlow(
          x,
          y,
          25,
          pDef.glowRgba,
          `rgba(${pal.fogRgb}, 0)`,
          pDef.glowRgba
        );

        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = '#d6b287';
        ctx.fillRect(-3, -13, 6, 4);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-4, -10, 8, 3);

        ctx.fillStyle = pDef.color;
        ctx.strokeStyle = pal.highlightHex;
        ctx.lineWidth = 1.5;

        if (pKind === 'double_power' || pKind === 'poison') {
          // Diamond / Alchemical flask shape
          ctx.beginPath();
          ctx.moveTo(0, -7);
          ctx.lineTo(10, 2);
          ctx.lineTo(6, 11);
          ctx.lineTo(-6, 11);
          ctx.lineTo(-10, 2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(0, 3, 9.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(-3, 0, 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Short crisp power tag below potion
        ctx.font = '800 9px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#050509';
        ctx.fillText(pDef.shortLabel, 0.8, 21.8);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(pDef.shortLabel, 0, 21);
        ctx.restore();
      }
    }
  }

  private renderEnemyTelegraphs(
    ctx: CanvasRenderingContext2D,
    visMinX: number,
    visMaxX: number,
    visMinY: number,
    visMaxY: number
  ): void {
    for (const e of this.enemies) {
      if (e.state !== 'windup') continue;
      if (
        e.x < visMinX - 180 ||
        e.x > visMaxX + 180 ||
        e.y < visMinY - 180 ||
        e.y > visMaxY + 180
      ) {
        continue;
      }
      if (e.kind === 'bat') {
        const pulse = 0.4 + 0.4 * Math.sin(this.simTime * 32);
        ctx.strokeStyle = `rgba(244, 63, 94, ${pulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + e.chargeDirX * 125, e.y + e.chargeDirY * 125);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.kind === 'zombie') {
        const pulse = 0.45 + 0.4 * Math.sin(this.simTime * 28);
        ctx.strokeStyle = `rgba(132, 204, 22, ${pulse})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + e.chargeDirX * 72, e.y + e.chargeDirY * 72);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 6, 0, Math.PI * 2);
        ctx.stroke();
      } else if (
        e.kind === 'robot' ||
        e.kind === 'snowman' ||
        e.kind === 'elf' ||
        e.kind === 'drone' ||
        e.kind === 'cyber_mech'
      ) {
        const pulse = 0.55 + 0.45 * Math.sin(this.simTime * 36);
        ctx.strokeStyle =
          e.kind === 'drone'
            ? `rgba(34, 211, 238, ${pulse})`
            : e.kind === 'cyber_mech'
              ? `rgba(251, 146, 60, ${pulse})`
              : e.kind === 'elf'
                ? `rgba(248, 113, 113, ${pulse})`
                : e.kind === 'snowman'
                  ? `rgba(186, 230, 253, ${pulse})`
                  : `rgba(56, 189, 248, ${pulse})`;
        ctx.lineWidth = e.kind === 'cyber_mech' ? 2.4 : 1.8;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + e.chargeDirX * 290, e.y + e.chargeDirY * 290);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        const isYeti = e.kind === 'yeti';
        const isJuggernaut = e.kind === 'apex_juggernaut';
        const slamR = isJuggernaut ? 96 : 76;
        const progress = 1 - Math.max(0, e.stateTimer / (isJuggernaut ? 0.5 : 0.58));
        ctx.fillStyle = isJuggernaut
          ? `rgba(34, 211, 238, ${0.14 + progress * 0.24})`
          : isYeti
            ? `rgba(56, 189, 248, ${0.12 + progress * 0.2})`
            : `rgba(245, 158, 11, ${0.1 + progress * 0.18})`;
        ctx.strokeStyle = isJuggernaut
          ? `rgba(251, 146, 60, ${0.55 + progress * 0.45})`
          : isYeti
            ? `rgba(186, 230, 253, ${0.5 + progress * 0.48})`
            : `rgba(251, 146, 60, ${0.45 + progress * 0.5})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(e.x, e.y, slamR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = isJuggernaut ? '#67e8f9' : isYeti ? '#f0f9ff' : '#fde68a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, slamR * progress, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  private renderEnemies(
    ctx: CanvasRenderingContext2D,
    visMinX: number,
    visMaxX: number,
    visMinY: number,
    visMaxY: number
  ): void {
    const pal = getBiomeLightingPalette(this.selectedMap);
    const hitTint = pal.highlightHex;
    const contactShadow = formatTintedShadow(this.selectedMap, 0.42);
    for (const e of this.enemies) {
      if (e.x < visMinX || e.x > visMaxX || e.y < visMinY || e.y > visMaxY) {
        continue;
      }
      ctx.save();
      ctx.translate(e.x, e.y);

      // Grounded directional contact shadow cast subtly away from player's lantern
      const awayX = e.x - this.player.x;
      const awayY = e.y - this.player.y;
      const awayDist = Math.hypot(awayX, awayY) || 1;
      const shOffX = (awayX / awayDist) * 3.2;
      const shOffY = (awayY / awayDist) * 2.4 + 3.5;
      ctx.fillStyle = contactShadow;
      ctx.beginPath();
      ctx.ellipse(shOffX, shOffY, e.radius * 0.96, e.radius * 0.66, 0, 0, Math.PI * 2);
      ctx.fill();

      if (e.state === 'dying') {
        const t = Math.max(0, e.deathTimer / 0.3);
        ctx.globalAlpha = t;
        ctx.scale(1 + (1 - t) * 0.45, t);
      }

      if (e.kind === 'bat') {
        ctx.rotate(e.facingAngle);
        const flap =
          e.state === 'windup'
            ? -0.45
            : Math.sin(this.simTime * 22 + e.animSeed) * 0.55;
        const bodyFill = e.hitFlash > 0 ? hitTint : e.state === 'windup' ? '#7f1d1d' : '#312e47';

        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#4c1d95';
        ctx.strokeStyle = '#1e1b2e';
        ctx.lineWidth = 1.4;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(0, side * 3);
          ctx.quadraticCurveTo(
            -4 + flap * 6,
            side * (16 + flap * 5),
            -11,
            side * (12 + flap * 4)
          );
          ctx.lineTo(-4, side * 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(0, 0, 9, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(5, -2.8, 1.8, 0, Math.PI * 2);
        ctx.arc(5, 2.8, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'zombie') {
        const wobble = Math.sin(this.simTime * 8 + e.animSeed) * 0.14;
        ctx.rotate(e.facingAngle + wobble);

        ctx.fillStyle = contactShadow;
        ctx.beginPath();
        ctx.ellipse(0, 3, 14, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#65a30d';
        ctx.strokeStyle = '#1a2e05';
        ctx.lineWidth = 1.5;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.roundRect(4, side * 7 - 3, 12, 5.5, 2);
          ctx.fill();
          ctx.stroke();
        }

        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#3f6212';
        ctx.beginPath();
        ctx.ellipse(-1, 0, 10, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#84cc16';
        ctx.beginPath();
        ctx.arc(3, 0, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fef08a';
        ctx.fillRect(6, -3.5, 2.5, 2.2);
        ctx.fillRect(6, 1.3, 2.5, 2.2);
      } else if (e.kind === 'robot') {
        ctx.rotate(e.facingAngle);

        ctx.fillStyle = contactShadow;
        ctx.beginPath();
        ctx.ellipse(0, 3, 17, 15, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#334155';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.8;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.roundRect(-8, side * 11 - 4, 18, 8, 2);
          ctx.fill();
          ctx.stroke();
        }

        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#64748b';
        ctx.beginPath();
        ctx.roundRect(-12, -11, 24, 22, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = e.state === 'windup' ? '#ef4444' : '#38bdf8';
        ctx.fillRect(6, -6, 4.5, 12);

        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.arc(-2, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'elf') {
        // Christmas Mischief Frost Elf
        ctx.rotate(e.facingAngle);
        ctx.fillStyle = contactShadow;
        ctx.beginPath();
        ctx.ellipse(0, 3, 12, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Green festive tunic
        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#15803d';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Red pointed Santa/Elf hat with white pom-pom
        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#dc2626';
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-10, -7);
        ctx.lineTo(-10, 7);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = hitTint;
        ctx.beginPath();
        ctx.arc(-11, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();

        // Glowing golden eyes
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(4, -3.5, 2.6, 2.2);
        ctx.fillRect(4, 1.3, 2.6, 2.2);
      } else if (e.kind === 'snowman') {
        // Christmas Krampus Snowman
        ctx.rotate(e.facingAngle);
        ctx.fillStyle = contactShadow;
        ctx.beginPath();
        ctx.ellipse(0, 4, 16, 15, 0, 0, Math.PI * 2);
        ctx.fill();

        // Snow body
        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#e0f2fe';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Red scarf wrap
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(1, 0, 9.5, 0, Math.PI * 2);
        ctx.stroke();

        // Dark top hat center
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-1, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();

        // Carrot nose pointing forward
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(8, -2.5);
        ctx.lineTo(17, 0);
        ctx.lineTo(8, 2.5);
        ctx.closePath();
        ctx.fill();
      } else if (e.kind === 'yeti') {
        // Christmas Frost Yeti Brute
        const bob = Math.sin(this.simTime * 5 + e.animSeed) * 1.6;
        ctx.rotate(e.facingAngle);

        ctx.fillStyle = contactShadow;
        ctx.beginPath();
        ctx.ellipse(0, 4, 22, 19, 0, 0, Math.PI * 2);
        ctx.fill();

        // Frosted heavy yeti arms
        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#cbd5e1';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.roundRect(4, side * 13 - 5, 14, 10, 4);
          ctx.fill();
          ctx.stroke();
        }

        // Massive white-blue fur torso
        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#e2e8f0';
        ctx.beginPath();
        ctx.arc(0, bob * 0.5, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Icy curved horns
        ctx.fillStyle = '#38bdf8';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(2, side * 10);
          ctx.lineTo(10, side * 18);
          ctx.lineTo(6, side * 8);
          ctx.closePath();
          ctx.fill();
        }

        // Fierce cyan eyes
        ctx.fillStyle = e.state === 'windup' ? '#fde047' : '#0284c7';
        ctx.fillRect(8, -5.5, 4.5, 3.2);
        ctx.fillRect(8, 2.3, 4.5, 3.2);
      } else if (e.kind === 'drone') {
        // Modern Tech Assault Drone (hovering diamond chassis + spinning cyan rotor fins)
        ctx.rotate(e.facingAngle);
        ctx.fillStyle = contactShadow;
        ctx.beginPath();
        ctx.ellipse(0, 6, 13, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        const spin = this.simTime * 18 + e.animSeed;
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.75)';
        ctx.lineWidth = 2;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(-3, side * 11, 4.5, spin, spin + Math.PI * 1.3);
          ctx.stroke();
        }

        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#0f172a';
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.lineTo(0, -10);
        ctx.lineTo(-11, 0);
        ctx.lineTo(0, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = e.state === 'windup' ? '#ef4444' : '#22d3ee';
        ctx.beginPath();
        ctx.arc(4, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'cyber_mech') {
        // Modern Tech Twin-Barrel Cyber-Mech
        ctx.rotate(e.facingAngle);
        ctx.fillStyle = contactShadow;
        ctx.beginPath();
        ctx.ellipse(0, 4, 19, 17, 0, 0, Math.PI * 2);
        ctx.fill();

        // Twin plasma cannons
        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#1e293b';
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 1.5;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.roundRect(4, side * 12 - 3.5, 16, 7, 2);
          ctx.fill();
          ctx.stroke();
        }

        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#334155';
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-14, -13, 26, 26, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = e.state === 'windup' ? '#fde047' : '#f97316';
        ctx.fillRect(6, -7, 4.5, 14);
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(-3, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'apex_juggernaut') {
        // Extreme Boss-tier Apex Juggernaut
        const bob = Math.sin(this.simTime * 6 + e.animSeed) * 1.5;
        ctx.rotate(e.facingAngle);
        ctx.fillStyle = contactShadow;
        ctx.beginPath();
        ctx.ellipse(0, 5, 25, 22, 0, 0, Math.PI * 2);
        ctx.fill();

        // Heavy hydraulic gauntlets
        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#0f172a';
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 2.2;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.roundRect(6, side * 15 - 6, 16, 12, 4);
          ctx.fill();
          ctx.stroke();
        }

        // Hexagonal titanium chassis
        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#1e293b';
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(18, -9 + bob);
        ctx.lineTo(18, 9 + bob);
        ctx.lineTo(4, 20);
        ctx.lineTo(-16, 16);
        ctx.lineTo(-20, 0);
        ctx.lineTo(-16, -16);
        ctx.lineTo(4, -20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Glowing reactor core
        ctx.fillStyle = e.state === 'windup' ? '#fde047' : '#fb923c';
        ctx.beginPath();
        ctx.arc(-1, 0, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(8, -7, 4.5, 14);
      } else {
        // Rock Golem
        const bob = Math.sin(this.simTime * 5 + e.animSeed) * 1.4;
        const lift = e.state === 'windup' ? -4 : 0;
        ctx.rotate(e.facingAngle);

        ctx.fillStyle = contactShadow;
        ctx.beginPath();
        ctx.ellipse(0, 3, 21, 18, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#57534e';
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.roundRect(4 + lift * -1, side * 12 - 5, 13, 10, 3);
          ctx.fill();
          ctx.stroke();
        }

        ctx.fillStyle = e.hitFlash > 0 ? hitTint : '#78716c';
        ctx.beginPath();
        ctx.moveTo(14, -8 + bob);
        ctx.lineTo(14, 8 + bob);
        ctx.lineTo(2, 17);
        ctx.lineTo(-14, 13);
        ctx.lineTo(-16, 0);
        ctx.lineTo(-14, -13);
        ctx.lineTo(2, -17);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = e.state === 'windup' ? '#fde047' : '#f59e0b';
        ctx.beginPath();
        ctx.arc(-1, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fb923c';
        ctx.fillRect(6, -5, 4, 3);
        ctx.fillRect(6, 2, 4, 3);
      }

      // Status aura ring if EMP stunned, poisoned, or chilled
      if ((e.stunTimer ?? 0) > 0) {
        ctx.strokeStyle = 'rgba(129, 140, 248, 0.95)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (e.poisonTimer > 0) {
        ctx.strokeStyle = 'rgba(132, 204, 22, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 3, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.chillTimer > 0) {
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();

      // Dynamic directional lantern rim highlight on silhouettes facing the player's light
      if (e.state !== 'dying' && awayDist < 360) {
        const rimAlpha = Math.max(0.12, 1 - awayDist / 360) * 0.7;
        const toLight = Math.atan2(this.player.y - e.y, this.player.x - e.x);
        ctx.save();
        ctx.globalAlpha = rimAlpha;
        ctx.strokeStyle = pal.rimColor;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * 0.94, toLight - 0.85, toLight + 0.85);
        ctx.stroke();
        ctx.restore();
      }

      if (e.hp < e.maxHp && e.state !== 'dying') {
        const bw =
          e.kind === 'apex_juggernaut'
            ? 44
            : e.kind === 'golem' || e.kind === 'yeti' || e.kind === 'cyber_mech'
              ? 36
              : e.kind === 'robot' || e.kind === 'snowman' || e.kind === 'drone'
                ? 30
                : 24;
        const bx = e.x - bw / 2;
        const by = e.y - e.radius - 11;
        ctx.fillStyle = 'rgba(9, 9, 13, 0.85)';
        ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
        ctx.fillStyle =
          (e.stunTimer ?? 0) > 0
            ? '#818cf8'
            : e.poisonTimer > 0
              ? '#84cc16'
              : e.kind === 'apex_juggernaut' || e.kind === 'cyber_mech'
                ? '#fb923c'
                : e.kind === 'drone'
                  ? '#22d3ee'
                  : e.kind === 'golem'
                    ? '#f59e0b'
                    : e.kind === 'robot' || e.kind === 'yeti' || e.kind === 'snowman'
                      ? '#38bdf8'
                      : e.kind === 'zombie'
                        ? '#84cc16'
                        : '#f43f5e';
        ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 3);
      }
    }
  }

  private renderProjectiles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const pr = this.projectiles[i];
      if (!pr.active) continue;
      ctx.save();
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = getBiomeLightingPalette(this.selectedMap).highlightHex;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderPlayerProjectiles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX_PLAYER_PROJECTILES; i++) {
      const pr = this.playerProjectiles[i];
      if (!pr.active) continue;
      const ang = Math.atan2(pr.vy, pr.vx);
      const len = pr.piercing ? 24 : 13;
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = pr.piercing ? 5.5 : 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(3, 0);
      ctx.stroke();

      ctx.strokeStyle = pr.coreColor;
      ctx.lineWidth = pr.piercing ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.moveTo(-len * 0.72, 0);
      ctx.lineTo(4, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderGrenades(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX_GRENADES; i++) {
      const g = this.grenades[i];
      if (!g.active) continue;
      const progress = Math.min(1, g.elapsed / Math.max(0.1, g.fuseTime));
      const arcH = computeGrenadeArcHeight(progress, 48);

      ctx.save();
      // Ground shadow + expanding blast warning ring
      ctx.fillStyle = formatTintedShadow(this.selectedMap, 0.44);
      ctx.beginPath();
      ctx.ellipse(g.x, g.y + 4, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = g.primaryColor;
      ctx.globalAlpha = 0.25 + progress * 0.55;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.blastRadius * (0.35 + progress * 0.65), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Airborne glowing grenade canister
      ctx.globalAlpha = 1;
      ctx.translate(g.x, g.y - arcH);
      ctx.rotate(g.elapsed * 12);
      ctx.fillStyle = '#111824';
      ctx.strokeStyle = g.primaryColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle =
        Math.floor(g.elapsed * 18) % 2 === 0
          ? getBiomeLightingPalette(this.selectedMap).highlightHex
          : g.glowColor;
      ctx.beginPath();
      ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderKillBursts(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX_KILL_BURSTS; i++) {
      const kb = this.killBursts[i];
      if (!kb.active) continue;
      const t = Math.min(1, kb.age / Math.max(0.05, kb.duration));
      const inv = 1 - t;

      ctx.save();
      ctx.translate(kb.x, kb.y);
      ctx.globalAlpha = inv;

      if (kb.kind === 'forge_sparks') {
        // Anvil Sparks Burst — crisp radiating golden forge streaks
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.2 * inv + 0.6;
        for (let k = 0; k < 8; k++) {
          const a = kb.seed + (k / 8) * Math.PI * 2;
          const r1 = 8 + t * 18;
          const r2 = 16 + t * 34;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
          ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
          ctx.stroke();
        }
      } else if (kb.kind === 'crystal_shatter' || kb.kind === 'cryo_shatter') {
        // Prism Crystal Shatter — spinning faceted cyan ice/crystal shards
        const col = kb.kind === 'cryo_shatter' ? '#67e8f9' : '#38bdf8';
        ctx.fillStyle = col;
        ctx.strokeStyle = '#f0f9ff';
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 6; k++) {
          const a = kb.seed + (k / 6) * Math.PI * 2;
          const d = 10 + t * 34;
          ctx.save();
          ctx.translate(Math.cos(a) * d, Math.sin(a) * d);
          ctx.rotate(a + t * 4);
          ctx.beginPath();
          ctx.moveTo(0, -6 * inv);
          ctx.lineTo(4 * inv, 0);
          ctx.lineTo(0, 6 * inv);
          ctx.lineTo(-4 * inv, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      } else if (kb.kind === 'incinerate' || kb.kind === 'solar_nova') {
        // Blazing Solar / Pyre Flame Ring + Fire Petals
        const maxR = kb.kind === 'solar_nova' ? 76 : 44;
        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, maxR * t + 6);
        grad.addColorStop(0, 'rgba(254, 240, 138, 0.9)');
        grad.addColorStop(0.55, 'rgba(249, 115, 22, 0.65)');
        grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, maxR * t + 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (kb.kind === 'festive_burst') {
        // Peppermint Star Confetti (Red, Green, Gold stars!)
        const colors = ['#ef4444', '#22c55e', '#facc15', '#eaf6ff'];
        for (let k = 0; k < 10; k++) {
          const a = kb.seed + (k / 10) * Math.PI * 2 + t * 0.7;
          const d = 8 + t * 38;
          ctx.fillStyle = colors[k % colors.length];
          ctx.beginPath();
          ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 3.2 * inv + 1, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kb.kind === 'void_implosion') {
        // Gravity Implosion — contracting dark violet vortex + purple shock ring
        const collapseR = Math.max(4, 38 * (1 - t));
        ctx.fillStyle = 'rgba(76, 29, 149, 0.72)';
        ctx.beginPath();
        ctx.arc(0, 0, collapseR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2.8 * inv;
        ctx.beginPath();
        ctx.arc(0, 0, 12 + t * 42, 0, Math.PI * 2);
        ctx.stroke();
      } else if (kb.kind === 'acid_dissolve') {
        // Bubbling Venom Dissolve Rings
        ctx.strokeStyle = '#84cc16';
        ctx.fillStyle = 'rgba(132, 204, 22, 0.45)';
        ctx.lineWidth = 2;
        for (let k = 0; k < 5; k++) {
          const a = kb.seed + k * 1.25;
          const d = 6 + t * 24;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * d, Math.sin(a) * d, (4 + (k % 3) * 2) * inv + 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (kb.kind === 'deep_freeze') {
        // Glacial 6-Spoke Snowflake Nova
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.4 * inv + 0.8;
        const r = 10 + t * 36;
        for (let k = 0; k < 6; k++) {
          const a = kb.seed + (k / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          ctx.stroke();
        }
      } else if (kb.kind === 'soul_reap') {
        // Crimson Soul Spiral — twin swirling crimson crescent arcs
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 3.2 * inv + 1;
        for (let k = 0; k < 2; k++) {
          const start = kb.seed + t * 5 + k * Math.PI;
          ctx.beginPath();
          ctx.arc(0, 0, 10 + t * 34, start, start + Math.PI * 0.72);
          ctx.stroke();
        }
      } else if (
        kb.kind === 'electric_zap' ||
        kb.kind === 'rail_overload' ||
        kb.kind === 'emp_discharge'
      ) {
        // Forked High-Voltage Lightning Arcs
        const boltCount = kb.kind === 'emp_discharge' ? 8 : kb.kind === 'rail_overload' ? 6 : 4;
        const reach = kb.kind === 'emp_discharge' ? 54 : kb.kind === 'rail_overload' ? 48 : 34;
        ctx.strokeStyle = kb.kind === 'rail_overload' ? '#818cf8' : '#22d3ee';
        ctx.lineWidth = 2.4 * inv + 0.8;
        for (let k = 0; k < boltCount; k++) {
          const a = kb.seed + (k / boltCount) * Math.PI * 2;
          const midR = reach * 0.52 * (0.5 + t * 0.5);
          const endR = reach * (0.55 + t * 0.55);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(
            Math.cos(a + 0.22) * midR,
            Math.sin(a + 0.22) * midR
          );
          ctx.lineTo(Math.cos(a) * endR, Math.sin(a) * endR);
          ctx.stroke();
        }
      } else if (kb.kind === 'plasma_vaporize' || kb.kind === 'plasma_explosion') {
        // Cyber Hex / Plasma Vaporize Grid Ring
        const r = 10 + t * (kb.kind === 'plasma_explosion' ? 56 : 36);
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2.6 * inv + 0.8;
        ctx.beginPath();
        for (let k = 0; k <= 6; k++) {
          const a = (k / 6) * Math.PI * 2 + t * 1.4;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else if (kb.kind === 'kinetic_blast') {
        // Directional Orange Shrapnel Cone Blast
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2.6 * inv + 0.8;
        for (let k = -2; k <= 2; k++) {
          const a = kb.angle + k * 0.24;
          const r1 = 6 + t * 14;
          const r2 = 16 + t * 38;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
          ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
          ctx.stroke();
        }
      } else {
        // hyper_meltdown: Magenta + Gold twin shockwave supernova
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 3.2 * inv + 0.8;
        ctx.beginPath();
        ctx.arc(0, 0, 10 + t * 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2 * inv + 0.6;
        ctx.beginPath();
        ctx.arc(0, 0, 6 + t * 28, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private renderRemotePlayers(ctx: CanvasRenderingContext2D): void {
    for (const peer of this.remotePlayers.values()) {
      if (!peer.alive) continue;
      const outfit = getOutfitDef(peer.outfitId);
      const weapon = getWeaponDef(peer.weaponId);

      // Remote slash arc
      if (peer.slashTimer > 0) {
        const progress = 1 - peer.slashTimer / 0.18;
        const alpha = Math.max(0, 1 - progress);
        ctx.save();
        ctx.strokeStyle = peer.slashColor;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 8 * alpha + 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(
          peer.x,
          peer.y,
          peer.slashRange * 0.78,
          peer.attackAngle - peer.slashHalfArc,
          peer.attackAngle + peer.slashHalfArc,
          false
        );
        ctx.stroke();
        ctx.restore();
      }

      this.renderCharacterAvatar(
        ctx,
        peer.x,
        peer.y,
        peer.aimAngle,
        0,
        outfit,
        weapon,
        peer.attackPhase === 'active' ? 1.0 : -0.35,
        false,
        peer.overdriveActive,
        peer.poisonActive,
        this.mode === 'pvp' ? '#f43f5e' : '#38bdf8'
      );

      // Floating nameplate & HP bar
      ctx.save();
      const bw = 38;
      const bx = peer.x - bw / 2;
      const by = peer.y - 26;
      ctx.fillStyle = 'rgba(8, 8, 14, 0.85)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
      ctx.fillStyle = this.mode === 'pvp' ? '#f43f5e' : '#10b981';
      ctx.fillRect(bx, by, bw * Math.max(0, Math.min(1, peer.hp / Math.max(1, peer.maxHp))), 3);

      ctx.font =
        this.realm === 'cyber'
          ? '700 11px "Kode Mono", ui-monospace, monospace'
          : '400 12px "Germania One", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = formatTintedShadow(this.selectedMap, 0.88);
      ctx.fillText(peer.name, peer.x + 1, by - 4);
      ctx.fillStyle = this.mode === 'pvp' ? '#fda4af' : '#7dd3fc';
      ctx.fillText(peer.name, peer.x, by - 5);
      ctx.restore();
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const outfit = getOutfitDef(this.inventory.equippedOutfit);
    const weapon = getWeaponDef(this.inventory.equippedWeapon);

    let bladeOffsetAngle = weapon.combatType === 'ranged' ? 0 : -0.35;
    if (weapon.combatType === 'ranged') {
      bladeOffsetAngle = p.attackPhase === 'active' ? -0.06 : 0;
    } else if (p.attackPhase === 'windup') bladeOffsetAngle = -1.1 * p.attackComboSign;
    else if (p.attackPhase === 'active') bladeOffsetAngle = 1.05 * p.attackComboSign;
    else if (p.attackPhase === 'recover') bladeOffsetAngle = 0.55 * p.attackComboSign;

    ctx.save();
    if (p.invulnTimer > 0 && Math.floor(this.simTime * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    // Active 15-Second Opening Launch Boost-Up Aura
    if (p.startBoostTimer > 0 && p.startBoostKind) {
      const def = START_BOOST_DEFS[p.startBoostKind];
      const pulse = 23 + Math.sin(this.simTime * 12) * 3;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.strokeStyle = def.color;
      ctx.lineWidth = p.startBoostKind === 'headstart' ? 3 : 2.2;
      if (p.startBoostKind === 'magnet') {
        ctx.setLineDash([7, 5]);
        ctx.rotate(this.simTime * 3.2);
      }
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (p.startBoostKind === 'headstart') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.beginPath();
        ctx.arc(0, 0, pulse, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    this.renderCharacterAvatar(
      ctx,
      p.x,
      p.y,
      p.aimAngle,
      p.walkPhase,
      outfit,
      weapon,
      bladeOffsetAngle,
      p.hurtTimer > 0,
      p.overdriveTimer > 0,
      p.buffs.poisonTimer > 0,
      null,
      p.scaleX,
      p.scaleY,
      p.recoilOffset
    );
    ctx.restore();
  }

  private renderCharacterAvatar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    aimAngle: number,
    walkPhase: number,
    outfit: OutfitDef,
    weapon: WeaponDef,
    bladeOffsetAngle: number,
    hurt: boolean,
    overdriveActive: boolean,
    poisonActive: boolean,
    teamRingColor: string | null,
    scaleX = 1,
    scaleY = 1,
    recoilOffset = 0
  ): void {
    const pal = getBiomeLightingPalette(this.selectedMap);
    const breath = 1 + Math.sin(this.simTime * 2.8) * 0.026;
    ctx.save();
    ctx.translate(x, y);

    // Overdrive blazing golden/cyan ring
    if (overdriveActive) {
      const pulse = 20 + Math.sin(this.simTime * 14) * 3;
      ctx.strokeStyle =
        outfit.realm === 'cyber' ? 'rgba(56, 198, 217, 0.92)' : 'rgba(253, 224, 71, 0.9)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.stroke();
    } else if (poisonActive) {
      ctx.strokeStyle = 'rgba(132, 204, 22, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (teamRingColor) {
      ctx.strokeStyle = teamRingColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Grounded biome-tinted contact shadow
    ctx.fillStyle = formatTintedShadow(this.selectedMap, 0.48);
    ctx.beginPath();
    ctx.ellipse(0, 4.5, PLAYER_RADIUS * 1.04, PLAYER_RADIUS * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();

    const walkBob = Math.sin(walkPhase) * 1.8;
    ctx.rotate(aimAngle);
    ctx.scale(scaleX * breath, scaleY * (2 - breath));

    // Cloak & Armor Style Rendering (Cavern + Modern Tech Exo-Suits!)
    const fillCloak = hurt ? '#fca5a5' : outfit.cloakColor;
    const fillHood = hurt ? '#fecaca' : outfit.hoodColor;

    // Flowing back cape or Cyber Jet Thrusters
    if (outfit.realm === 'cyber') {
      ctx.fillStyle = outfit.trimColor;
      ctx.globalAlpha = 0.78;
      ctx.fillRect(-15, -7, 5, 4);
      ctx.fillRect(-15, 3, 5, 4);
      ctx.globalAlpha = 1;
    } else if (
      outfit.style === 'dragonscale' ||
      outfit.style === 'wraith' ||
      outfit.style === 'voidknight' ||
      outfit.style === 'frost_claus'
    ) {
      ctx.fillStyle = outfit.accentColor;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(-6, -11);
      ctx.lineTo(-18 - Math.abs(walkBob), -7);
      ctx.lineTo(-16, 0);
      ctx.lineTo(-18 - Math.abs(walkBob), 7);
      ctx.lineTo(-6, 11);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Shoulder Pauldrons / Torso
    ctx.fillStyle = fillCloak;
    ctx.strokeStyle = outfit.trimColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-2, walkBob * 0.3, 12.5, 14.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Armored pauldrons for heavy & cyber skins
    if (
      outfit.realm === 'cyber' ||
      outfit.style === 'sentinel' ||
      outfit.style === 'voidknight' ||
      outfit.style === 'dragonscale' ||
      outfit.style === 'frost_claus'
    ) {
      ctx.fillStyle = outfit.trimColor;
      ctx.beginPath();
      ctx.arc(-1, -11, 4.4, 0, Math.PI * 2);
      ctx.arc(-1, 11, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Head / Helmet / Santa Hat / Cyber Visor
    ctx.fillStyle = fillHood;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(2, 0, 8.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (outfit.realm === 'cyber') {
      // Glowing cyber tactical visor wrap
      ctx.fillStyle = outfit.trimColor;
      ctx.beginPath();
      ctx.roundRect(4.8, -5.8, 4.2, 11.6, 2);
      ctx.fill();
      ctx.fillStyle = pal.highlightHex;
      ctx.fillRect(6.4, -3.6, 1.4, 7.2);
    } else if (outfit.style === 'santa') {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(4, 0, 4.5, 8.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(5, -7);
      ctx.lineTo(-12, 0);
      ctx.lineTo(5, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.highlightHex;
      ctx.beginPath();
      ctx.arc(-12, 0, 3.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (outfit.style === 'frost_claus') {
      ctx.strokeStyle = '#f0f9ff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(2, 0, 8.8, -Math.PI * 0.65, Math.PI * 0.65);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(4, -5);
      ctx.lineTo(4, 5);
      ctx.closePath();
      ctx.fill();
    } else if (outfit.style === 'dragonscale') {
      ctx.fillStyle = '#fbbf24';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(2, side * 6);
        ctx.lineTo(-8, side * 12);
        ctx.lineTo(-2, side * 4);
        ctx.closePath();
        ctx.fill();
      }
    } else if (outfit.style === 'wraith') {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(6.5, -2.8, 1.8, 0, Math.PI * 2);
      ctx.arc(6.5, 2.8, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (outfit.style === 'voidknight') {
      ctx.fillStyle = '#c4b5fd';
      ctx.fillRect(6, -4.5, 2.4, 9);
    }

    // Lantern or Tactical Shoulder Drone Light in off-hand
    const lx = 11;
    const ly = 8;
    ctx.fillStyle = outfit.realm === 'cyber' ? '#0f172a' : '#451a03';
    ctx.fillRect(lx - 3, ly - 3, 6, 6);
    ctx.fillStyle =
      outfit.realm === 'cyber'
        ? '#22d3ee'
        : overdriveActive
          ? '#fef08a'
          : '#fbbf24';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.4, 0, Math.PI * 2);
    ctx.fill();

    // Subtle directional lantern rim highlight on hood & leading pauldron
    ctx.strokeStyle = pal.rimColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(2, 0, 9.2, -0.3, 1.25);
    ctx.stroke();

    // Redesigned Weapon Rendering (8 Cavern Blades + 6 Cyber Guns & Blasters!) with kickback recoil
    ctx.save();
    ctx.translate(
      (weapon.combatType === 'ranged' ? 8 : 6) - recoilOffset,
      weapon.combatType === 'ranged' ? -5 : -7
    );
    ctx.rotate(bladeOffsetAngle);
    this.renderWeaponSprite(ctx, weapon);
    ctx.restore();

    ctx.restore();
  }

  private renderWeaponSprite(ctx: CanvasRenderingContext2D, weapon: WeaponDef): void {
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = weapon.bladeEdgeColor;

    // Modern Tech Firearms (Guns & Blasters)
    if (weapon.combatType === 'ranged') {
      if (weapon.style === 'pulse_pistol') {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, -2.5, 16, 5);
        ctx.fillStyle = weapon.bladeColor;
        ctx.fillRect(4, -1.2, 10, 2.4);
        ctx.fillStyle = weapon.gemColor;
        ctx.fillRect(14, -1.6, 3.5, 3.2);
      } else if (weapon.style === 'plasma_carbine') {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-3, -3.2, 24, 6.4);
        ctx.fillStyle = weapon.bladeColor;
        ctx.fillRect(4, -1.6, 15, 3.2);
        ctx.strokeRect(-3, -3.2, 24, 6.4);
      } else if (weapon.style === 'scatter_blaster') {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-2, -4.2, 20, 8.4);
        ctx.fillStyle = weapon.bladeColor;
        ctx.fillRect(5, -2.6, 12, 2);
        ctx.fillRect(5, 0.6, 12, 2);
        ctx.fillStyle = '#fed7aa';
        ctx.fillRect(17, -3.2, 3, 6.4);
      } else if (weapon.style === 'arc_railgun') {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-4, -3.4, 30, 6.8);
        ctx.fillStyle = weapon.bladeColor;
        ctx.fillRect(4, -4, 22, 1.8);
        ctx.fillRect(4, 2.2, 22, 1.8);
        ctx.fillStyle = '#e0e7ff';
        ctx.fillRect(10, -1, 16, 2);
      } else if (weapon.style === 'cryo_cannon') {
        ctx.fillStyle = '#164e63';
        ctx.fillRect(-3, -4.4, 24, 8.8);
        ctx.fillStyle = '#67e8f9';
        ctx.beginPath();
        ctx.arc(8, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f0f9ff';
        ctx.fillRect(18, -3, 5, 6);
      } else {
        // hyper_minigun rotary blaster
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(-4, -5, 22, 10);
        ctx.fillStyle = weapon.bladeColor;
        ctx.fillRect(14, -4.2, 12, 2.2);
        ctx.fillRect(14, -1.1, 13, 2.2);
        ctx.fillRect(14, 2, 12, 2.2);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(4, -3, 6, 6);
      }
      return;
    }

    if (weapon.style === 'halberd') {
      ctx.fillStyle = weapon.hiltColor;
      ctx.fillRect(-3, -1.5, 28, 3);
      ctx.fillStyle = weapon.bladeColor;
      ctx.beginPath();
      ctx.moveTo(18, -7);
      ctx.quadraticCurveTo(31, 0, 18, 9);
      ctx.lineTo(15, 3);
      ctx.lineTo(15, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (weapon.style === 'candy_scythe') {
      ctx.fillStyle = weapon.hiltColor;
      ctx.fillRect(-3, -1.6, 26, 3.2);
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#f5efe2';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(20, -2);
      ctx.quadraticCurveTo(31, 2, 23, 14);
      ctx.quadraticCurveTo(23, 5, 16, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(20, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (weapon.style === 'dragon_scythe') {
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(-4, -1.6, 29, 3.2);
      ctx.fillStyle = weapon.bladeColor;
      ctx.strokeStyle = weapon.bladeEdgeColor;
      ctx.beginPath();
      ctx.moveTo(21, -4);
      ctx.quadraticCurveTo(35, 2, 24, 16);
      ctx.quadraticCurveTo(24, 6, 15, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = weapon.gemColor;
      ctx.beginPath();
      ctx.arc(21, -1, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (weapon.style === 'katana') {
      ctx.fillStyle = weapon.hiltColor;
      ctx.fillRect(-3, -1.6, 7, 3.2);
      ctx.fillStyle = weapon.gemColor;
      ctx.fillRect(3, -4, 2.2, 8);
      ctx.fillStyle = weapon.bladeColor;
      ctx.beginPath();
      ctx.moveTo(5, -1.8);
      ctx.quadraticCurveTo(18, -3.5, 31, -0.5);
      ctx.lineTo(28, 1.8);
      ctx.quadraticCurveTo(16, -0.2, 5, 1.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (weapon.style === 'frost_blade') {
      ctx.fillStyle = weapon.hiltColor;
      ctx.fillRect(-2, -2, 6, 4);
      ctx.fillStyle = weapon.gemColor;
      ctx.fillRect(3, -6, 3, 12);
      ctx.fillStyle = weapon.bladeColor;
      ctx.beginPath();
      ctx.moveTo(6, -3.5);
      ctx.lineTo(15, -5.5);
      ctx.lineTo(22, -3);
      ctx.lineTo(31, 0);
      ctx.lineTo(22, 3);
      ctx.lineTo(15, 5.5);
      ctx.lineTo(6, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (weapon.style === 'greatsword') {
      ctx.fillStyle = weapon.hiltColor;
      ctx.fillRect(-2, -2, 6, 4);
      ctx.fillStyle = weapon.gemColor;
      ctx.fillRect(3, -6, 2.6, 12);
      ctx.fillStyle = weapon.bladeColor;
      ctx.beginPath();
      ctx.moveTo(5, -3.8);
      ctx.lineTo(25, -2.6);
      ctx.lineTo(31, 0);
      ctx.lineTo(25, 2.6);
      ctx.lineTo(5, 3.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (weapon.style === 'crystal_twin') {
      ctx.fillStyle = weapon.hiltColor;
      ctx.fillRect(-2, -1.8, 6, 3.6);
      ctx.fillStyle = weapon.bladeColor;
      ctx.beginPath();
      ctx.moveTo(4, -2.5);
      ctx.lineTo(16, -5);
      ctx.lineTo(27, 0);
      ctx.lineTo(16, 5);
      ctx.lineTo(4, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = weapon.hiltColor;
      ctx.fillRect(-2, -1.5, 6, 3);
      ctx.fillStyle = weapon.gemColor;
      ctx.fillRect(3, -4.5, 2, 9);
      ctx.fillStyle = weapon.bladeColor;
      ctx.beginPath();
      ctx.moveTo(5, -2.2);
      ctx.lineTo(19, -1.5);
      ctx.lineTo(24, 0);
      ctx.lineTo(19, 2.2);
      ctx.lineTo(5, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  private renderSlashArc(ctx: CanvasRenderingContext2D): void {
    const s = this.slashEffect;
    if (!s.active) return;

    const alpha = Math.max(0, 1 - s.progress);
    const startAngle = s.angle - s.halfArc * s.sign;
    const sweepEnd = startAngle + s.halfArc * 2 * s.sign * Math.min(1, s.progress * 1.45);

    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 11 * alpha + 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.range * 0.78, startAngle, sweepEnd, s.sign < 0);
    ctx.stroke();

    ctx.strokeStyle = getBiomeLightingPalette(this.selectedMap).highlightHex;
    ctx.lineWidth = 3.2 * alpha + 1;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.range * 0.85, startAngle, sweepEnd, s.sign < 0);
    ctx.stroke();
    ctx.restore();
  }

  private renderParticles(
    ctx: CanvasRenderingContext2D,
    visMinX: number,
    visMaxX: number,
    visMinY: number,
    visMaxY: number
  ): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (
        !p.active ||
        p.x < visMinX ||
        p.x > visMaxX ||
        p.y < visMinY ||
        p.y > visMaxY
      ) {
        continue;
      }
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private renderShockwaves(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderFloatTexts(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.font =
      this.realm === 'cyber'
        ? '700 13px "Kode Mono", ui-monospace, monospace'
        : '400 15px "Germania One", Georgia, serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < MAX_FLOAT_TEXTS; i++) {
      const ft = this.floatTexts[i];
      if (!ft.active) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.fillStyle = formatTintedShadow(this.selectedMap, 0.9);
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    // Do not hijack typing inside inputs (e.g. multiplayer room code / player name)
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === 'KeyB' && !e.repeat && (this.phase === 'playing' || this.phase === 'title')) {
      this.callbacks.onToggleShop?.();
      return;
    }

    if (this.shopOpen) {
      if (e.code === 'Escape' && !e.repeat) {
        this.callbacks.onToggleShop?.();
      }
      return;
    }

    if (this.phase === 'playing') {
      this.audio.unlock();
      this.keys.add(e.code);
      if (e.code === 'Space' && !e.repeat) {
        this.triggerAttackInput();
      }
      if (e.code === this.grenadeKey && !e.repeat) {
        this.triggerGrenadeThrow();
      }
      if (!e.repeat && this.player.startBoostOfferTimer > 0 && !this.player.startBoostUsed) {
        if (e.code === 'Digit1') this.activateStartBoost('headstart');
        else if (e.code === 'Digit2') this.activateStartBoost('magnet');
        else if (e.code === 'Digit3') this.activateStartBoost('overcharge');
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        this.pauseGame();
      }
      if (e.code === 'KeyM' && !e.repeat) {
        this.toggleMute();
      }
      if (e.code === 'KeyR' && !e.repeat && this.mode === 'solo') {
        this.startGame(true);
      }
    } else if (this.phase === 'paused') {
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        this.resumeGame();
      }
    } else if (this.phase === 'title') {
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat && this.mode === 'solo') {
        this.startGame(false);
      }
    } else if (this.phase === 'gameover') {
      if ((e.code === 'Enter' || e.code === 'KeyR') && !e.repeat && this.mode === 'solo') {
        this.startGame(true);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.clearInputs();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearInputs();
    }
  };

  private handleResize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || window.innerWidth));
    const h = Math.max(240, Math.round(rect.height || window.innerHeight));
    const isMobile =
      typeof navigator !== 'undefined' &&
      detectMobilePlatform(navigator.userAgent || '', navigator.maxTouchPoints || 0) !== 'desktop';
    const dpr = resolveTargetDpr(window.devicePixelRatio || 1, this.lowPowerMode, isMobile);

    this.viewWidth = w;
    this.viewHeight = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  };

  private attachListeners(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('orientationchange', this.handleResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('fullscreenchange', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(this.canvas);
    } else {
      window.addEventListener('resize', this.handleResize);
    }
  }

  private detachListeners(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('orientationchange', this.handleResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('fullscreenchange', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('resize', this.handleResize);
  }
}
