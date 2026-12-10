import type {
  ActivePotionBuffs,
  CaveMap,
  EnemyKind,
  MapId,
  PickupEntity,
  PlayerState,
  PotionKind,
  SplatterKind,
  StartBoostKind,
  TouchControlSettings,
} from './types';

export const WORLD_COLS = 44;
export const WORLD_ROWS = 34;
export const PVP_WORLD_COLS = 18;
export const PVP_WORLD_ROWS = 14;
export const TILE_SIZE = 48;

export const OVERDRIVE_DURATION = 15;
export const START_BOOST_DURATION = 15;
export const START_BOOST_OFFER_WINDOW = 8;

export const PLAYER_RADIUS = 14;
export const PLAYER_SPEED = 205;
export const PLAYER_MAX_HP = 100;
export const PLAYER_MAX_FUEL = 100;

export const FUEL_BURN_PER_SEC = 1.65;
export const CRYSTAL_SCORE_VALUE = 100;
export const CRYSTAL_FUEL_RESTORE = 16;
export const POTION_HEAL_AMOUNT = 40;
export const POTION_SCORE_VALUE = 30;
export const COIN_GOLD_VALUE = 10;
export const COIN_SCORE_VALUE = 35;
export const COIN_PULL_RADIUS = 26;
export const COIN_MAGNET_PULL_RADIUS = 225;
export const COIN_DROP_LIFETIME = 14;

export const ATTACK_RANGE = 66;
export const ATTACK_HALF_ARC = Math.PI * 0.44;
export const ATTACK_DAMAGE = 34;

export const BASE_LANTERN_MIN_RADIUS = 62;
export const BASE_LANTERN_MAX_RADIUS = 248;

/**
 * Deterministic PRNG (Mulberry32) so maps and tests are 100% reproducible.
 */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates an organic subterranean cavern tuned to the selected MapId,
 * ensures a wide safe starting chamber at the center, and connects
 * all reachable floor pockets via flood-fill carving.
 */
