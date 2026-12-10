export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'solo' | 'coop' | 'pvp';

export type GameRealm = 'cavern' | 'cyber';

export type MapId = 'obsidian' | 'fungal' | 'basalt' | 'christmas' | 'cyber_citadel';

export type DifficultyTier = 'Normal' | 'Hard' | 'Nightmare' | 'Festive' | 'Extreme';

export type ItemRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'Festive' | 'Cyber';

export type WeaponId =
  | 'pick_sword'
  | 'crystal_cleaver'
  | 'ember_halberd'
  | 'obsidian_greatsword'
  | 'venom_katana'
  | 'dragon_scythe'
  | 'candy_scythe'
  | 'frost_reaver'
  // Modern Tech Weapons (Guns & Blasters)
  | 'pulse_pistol'
  | 'plasma_carbine'
  | 'scatter_blaster'
  | 'arc_railgun'
  | 'cryo_cannon'
  | 'hyper_minigun';

export type WeaponStyle =
  | 'pickblade'
  | 'crystal_twin'
  | 'halberd'
  | 'greatsword'
  | 'katana'
  | 'dragon_scythe'
  | 'candy_scythe'
  | 'frost_blade'
  // Modern Tech Gun Styles
  | 'pulse_pistol'
  | 'plasma_carbine'
  | 'scatter_blaster'
  | 'arc_railgun'
  | 'cryo_cannon'
  | 'hyper_minigun';

export type KillEffectKind =
  | 'forge_sparks'
  | 'crystal_shatter'
  | 'incinerate'
  | 'festive_burst'
  | 'void_implosion'
  | 'acid_dissolve'
  | 'deep_freeze'
  | 'soul_reap'
  | 'electric_zap'
  | 'plasma_vaporize'
  | 'kinetic_blast'
  | 'rail_overload'
  | 'cryo_shatter'
  | 'hyper_meltdown'
  | 'plasma_explosion'
  | 'emp_discharge'
  | 'solar_nova';

export type GrenadeId = 'frag_grenade' | 'emp_grenade' | 'thermite_grenade';

export type OutfitId =
  | 'miners_cloak'
  | 'mossweave_tunic'
  | 'amberforge_coat'
  | 'shadowplate_garb'
  | 'dragon_warden'
  | 'phantom_reaper'
  | 'santa_forge'
  | 'frost_claus'
  // Modern Tech Tactical Exo-Suits
  | 'cyber_recon'
  | 'aegis_tactical'
  | 'neon_vanguard'
  | 'omega_titan';

export type OutfitStyle =
  | 'explorer'
  | 'ranger'
  | 'sentinel'
  | 'voidknight'
  | 'dragonscale'
  | 'wraith'
  | 'santa'
  | 'frost_claus'
  | 'cyber_recon'
  | 'aegis_tactical'
  | 'neon_vanguard'
  | 'omega_titan';

export type EnemyKind =
  | 'bat'
  | 'zombie'
  | 'golem'
  | 'robot'
  | 'elf'
  | 'snowman'
  | 'yeti'
  | 'drone'
  | 'cyber_mech'
  | 'apex_juggernaut';

export type PotionKind =
  | 'heal'
  | 'double_hp'
  | 'double_power'
  | 'poison'
  | 'haste'
  | 'lantern_surge';

export type StartBoostKind = 'headstart' | 'magnet' | 'overcharge';

export interface StartBoostDef {
  kind: StartBoostKind;
  name: string;
  shortLabel: string;
  keyHint: string;
  description: string;
  color: string;
  glowRgba: string;
}

export interface PotionDef {
  kind: PotionKind;
  name: string;
  shortLabel: string;
  color: string;
  glowRgba: string;
  duration: number;
  description: string;
}

export interface GrenadeDef {
  id: GrenadeId;
  name: string;
  rarity: ItemRarity;
  price: number;
  damage: number;
  blastRadius: number;
  fuseTime: number;
  throwSpeed: number;
  primaryColor: string;
  glowColor: string;
  killEffect: KillEffectKind;
  statLabel: string;
  description: string;
  empStun?: boolean;
  burnDot?: boolean;
}