export function generateCaveMap(
  cols = WORLD_COLS,
  rows = WORLD_ROWS,
  tileSize = TILE_SIZE,
  seed = 4219,
  mapId: MapId = 'obsidian'
): CaveMap {
  const rng = createRng(seed);
  const total = cols * rows;
  let grid = new Uint8Array(total);
  const floorVariants = new Uint8Array(total);

  // Map-specific wall density & smoothing create distinct cavern shapes
  const initialWallChance =
    mapId === 'fungal' ? 0.36 : mapId === 'basalt' ? 0.46 : 0.43;
  const smoothPasses = mapId === 'basalt' ? 3 : 4;

  // Initial cellular automata noise
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      floorVariants[idx] = Math.floor(rng() * 16);
      if (r <= 1 || r >= rows - 2 || c <= 1 || c >= cols - 2) {
        grid[idx] = 1;
      } else {
        grid[idx] = rng() < initialWallChance ? 1 : 0;
      }
    }
  }

  // Smooth organic cavern walls
  for (let step = 0; step < smoothPasses; step++) {
    const next = new Uint8Array(total);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (r <= 1 || r >= rows - 2 || c <= 1 || c >= cols - 2) {
          next[idx] = 1;
          continue;
        }
        let wallNeighbors = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            if (grid[(r + dr) * cols + (c + dc)] === 1) {
              wallNeighbors++;
            }
          }
        }
        if (grid[idx] === 1) {
          next[idx] = wallNeighbors >= 4 ? 1 : 0;
        } else {
          next[idx] = wallNeighbors >= 5 ? 1 : 0;
        }
      }
    }
    grid = next;
  }

  // Basalt Vaults get carved geometric basalt halls + stone pillars
  if (mapId === 'basalt') {
    for (let r = 4; r < rows - 4; r += 6) {
      for (let c = 4; c < cols - 4; c += 6) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            grid[(r + dr) * cols + (c + dc)] = 0;
          }
        }
        if (rng() < 0.55) {
          grid[r * cols + c] = 1; // Central vault pillar
        }
      }
    }
  }

  // Neo-Apex Citadel: rectilinear modern tech bunker rooms, wide firing lanes & tactical cover blocks
  if (mapId === 'cyber_citadel') {
    for (let r = 2; r < rows - 2; r++) {
      for (let c = 2; c < cols - 2; c++) {
        // Regular grid of wide tech corridors every 6 tiles
        if (r % 6 === 2 || r % 6 === 3 || c % 7 === 2 || c % 7 === 3) {
          grid[r * cols + c] = 0;
        }
      }
    }
    // Carve rectangular reactor chambers with armored cover pillars
    for (let r = 5; r < rows - 5; r += 6) {
      for (let c = 5; c < cols - 5; c += 7) {
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr > 1 && rr < rows - 2 && cc > 1 && cc < cols - 2) {
              grid[rr * cols + cc] = 0;
            }
          }
        }
        if (rng() < 0.72) {
          grid[r * cols + c] = 1;
        }
      }
    }
  }

  // Carve guaranteed open starting chamber at the center (>= 5x5 tiles)
  const centerCol = Math.floor(cols / 2);
  const centerRow = Math.floor(rows / 2);
  for (let r = centerRow - 3; r <= centerRow + 3; r++) {
    for (let c = centerCol - 3; c <= centerCol + 3; c++) {
      if (r > 1 && r < rows - 2 && c > 1 && c < cols - 2) {
        const dist = Math.hypot(c - centerCol, r - centerRow);
        if (dist <= 3.1) {
          grid[r * cols + c] = 0;
        }
      }
    }
  }

  // Carve radial winding corridors outward from center so the cave feels interconnected
  const numSpokes = mapId === 'fungal' ? 8 : 6;
  for (let s = 0; s < numSpokes; s++) {
    let angle = (s / numSpokes) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    let cx = centerCol;
    let cy = centerRow;
    const steps = Math.floor(Math.max(cols, rows) * 0.45);
    for (let i = 0; i < steps; i++) {
      angle += (rng() - 0.5) * (mapId === 'basalt' ? 0.22 : 0.45);
      cx += Math.cos(angle) * 1.1;
      cy += Math.sin(angle) * 1.1;
      const ic = Math.round(cx);
      const ir = Math.round(cy);
      if (ic <= 2 || ic >= cols - 3 || ir <= 2 || ir >= rows - 3) break;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = ir + dr;
          const cc = ic + dc;
          if (rr > 1 && rr < rows - 2 && cc > 1 && cc < cols - 2) {
            if (Math.abs(dr) + Math.abs(dc) <= 1 || rng() < 0.45) {
              grid[rr * cols + cc] = 0;
            }
          }
        }
      }
    }
  }

  // Keep only the flood-filled connected region reachable from the center spawn
  const visited = new Uint8Array(total);
  const queue: number[] = [centerRow * cols + centerCol];
  visited[centerRow * cols + centerCol] = 1;
  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const cr = Math.floor(curr / cols);
    const cc = curr % cols;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dc, dr] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc >= 0 && nc < cols && nr >= 0 && nr < rows) {
        const nIdx = nr * cols + nc;
        if (!visited[nIdx] && grid[nIdx] === 0) {
          visited[nIdx] = 1;
          queue.push(nIdx);
        }
      }
    }
  }

  // Fill disconnected isolated pockets with solid stone
  const openTiles: Array<{ col: number; row: number; x: number; y: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (grid[idx] === 0 && !visited[idx]) {
        grid[idx] = 1;
      }
      if (grid[idx] === 0) {
        openTiles.push({
          col: c,
          row: r,
          x: (c + 0.5) * tileSize,
          y: (r + 0.5) * tileSize,
        });
      }
    }
  }

  return {
    mapId,
    cols,
    rows,
    tileSize,
    tiles: grid,
    floorVariants,
    spawnX: (centerCol + 0.5) * tileSize,
    spawnY: (centerRow + 0.5) * tileSize,
    spawnPoints: [
      { x: (centerCol + 0.5) * tileSize, y: (centerRow + 0.5) * tileSize },
      { x: (centerCol - 1.5) * tileSize, y: (centerRow + 0.5) * tileSize },
      { x: (centerCol + 2.5) * tileSize, y: (centerRow + 0.5) * tileSize },
      { x: (centerCol + 0.5) * tileSize, y: (centerRow - 1.5) * tileSize },
    ],
    openTiles,
  };
}

/**
 * Generates a compact, symmetric subterranean gladiatorial pit for PvP duels
 * (18x14 tiles) so players immediately locate and fight each other without wandering.
 */
export function generatePvpArenaMap(
  seed = 7771,
  mapId: MapId = 'obsidian',
  tileSize = TILE_SIZE
): CaveMap {
  const cols = PVP_WORLD_COLS;
  const rows = PVP_WORLD_ROWS;
  const rng = createRng(seed);
  const total = cols * rows;
  const grid = new Uint8Array(total);
  const floorVariants = new Uint8Array(total);
  const centerCol = (cols - 1) / 2;
  const centerRow = (rows - 1) / 2;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      floorVariants[idx] = Math.floor(rng() * 16);
      const isBorder = r <= 1 || r >= rows - 2 || c <= 1 || c >= cols - 2;
      const rx = (c - centerCol) / (cols * 0.44);
      const ry = (r - centerRow) / (rows * 0.44);
      const outsideOval = rx * rx + ry * ry > 1.15;
      grid[idx] = isBorder || outsideOval ? 1 : 0;
    }
  }

  // 4 symmetric tactical stone cover pillars around the central dueling ring
  const pillars = [
    [5, 4],
    [cols - 6, 4],
    [5, rows - 5],
    [cols - 6, rows - 5],
  ];
  for (const [pc, pr] of pillars) {
    grid[pr * cols + pc] = 1;
  }

  const spawnPoints = [
    { x: 3.5 * tileSize, y: 3.5 * tileSize },
    { x: (cols - 3.5) * tileSize, y: (rows - 3.5) * tileSize },
    { x: (cols - 3.5) * tileSize, y: 3.5 * tileSize },
    { x: 3.5 * tileSize, y: (rows - 3.5) * tileSize },
  ];

  // Guarantee 3x3 clear space around every PvP spawn corner
  for (const sp of spawnPoints) {
    const sc = Math.floor(sp.x / tileSize);
    const sr = Math.floor(sp.y / tileSize);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const rr = sr + dr;
        const cc = sc + dc;
        if (rr > 1 && rr < rows - 2 && cc > 1 && cc < cols - 2) {
          grid[rr * cols + cc] = 0;
        }
      }
    }
  }

  const openTiles: Array<{ col: number; row: number; x: number; y: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r * cols + c] === 0) {
        openTiles.push({
          col: c,
          row: r,
          x: (c + 0.5) * tileSize,
          y: (r + 0.5) * tileSize,
        });
      }
    }
  }

  return {
    mapId,
    cols,
    rows,
    tileSize,
    tiles: grid,
    floorVariants,
    spawnX: spawnPoints[0].x,
    spawnY: spawnPoints[0].y,
    spawnPoints,
    openTiles,
  };
}

export function isWallTile(map: CaveMap, col: number, row: number): boolean {
  if (col < 0 || col >= map.cols || row < 0 || row >= map.rows) return true;
  return map.tiles[row * map.cols + col] === 1;
}