export interface MapDef {
  id: MapId;
  realm: GameRealm;
  name: string;
  difficultyLabel: DifficultyTier;
  difficultyMult: number;
  spawnIntervalScale: number;
  enemyCapBonus: number;
  subtitle: string;
  floorBase: string;
  patchColorA: string;
  patchColorB: string;
  wallFill: string;
  wallEdge: string;
  wallBevel: string;
  accentVein: string | null;
  enemyRoster: EnemyKind[];
  coinMultiplier: number;
  previewImage: string;
  accentHex: string;
  borderPrimary: string;
  borderSecondary: string;
  borderGlowRgba: string;
  titleWallpaper: string;
  titleFocalPosition: string;
  titleAuraColor: string;
  titleScrimTint: string;
  titleMoteColors: [string, string];
  isFestive?: boolean;
  isCyber?: boolean;
}

export interface WeaponDef {
  id: WeaponId;
  realm: GameRealm;
  combatType: 'melee' | 'ranged';
  name: string;
  rarity: ItemRarity;
  style: WeaponStyle;
  killEffect: KillEffectKind;
  killEffectLabel: string;
  price: number;
  damage: number;
  range: number;
  halfArc: number;
  cooldown: number;
  slashColor: string;
  bladeColor: string;
  bladeEdgeColor: string;
  hiltColor: string;
  gemColor: string;
  statLabel: string;
  innateEffect?: 'poison' | 'frost' | 'shock' | null;
  isFestive?: boolean;
  projectileSpeed?: number;
  pelletCount?: number;
  spreadAngle?: number;
  piercing?: boolean;
}

export interface OutfitDef {
  id: OutfitId;
  realm: GameRealm;
  name: string;
  rarity: ItemRarity;
  style: OutfitStyle;
  price: number;
  maxHp: number;
  speed: number;
  damageTakenMult: number;
  lanternBonus: number;
  cloakColor: string;
  hoodColor: string;
  trimColor: string;
  accentColor: string;
  statLabel: string;
  isFestive?: boolean;
}

export type TileKind = 0 | 1; // 0 = floor, 1 = solid cavern wall

export interface CaveMap {
  mapId: MapId;
  cols: number;
  rows: number;
  tileSize: number;
  tiles: Uint8Array;
  floorVariants: Uint8Array;
  spawnX: number;
  spawnY: number;
  spawnPoints?: Array<{ x: number; y: number }>;
  openTiles: Array<{ col: number; row: number; x: number; y: number }>;
}

export type EnemyBehaviorState =
  | 'patrol'
  | 'chase'
  | 'windup'
  | 'charge'
  | 'slam'
  | 'recover'
  | 'dying';

export interface ActivePotionBuffs {
  doubleHpTimer: number;
  doublePowerTimer: number;
  poisonTimer: number;
  hasteTimer: number;
  lanternSurgeTimer: number;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  fuel: number;
  maxFuel: number;
  score: number;
  crystals: number;
  runCoins: number;
  kills: number;
  potionsUsed: number;
  overdrivesTriggered: number;
  aimAngle: number;
  walkPhase: number;
  hurtTimer: number;
  invulnTimer: number;
  attackPhase: 'idle' | 'windup' | 'active' | 'recover';
  attackTimer: number;
  attackCooldown: number;
  attackBufferTimer: number;
  attackComboSign: 1 | -1;
  attackAngle: number;
  hitIdsThisSwing: Set<number>;
  lanternFlare: number;
  buffs: ActivePotionBuffs;
  overdriveTier: number;
  overdriveKills: number;
  overdriveThreshold: number;
  overdriveTimer: number;
  comboCount: number;
  comboTimer: number;
  comboBanner: string;
  comboBannerTimer: number;
  grenadeAmmo: number;
  maxGrenadeAmmo: number;
  grenadeCooldown: number;
  grenadeRechargeTimer: number;
  startBoostKind: StartBoostKind | null;
  startBoostTimer: number;
  startBoostOfferTimer: number;
  startBoostUsed: boolean;
  scaleX: number;
  scaleY: number;
  scaleVelX: number;
  scaleVelY: number;
  recoilOffset: number;
  footstepDist: number;
}

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  state: EnemyBehaviorState;
  stateTimer: number;
  hitFlash: number;
  facingAngle: number;
  chargeDirX: number;
  chargeDirY: number;
  animSeed: number;
  deathTimer: number;
  hasAttackToken: boolean;
  poisonTimer: number;
  poisonTickTimer: number;
  chillTimer: number;
  stunTimer?: number;
}