export function circleCollidesWithCave(
  x: number,
  y: number,
  radius: number,
  map: CaveMap
): boolean {
  const ts = map.tileSize;
  const minCol = Math.floor((x - radius) / ts);
  const maxCol = Math.floor((x + radius) / ts);
  const minRow = Math.floor((y - radius) / ts);
  const maxRow = Math.floor((y + radius) / ts);

  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (!isWallTile(map, col, row)) continue;
      const rx = col * ts;
      const ry = row * ts;
      const nearestX = Math.max(rx, Math.min(x, rx + ts));
      const nearestY = Math.max(ry, Math.min(y, ry + ts));
      const dx = x - nearestX;
      const dy = y - nearestY;
      if (dx * dx + dy * dy < radius * radius) {
        return true;
      }
    }
  }
  return false;
}

export function moveWithCollision(
  x: number,
  y: number,
  dx: number,
  dy: number,
  radius: number,
  map: CaveMap
): { x: number; y: number; hitWall: boolean } {
  let nx = x;
  let ny = y;
  let hitWall = false;

  if (dx !== 0) {
    if (!circleCollidesWithCave(nx + dx, ny, radius, map)) {
      nx += dx;
    } else {
      hitWall = true;
    }
  }

  if (dy !== 0) {
    if (!circleCollidesWithCave(nx, ny + dy, radius, map)) {
      ny += dy;
    } else {
      hitWall = true;
    }
  }

  return { x: nx, y: ny, hitWall };
}