export interface EnemyProjectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
}

export interface PlayerProjectile {
  active: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
  coreColor: string;
  piercing: boolean;
  killEffect: KillEffectKind;
  applyPoison: boolean;
  applyFrost: boolean;
  applyShock: boolean;
  hitIds: Set<number>;
}

export interface GrenadeEntity {
  active: boolean;
  grenadeId: GrenadeId;
  x: number;
  y: number;
  startX: number;
  startY: number;
  vx: number;
  vy: number;
  elapsed: number;
  fuseTime: number;
  blastRadius: number;
  damage: number;
  primaryColor: string;
  glowColor: string;
  killEffect: KillEffectKind;
  empStun: boolean;
  burnDot: boolean;
}

export interface KillBurstEffect {
  active: boolean;
  kind: KillEffectKind;
  x: number;
  y: number;
  age: number;
  duration: number;
  seed: number;
  angle: number;
}

export type SplatterKind = 'blood' | 'oil' | 'frost' | 'poison' | 'scorch';

export interface FloorSplatter {
  active: boolean;
  kind: SplatterKind;
  x: number;
  y: number;
  radius: number;
  rotation: number;
  seed: number;
  alpha: number;
  age: number;
  maxAge: number;
}

export interface ShellCasing {
  active: boolean;
  kind: 'brass' | 'plasma' | 'stone';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotation: number;
  vRot: number;
  age: number;
  maxAge: number;
  alpha: number;
  color: string;
}

export type PickupKind = 'crystal' | 'potion' | 'coin' | 'grenade_pack';

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  potionKind?: PotionKind;
  x: number;
  y: number;
  radius: number;
  bobPhase: number;
  value: number;
  hueSeed: number;
  life?: number;
  maxLife?: number;
}

export interface SlashArcEffect {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  sign: 1 | -1;
  progress: number;
  duration: number;
  range: number;
  halfArc: number;
  color: string;
}

export interface ShockwaveEffect {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  glow: boolean;
  drag: number;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  weaponId: WeaponId;
  outfitId: OutfitId;
  spawnIndex: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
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
  slashTimer: number;
  slashColor: string;
  slashRange: number;
  slashHalfArc: number;
}

export interface RoomPlayerSummary {
  id: string;
  name: string;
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
}

export interface MultiplayerRoomState {
  code: string;
  mode: 'coop' | 'pvp';
  mapId: MapId;
  mapSeed: number;
  hostId: string;
  started: boolean;
  winnerId: string | null;
  pvpTargetKills: number;
  players: RoomPlayerSummary[];
}

export interface PlayerInventory {
  coins: number;
  ownedWeapons: WeaponId[];
  ownedOutfits: OutfitId[];
  equippedWeapon: WeaponId;
  equippedOutfit: OutfitId;
  ownedGrenades: GrenadeId[];
  equippedGrenade: GrenadeId;
  totalKills: number;
  pvpWins: number;
  dailyStreak: number;
  lastDailyClaim: string;
}