export function hasLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  map: CaveMap
): boolean {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(2, Math.ceil(dist / (map.tileSize * 0.35)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    const col = Math.floor(px / map.tileSize);
    const row = Math.floor(py / map.tileSize);
    if (isWallTile(map, col, row)) return false;
  }
  return true;
}

export function computeLanternRadius(
  fuel: number,
  maxFuel: number,
  time: number,
  flare = 0,
  bonus = 0
): number {
  const ratio = Math.max(0, Math.min(1, fuel / Math.max(1, maxFuel)));
  const shaped = Math.pow(ratio, 0.72);
  const flicker =
    Math.sin(time * 7.4) * 3.2 + Math.sin(time * 17.1) * 1.6;
  const base =
    BASE_LANTERN_MIN_RADIUS +
    (BASE_LANTERN_MAX_RADIUS + bonus - BASE_LANTERN_MIN_RADIUS) * shaped;
  return Math.max(46, base + flicker + flare * 28);
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function isPointInAttackArc(
  px: number,
  py: number,
  aimAngle: number,
  tx: number,
  ty: number,
  targetRadius: number,
  range = ATTACK_RANGE,
  halfArc = ATTACK_HALF_ARC
): boolean {
  const dx = tx - px;
  const dy = ty - py;
  const dist = Math.hypot(dx, dy);
  if (dist > range + targetRadius) return false;
  if (dist <= targetRadius + 10) return true;
  const angleToTarget = Math.atan2(dy, dx);
  const diff = Math.abs(normalizeAngle(angleToTarget - aimAngle));
  return diff <= halfArc + Math.asin(Math.min(1, targetRadius / Math.max(1, dist)));
}

export function stepFuel(fuel: number, dt: number, burnRate = FUEL_BURN_PER_SEC): number {
  return Math.max(0, fuel - burnRate * dt);
}

export function applyPickupToPlayer(
  player: Pick<PlayerState, 'hp' | 'maxHp' | 'fuel' | 'maxFuel' | 'score' | 'crystals' | 'runCoins' | 'lanternFlare'>,
  pickup: Pick<PickupEntity, 'kind' | 'value'>
): { healed: number; fuelAdded: number; scoreAdded: number; coinsAdded: number } {
  if (pickup.kind === 'crystal') {
    const beforeFuel = player.fuel;
    player.fuel = Math.min(player.maxFuel, player.fuel + CRYSTAL_FUEL_RESTORE);
    player.crystals += 1;
    player.score += pickup.value;
    player.lanternFlare = Math.min(1.2, player.lanternFlare + 0.8);
    return {
      healed: 0,
      fuelAdded: player.fuel - beforeFuel,
      scoreAdded: pickup.value,
      coinsAdded: 0,
    };
  }

  if (pickup.kind === 'coin') {
    player.runCoins += pickup.value;
    player.score += COIN_SCORE_VALUE;
    return {
      healed: 0,
      fuelAdded: 0,
      scoreAdded: COIN_SCORE_VALUE,
      coinsAdded: pickup.value,
    };
  }

  const beforeHp = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + POTION_HEAL_AMOUNT);
  player.score += pickup.value;
  return {
    healed: player.hp - beforeHp,
    fuelAdded: 0,
    scoreAdded: pickup.value,
    coinsAdded: 0,
  };
}

export function applyDamageToPlayer(
  player: Pick<PlayerState, 'hp' | 'invulnTimer' | 'hurtTimer'>,
  amount: number
): { applied: boolean; died: boolean } {
  if (player.invulnTimer > 0 || player.hp <= 0) {
    return { applied: false, died: false };
  }
  player.hp = Math.max(0, player.hp - amount);
  player.invulnTimer = 0.65;
  player.hurtTimer = 0.25;
  return { applied: true, died: player.hp <= 0 };
}

export function computeDepthLevel(elapsedSeconds: number, crystals: number): number {
  return 1 + Math.floor(crystals / 5) + Math.floor(elapsedSeconds / 45);
}

export function computeEnemyCap(depthLevel: number, mapCapBonus = 0): number {
  return Math.min(24, 6 + depthLevel * 2 + mapCapBonus);
}

export function pickEnemyKindForMap(
  roster: ReadonlyArray<EnemyKind>,
  roll: number
): EnemyKind {
  if (roster.length === 0) return 'bat';
  const clamped = Math.max(0, Math.min(0.999999, roll));
  return roster[Math.floor(clamped * roster.length)];
}

export function scaleEnemyStatsForMap(
  baseHp: number,
  baseSpeed: number,
  baseDamage: number,
  difficultyMult: number
): { hp: number; speed: number; damage: number } {
  return {
    hp: Math.round(baseHp * difficultyMult),
    speed: Math.round(baseSpeed * (1 + (difficultyMult - 1) * 0.25)),
    damage: Math.round(baseDamage * difficultyMult),
  };
}

export function getSplatterKindForEnemy(kind: EnemyKind): SplatterKind | null {
  if (kind === 'zombie') return 'blood';
  if (kind === 'robot' || kind === 'drone' || kind === 'cyber_mech' || kind === 'apex_juggernaut') {
    return 'oil';
  }
  if (kind === 'snowman' || kind === 'yeti' || kind === 'elf') return 'frost';
  return null;
}

/**
 * Overdrive Kill Threshold Progression:
 * Tier 0 => 20 kills, Tier 1 => 40 kills, Tier 2 => 60 kills, Tier 3 => 80 kills...
 */
export function getOverdriveThreshold(tier: number): number {
  return (Math.max(0, Math.floor(tier)) + 1) * 20;
}

export function createEmptyPotionBuffs(): ActivePotionBuffs {
  return {
    doubleHpTimer: 0,
    doublePowerTimer: 0,
    poisonTimer: 0,
    hasteTimer: 0,
    lanternSurgeTimer: 0,
  };
}

export function advanceOverdriveOnKill(state: {
  overdriveTier: number;
  overdriveKills: number;
  overdriveThreshold: number;
  overdriveTimer: number;
}): { triggered: boolean; nextThreshold: number } {
  if (state.overdriveTimer > 0) {
    return { triggered: false, nextThreshold: state.overdriveThreshold };
  }
  state.overdriveKills += 1;
  const threshold = getOverdriveThreshold(state.overdriveTier);
  state.overdriveThreshold = threshold;
  if (state.overdriveKills >= threshold) {
    state.overdriveKills = 0;
    state.overdriveTier += 1;
    state.overdriveThreshold = getOverdriveThreshold(state.overdriveTier);
    state.overdriveTimer = OVERDRIVE_DURATION;
    return { triggered: true, nextThreshold: state.overdriveThreshold };
  }
  return { triggered: false, nextThreshold: threshold };
}

export function pickRandomPotionKind(roll: number): PotionKind {
  const r = Math.max(0, Math.min(0.999999, roll));
  if (r < 0.30) return 'heal';
  if (r < 0.46) return 'double_power';
  if (r < 0.62) return 'double_hp';
  if (r < 0.77) return 'poison';
  if (r < 0.90) return 'haste';
  return 'lantern_surge';
}

export function applyPotionEffect(
  player: Pick<PlayerState, 'hp' | 'maxHp' | 'fuel' | 'maxFuel' | 'buffs'>,
  baseMaxHp: number,
  potionKind: PotionKind
): { label: string; color: string } {
  if (potionKind === 'double_hp') {
    player.buffs.doubleHpTimer = 18;
    player.maxHp = baseMaxHp * 2;
    player.hp = player.maxHp;
    return { label: '2x HEALTH (18s)!', color: '#34d399' };
  }
  if (potionKind === 'double_power') {
    player.buffs.doublePowerTimer = 15;
    return { label: '2x POWER (15s)!', color: '#fb923c' };
  }
  if (potionKind === 'poison') {
    player.buffs.poisonTimer = 16;
    return { label: 'VENOM BLADE (16s)!', color: '#a3e635' };
  }
  if (potionKind === 'haste') {
    player.buffs.hasteTimer = 14;
    return { label: 'FROST HASTE (14s)!', color: '#22d3ee' };
  }
  if (potionKind === 'lantern_surge') {
    player.buffs.lanternSurgeTimer = 16;
    player.fuel = player.maxFuel;
    return { label: 'SOLAR LANTERN (16s)!', color: '#fde047' };
  }
  const before = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + POTION_HEAL_AMOUNT);
  const healed = Math.round(player.hp - before);
  return { label: healed > 0 ? `+${healed} HP` : 'MAX HP', color: '#fb7185' };
}