export interface BountyQuest {
  id: string;
  title: string;
  kind: 'kills' | 'coins' | 'potions' | 'overdrive' | 'christmas_kills';
  target: number;
  progress: number;
  rewardCoins: number;
  claimed: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  realm: GameRealm;
  mode: GameMode;
  hp: number;
  maxHp: number;
  ghostHp: number;
  fuel: number;
  maxFuel: number;
  score: number;
  bestScore: number;
  crystals: number;
  coins: number;
  runCoins: number;
  kills: number;
  totalKills: number;
  pvpKills: number;
  pvpDeaths: number;
  pvpTargetKills: number;
  pvpWinnerName: string | null;
  pvpRespawnSeconds: number;
  depthLevel: number;
  elapsedSeconds: number;
  muted: boolean;
  selectedMap: MapId;
  equippedWeapon: WeaponId;
  equippedOutfit: OutfitId;
  equippedGrenade: GrenadeId;
  ownedWeapons: WeaponId[];
  ownedOutfits: OutfitId[];
  ownedGrenades: GrenadeId[];
  grenadeAmmo: number;
  maxGrenadeAmmo: number;
  grenadeCooldown: number;
  grenadeKey: string;
  overdriveTier: number;
  overdriveKills: number;
  overdriveThreshold: number;
  overdriveTimer: number;
  overdriveActive: boolean;
  startBoostKind: StartBoostKind | null;
  startBoostTimer: number;
  startBoostOfferTimer: number;
  startBoostAvailable: boolean;
  buffs: ActivePotionBuffs;
  comboCount: number;
  comboBanner: string;
  remotePlayerCount: number;
  roomCode: string | null;
}

export type TouchVisibilityMode = 'auto' | 'on' | 'off';
export type JoystickMode = 'fixed' | 'floating';
export type AttackTriggerMode = 'hold' | 'tap';
export type GraphicsQuality = 'auto' | 'low' | 'high';

export interface TouchControlSettings {
  visibility: TouchVisibilityMode;
  joystickSize: number; // 88..156 px
  joystickSensitivity: number; // 0.5..2.0
  joystickMode: JoystickMode;
  attackSize: number; // 56..104 px
  attackMode: AttackTriggerMode;
  opacity: number; // 0.3..1.0
  swapHands: boolean;
  graphicsQuality: GraphicsQuality;
  grenadeKey: string; // 'KeyG' | 'KeyQ' | 'KeyE' | 'KeyF' | 'ShiftLeft'
}

export type PlayerActivityStatus = 'lobby' | 'playing' | 'in_room' | 'offline';
export type AoeLocationSource = 'beacon' | 'gps';
export type GpsPermissionState = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';

export interface PlayerSocialProfile {
  uniqueId: string; // e.g. HF-7K3P-9M2X
  username: string;
  aoeEnabled: boolean;
  radiusKm: number; // 1 | 5 | 25 | 100
  locationSource: AoeLocationSource;
  gpsOnly: boolean;
  sectorId: string;
  lat: number;
  lng: number;
  accuracyMeters: number | null;
}

export interface NearbyPlayerSummary {
  uniqueId: string;
  username: string;
  status: PlayerActivityStatus;
  mapId: MapId;
  mode: GameMode;
  realm: GameRealm;
  roomCode: string | null;
  weaponId: WeaponId;
  outfitId: OutfitId;
  distanceKm: number;
  bearingDeg: number;
  locationSource: AoeLocationSource;
  isFriend: boolean;
}

export interface FriendSummary {
  uniqueId: string;
  username: string;
  online: boolean;
  status: PlayerActivityStatus;
  mapId: MapId;
  mode: GameMode;
  realm: GameRealm;
  roomCode: string | null;
  weaponId: WeaponId;
  outfitId: OutfitId;
  distanceKm: number | null;
}

export interface FriendRequestSummary {
  fromUniqueId: string;
  fromUsername: string;
  toUniqueId: string;
  toUsername: string;
  createdAt: number;
}

export interface PlayRequestSummary {
  id: string;
  fromUniqueId: string;
  fromUsername: string;
  toUniqueId: string;
  toUsername: string;
  mode: 'coop' | 'pvp';
  mapId: MapId;
  distanceKm: number | null;
  createdAt: number;
  expiresAt: number;
}

export interface SocialStateSnapshot {
  friends: FriendSummary[];
  incomingFriendRequests: FriendRequestSummary[];
  outgoingFriendRequests: FriendRequestSummary[];
  nearbyPlayers: NearbyPlayerSummary[];
  incomingPlayRequests: PlayRequestSummary[];
  outgoingPlayRequests: PlayRequestSummary[];
}