export function getComboCallout(combo: number, isFestive = false): string {
  if (combo >= 20) return isFestive ? 'WINTER LEGEND!' : 'CAVERN LEGEND!';
  if (combo >= 12) return 'GODLIKE!';
  if (combo >= 8) return 'UNSTOPPABLE!';
  if (combo >= 5) return isFestive ? 'FESTIVE FRENZY!' : 'FRENZY!';
  if (combo >= 3) return 'TRIPLE SLAY!';
  return '';
}

export function getDailyRewardCoins(streakDay: number): number {
  const table = [75, 120, 180, 250, 350, 500, 800];
  const idx = Math.max(0, Math.min(table.length - 1, (Math.max(1, Math.floor(streakDay)) - 1) % table.length));
  return table[idx];
}

export function getTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const VALID_GRENADE_KEYS = [
  'KeyG',
  'KeyQ',
  'KeyE',
  'KeyF',
  'ShiftLeft',
] as const;

export const DEFAULT_TOUCH_SETTINGS: TouchControlSettings = {
  visibility: 'auto',
  joystickSize: 116,
  joystickSensitivity: 1.0,
  joystickMode: 'fixed',
  attackSize: 76,
  attackMode: 'hold',
  opacity: 0.78,
  swapHands: false,
  graphicsQuality: 'auto',
  grenadeKey: 'KeyG',
};

export function sanitizeTouchSettings(
  raw: Partial<TouchControlSettings> | null | undefined
): TouchControlSettings {
  const s = raw ?? {};
  const clamp = (val: unknown, fallback: number, min: number, max: number) => {
    const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
    return Math.max(min, Math.min(max, n));
  };

  return {
    visibility:
      s.visibility === 'auto' || s.visibility === 'on' || s.visibility === 'off'
        ? s.visibility
        : DEFAULT_TOUCH_SETTINGS.visibility,
    joystickSize: Math.round(
      clamp(s.joystickSize, DEFAULT_TOUCH_SETTINGS.joystickSize, 88, 156)
    ),
    joystickSensitivity:
      Math.round(
        clamp(s.joystickSensitivity, DEFAULT_TOUCH_SETTINGS.joystickSensitivity, 0.5, 2.0) *
          10
      ) / 10,
    joystickMode:
      s.joystickMode === 'fixed' || s.joystickMode === 'floating'
        ? s.joystickMode
        : DEFAULT_TOUCH_SETTINGS.joystickMode,
    attackSize: Math.round(
      clamp(s.attackSize, DEFAULT_TOUCH_SETTINGS.attackSize, 56, 104)
    ),
    attackMode:
      s.attackMode === 'hold' || s.attackMode === 'tap'
        ? s.attackMode
        : DEFAULT_TOUCH_SETTINGS.attackMode,
    opacity:
      Math.round(clamp(s.opacity, DEFAULT_TOUCH_SETTINGS.opacity, 0.3, 1.0) * 100) / 100,
    swapHands:
      typeof s.swapHands === 'boolean' ? s.swapHands : DEFAULT_TOUCH_SETTINGS.swapHands,
    graphicsQuality:
      s.graphicsQuality === 'auto' ||
      s.graphicsQuality === 'low' ||
      s.graphicsQuality === 'high'
        ? s.graphicsQuality
        : DEFAULT_TOUCH_SETTINGS.graphicsQuality,
    grenadeKey:
      typeof s.grenadeKey === 'string' &&
      (VALID_GRENADE_KEYS as readonly string[]).includes(s.grenadeKey)
        ? s.grenadeKey
        : DEFAULT_TOUCH_SETTINGS.grenadeKey,
  };
}

/**
 * Computes responsive world camera zoom so mobile portrait and especially
 * short mobile landscape viewports see a wide, readable playfield instead of
 * feeling cramped or zoomed in.
 */
export function computeViewportZoom(viewWidth: number, viewHeight: number): number {
  const w = Math.max(320, viewWidth);
  const h = Math.max(240, viewHeight);
  const isCompactLandscape = h <= 520 && w > h;
  if (isCompactLandscape) {
    return Math.max(0.66, Math.min(0.88, h / 530));
  }
  const minDim = Math.min(w, h);
  if (minDim < 560) {
    return Math.max(0.76, Math.min(0.95, minDim / 480));
  }
  return 1;
}

/**
 * Converts a virtual joystick drag offset (dx, dy) in pixels into a clamped
 * normalized movement vector with deadzone filtering, sensitivity scaling,
 * and visual knob offsets.
 */
export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = 0.14,
  sensitivity = 1.0
): { x: number; y: number; magnitude: number; knobX: number; knobY: number } {
  const safeMax = Math.max(1, maxRadius);
  const safeSens = Math.max(0.5, Math.min(2.0, sensitivity));
  const dist = Math.hypot(dx, dy);
  if (dist === 0) {
    return { x: 0, y: 0, magnitude: 0, knobX: 0, knobY: 0 };
  }

  const clampedDist = Math.min(dist, safeMax);
  const dirX = dx / dist;
  const dirY = dy / dist;
  const knobX = dirX * clampedDist;
  const knobY = dirY * clampedDist;

  const rawMag = clampedDist / safeMax;
  if (rawMag <= deadzone) {
    return { x: 0, y: 0, magnitude: 0, knobX, knobY };
  }

  const linearMag = (rawMag - deadzone) / (1 - deadzone);
  const scaledMag = Math.min(1, linearMag * safeSens);
  return {
    x: dirX * scaledMag,
    y: dirY * scaledMag,
    magnitude: scaledMag,
    knobX,
    knobY,
  };
}

/**
 * Combines keyboard directional axes with analog touch joystick input,
 * preserving full responsiveness while clamping magnitude to 1.0.
 */
export function combineMoveInput(
  keyX: number,
  keyY: number,
  joyX: number,
  joyY: number
): { x: number; y: number; active: boolean } {
  let kx = keyX;
  let ky = keyY;
  const kLen = Math.hypot(kx, ky);
  if (kLen > 1) {
    kx /= kLen;
    ky /= kLen;
  }

  let x = kx + joyX;
  let y = ky + joyY;
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }

  if (len < 0.01) {
    return { x: 0, y: 0, active: false };
  }
  return { x, y, active: true };
}

/**
 * Parabolic arc altitude (in pixels) for a thrown grenade at normalized progress t in [0, 1].
 */
export function computeGrenadeArcHeight(progress: number, peakHeight = 46): number {
  const t = Math.max(0, Math.min(1, progress));
  return 4 * peakHeight * t * (1 - t);
}

/**
 * Computes distance-falloff splash damage for a grenade explosion.
 * Targets within 35% of blastRadius take full damage; falls off linearly to 45% at edge.
 */
export function computeGrenadeAoEDamage(
  dist: number,
  blastRadius: number,
  baseDamage: number
): number {
  if (blastRadius <= 0 || dist > blastRadius) return 0;
  const inner = blastRadius * 0.35;
  if (dist <= inner) return Math.round(baseDamage);
  const ratio = (dist - inner) / Math.max(1, blastRadius - inner);
  return Math.max(1, Math.round(baseDamage * (1 - ratio * 0.55)));
}

/**
 * Converts a KeyboardEvent.code like 'KeyG' or 'ShiftLeft' into a short crisp HUD badge label.
 */
export function formatKeyBindLabel(code: string): string {
  if (code.startsWith('Key') && code.length === 4) {
    return code.slice(3).toUpperCase();
  }
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'SHIFT';
  return code.toUpperCase();
}

/**
 * Pure gameplay modifiers for the opening 15-second Subway Surfers-style launch boost-ups.
 */
export function getStartBoostModifiers(
  kind: StartBoostKind | null,
  timer: number
): {
  active: boolean;
  speedMult: number;
  damageMult: number;
  cooldownMult: number;
  goldMult: number;
  scoreMult: number;
  coinPullRadius: number;
  lanternBonus: number;
  shieldActive: boolean;
  infiniteFuel: boolean;
} {
  if (!kind || timer <= 0) {
    return {
      active: false,
      speedMult: 1,
      damageMult: 1,
      cooldownMult: 1,
      goldMult: 1,
      scoreMult: 1,
      coinPullRadius: COIN_PULL_RADIUS,
      lanternBonus: 0,
      shieldActive: false,
      infiniteFuel: false,
    };
  }
  if (kind === 'headstart') {
    return {
      active: true,
      speedMult: 1.55,
      damageMult: 1.25,
      cooldownMult: 0.9,
      goldMult: 1,
      scoreMult: 1.25,
      coinPullRadius: 56,
      lanternBonus: 58,
      shieldActive: true,
      infiniteFuel: true,
    };
  }
  if (kind === 'magnet') {
    return {
      active: true,
      speedMult: 1.15,
      damageMult: 1,
      cooldownMult: 1,
      goldMult: 2,
      scoreMult: 2,
      coinPullRadius: COIN_MAGNET_PULL_RADIUS,
      lanternBonus: 26,
      shieldActive: false,
      infiniteFuel: false,
    };
  }
  return {
    active: true,
    speedMult: 1.12,
    damageMult: 2,
    cooldownMult: 0.65,
    goldMult: 1,
    scoreMult: 1.35,
    coinPullRadius: COIN_PULL_RADIUS,
    lanternBonus: 42,
    shieldActive: false,
    infiniteFuel: true,
  };
}
