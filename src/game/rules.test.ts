import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_MAPS,
  CAVERN_OUTFITS,
  CAVERN_WEAPONS,
  createDefaultInventory,
  CYBER_MAP,
  CYBER_OUTFITS,
  CYBER_WEAPONS,
  equipOutfit,
  equipWeapon,
  getGrenadeDef,
  getMapDef,
  getOutfitDef,
  getRealmMaps,
  getRealmOutfits,
  getRealmWeapons,
  getWeaponDef,
  GRENADES,
  MAPS,
  OUTFITS,
  POTION_DEFS,
  purchaseGrenade,
  purchaseOutfit,
  purchaseWeapon,
  START_BOOST_DEFS,
  WEAPONS,
} from './catalog';
import {
  detectLowEndDevice,
  detectMobilePlatform,
  isStandaloneDisplayMode,
  resolveTargetDpr,
} from './platform';
import {
  advanceOverdriveOnKill,
  applyDamageToPlayer,
  applyPickupToPlayer,
  applyPotionEffect,
  circleCollidesWithCave,
  COIN_DROP_LIFETIME,
  COIN_GOLD_VALUE,
  COIN_MAGNET_PULL_RADIUS,
  COIN_PULL_RADIUS,
  COIN_SCORE_VALUE,
  combineMoveInput,
  computeGrenadeAoEDamage,
  computeGrenadeArcHeight,
  computeJoystickVector,
  computeLanternRadius,
  computeViewportZoom,
  createEmptyPotionBuffs,
  CRYSTAL_FUEL_RESTORE,
  CRYSTAL_SCORE_VALUE,
  formatKeyBindLabel,
  generateCaveMap,
  generatePvpArenaMap,
  getComboCallout,
  getDailyRewardCoins,
  getOverdriveThreshold,
  getSplatterKindForEnemy,
  getStartBoostModifiers,
  isPointInAttackArc,
  isWallTile,
  moveWithCollision,
  OVERDRIVE_DURATION,
  pickEnemyKindForMap,
  pickRandomPotionKind,
  PLAYER_MAX_FUEL,
  PLAYER_MAX_HP,
  PLAYER_RADIUS,
  POTION_HEAL_AMOUNT,
  PVP_WORLD_COLS,
  PVP_WORLD_ROWS,
  sanitizeTouchSettings,
  scaleEnemyStatsForMap,
  START_BOOST_DURATION,
  START_BOOST_OFFER_WINDOW,
  stepFuel,
  VALID_GRENADE_KEYS,
  WORLD_COLS,
  WORLD_ROWS,
} from './rules';

test('generateCaveMap creates valid safe spawns across all 4 map biomes including Christmas', () => {
  for (const mapId of ['obsidian', 'fungal', 'basalt', 'christmas'] as const) {
    const map = generateCaveMap(44, 34, 48, 12345, mapId);
    assert.equal(map.mapId, mapId);
    assert.ok(map.openTiles.length > 200, `Expected open floor for ${mapId}`);
    assert.equal(
      circleCollidesWithCave(map.spawnX, map.spawnY, PLAYER_RADIUS, map),
      false,
      `Player spawn must be clear in ${mapId}`
    );

    const spawnCol = Math.floor(map.spawnX / map.tileSize);
    const spawnRow = Math.floor(map.spawnY / map.tileSize);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        assert.equal(
          isWallTile(map, spawnCol + dc, spawnRow + dr),
          false,
          `Expected spawn tile clear in ${mapId}`
        );
      }
    }
  }
});

test('moveWithCollision slides along walls cleanly without tunneling', () => {
  const map = generateCaveMap(24, 24, 48, 99, 'obsidian');
  const col = Math.floor(map.spawnX / map.tileSize);
  const row = Math.floor(map.spawnY / map.tileSize);
  map.tiles[row * map.cols + (col + 1)] = 1;

  const startX = (col + 0.5) * map.tileSize;
  const startY = (row + 0.5) * map.tileSize;

  const res = moveWithCollision(startX, startY, 30, 10, PLAYER_RADIUS, map);
  assert.equal(res.hitWall, true);
  assert.equal(circleCollidesWithCave(res.x, res.y, PLAYER_RADIUS, map), false);
  assert.ok(res.y > startY);
});

test('computeLanternRadius scales strictly with torch fuel and outfit bonus', () => {
  const full = computeLanternRadius(100, 100, 0, 0, 0);
  const boosted = computeLanternRadius(100, 100, 0, 0, 36);
  const half = computeLanternRadius(50, 100, 0, 0, 0);
  const empty = computeLanternRadius(0, 100, 0, 0, 0);

  assert.ok(boosted > full);
  assert.ok(full > half);
  assert.ok(half > empty);
  assert.ok(empty >= 46);
});

test('isPointInAttackArc hits targets in front cone and misses targets behind', () => {
  assert.equal(isPointInAttackArc(100, 100, 0, 145, 105, 12), true);
  assert.equal(isPointInAttackArc(100, 100, 0, 50, 100, 12), false);
  assert.equal(isPointInAttackArc(100, 100, 0, 220, 100, 12), false);
});

test('crystal, potion, and golden coin pickups update stats properly', () => {
  const player = {
    hp: 80,
    maxHp: PLAYER_MAX_HP,
    fuel: 90,
    maxFuel: PLAYER_MAX_FUEL,
    score: 0,
    crystals: 0,
    runCoins: 0,
    lanternFlare: 0,
  };

  const crystalRes = applyPickupToPlayer(player, {
    kind: 'crystal',
    value: CRYSTAL_SCORE_VALUE,
  });
  assert.equal(player.crystals, 1);
  assert.equal(player.score, CRYSTAL_SCORE_VALUE);
  assert.equal(player.fuel, PLAYER_MAX_FUEL);
  assert.equal(crystalRes.fuelAdded, PLAYER_MAX_FUEL - 90);
  assert.ok(CRYSTAL_FUEL_RESTORE > 0);

  const coinRes = applyPickupToPlayer(player, {
    kind: 'coin',
    value: COIN_GOLD_VALUE,
  });
  assert.equal(coinRes.coinsAdded, COIN_GOLD_VALUE);
  assert.equal(player.runCoins, COIN_GOLD_VALUE);
  assert.equal(player.score, CRYSTAL_SCORE_VALUE + COIN_SCORE_VALUE);

  const potionRes = applyPickupToPlayer(player, {
    kind: 'potion',
    value: 25,
  });
  assert.equal(player.hp, PLAYER_MAX_HP);
  assert.equal(potionRes.healed, 20);
  assert.ok(POTION_HEAL_AMOUNT > 20);
});

test('shop purchases validate gold balance, prevent double charge, and equip items', () => {
  const inv = createDefaultInventory();
  assert.equal(inv.equippedWeapon, 'pick_sword');
  assert.equal(inv.equippedOutfit, 'miners_cloak');

  const failBuy = purchaseWeapon(inv, 'crystal_cleaver');
  assert.equal(failBuy.ok, false);
  assert.equal(inv.equippedWeapon, 'pick_sword');

  inv.coins = 1000;
  const cleaverPrice = getWeaponDef('crystal_cleaver').price;
  const tunicPrice = getOutfitDef('mossweave_tunic').price;

  assert.equal(purchaseWeapon(inv, 'crystal_cleaver').ok, true);
  assert.equal(inv.coins, 1000 - cleaverPrice);
  assert.equal(inv.equippedWeapon, 'crystal_cleaver');

  assert.equal(purchaseWeapon(inv, 'crystal_cleaver').ok, true);
  assert.equal(inv.coins, 1000 - cleaverPrice);

  assert.equal(purchaseOutfit(inv, 'mossweave_tunic').ok, true);
  assert.equal(inv.coins, 1000 - cleaverPrice - tunicPrice);
  assert.equal(inv.equippedOutfit, 'mossweave_tunic');

  assert.equal(equipWeapon(inv, 'pick_sword'), true);
  assert.equal(inv.equippedWeapon, 'pick_sword');
  assert.equal(equipWeapon(inv, 'obsidian_greatsword'), false);
  assert.equal(equipOutfit(inv, 'shadowplate_garb'), false);
});

test('every map has distinct enemies, increasing difficulty, and zombie blood / robot oil splatters', () => {
  const [m1, m2, m3] = MAPS;
  assert.ok(m1.difficultyMult < m2.difficultyMult);
  assert.ok(m2.difficultyMult < m3.difficultyMult);

  assert.deepEqual(getMapDef('obsidian').enemyRoster, ['bat', 'zombie']);
  assert.deepEqual(getMapDef('fungal').enemyRoster, ['zombie', 'golem']);
  assert.deepEqual(getMapDef('basalt').enemyRoster, ['robot', 'golem']);

  assert.equal(pickEnemyKindForMap(m1.enemyRoster, 0.8), 'zombie');
  assert.equal(pickEnemyKindForMap(m3.enemyRoster, 0.1), 'robot');

  const normalStats = scaleEnemyStatsForMap(50, 100, 10, m1.difficultyMult);
  const nightmareStats = scaleEnemyStatsForMap(50, 100, 10, m3.difficultyMult);
  assert.ok(nightmareStats.hp > normalStats.hp);
  assert.ok(nightmareStats.damage > normalStats.damage);
  assert.ok(nightmareStats.speed > normalStats.speed);

  assert.equal(getSplatterKindForEnemy('zombie'), 'blood');
  assert.equal(getSplatterKindForEnemy('robot'), 'oil');
  assert.equal(getSplatterKindForEnemy('bat'), null);
});

test('stepFuel burns down smoothly and applyDamage triggers death at 0 HP', () => {
  assert.equal(stepFuel(10, 2, 2), 6);
  assert.equal(stepFuel(1, 5, 2), 0);

  const player = { hp: 20, invulnTimer: 0, hurtTimer: 0 };
  const firstHit = applyDamageToPlayer(player, 12);
  assert.equal(firstHit.applied, true);
  assert.equal(firstHit.died, false);
  assert.equal(player.hp, 8);

  const blockedHit = applyDamageToPlayer(player, 12);
  assert.equal(blockedHit.applied, false);

  player.invulnTimer = 0;
  const fatalHit = applyDamageToPlayer(player, 15);
  assert.equal(fatalHit.applied, true);
  assert.equal(fatalHit.died, true);
  assert.equal(player.hp, 0);
});

test('computeJoystickVector applies deadzone and clamps radius, and combineMoveInput merges keyboard + touch', () => {
  const insideDeadzone = computeJoystickVector(3, 2, 48, 0.14);
  assert.equal(insideDeadzone.magnitude, 0);
  assert.equal(insideDeadzone.x, 0);
  assert.equal(insideDeadzone.y, 0);

  const clamped = computeJoystickVector(120, 0, 48, 0.14);
  assert.equal(clamped.magnitude, 1);
  assert.ok(Math.abs(clamped.x - 1) < 1e-6);
  assert.equal(clamped.knobX, 48);
  assert.equal(clamped.knobY, 0);

  const diag = computeJoystickVector(60, 60, 48, 0.14);
  assert.ok(Math.abs(Math.hypot(diag.knobX, diag.knobY) - 48) < 1e-6);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.y) - 1) < 1e-6);

  const merged = combineMoveInput(1, 0, 0.9, 0.8);
  assert.equal(merged.active, true);
  assert.ok(Math.hypot(merged.x, merged.y) <= 1.0001);

  const idle = combineMoveInput(0, 0, 0, 0);
  assert.equal(idle.active, false);

  // Sensitivity scaling: higher sensitivity reaches higher speed at half deflection
  const lowSens = computeJoystickVector(24, 0, 48, 0.14, 0.5);
  const highSens = computeJoystickVector(24, 0, 48, 0.14, 2.0);
  assert.ok(highSens.magnitude > lowSens.magnitude);
  assert.ok(highSens.magnitude <= 1);
});

test('computeViewportZoom zooms out cleanly on short mobile landscape and sanitizeTouchSettings clamps bounds', () => {
  const desktopZoom = computeViewportZoom(1440, 900);
  const portraitZoom = computeViewportZoom(390, 844);
  const landscapeZoom = computeViewportZoom(844, 390);

  assert.equal(desktopZoom, 1);
  assert.ok(portraitZoom < 1 && portraitZoom >= 0.76);
  assert.ok(landscapeZoom < portraitZoom && landscapeZoom >= 0.66);

  const sanitized = sanitizeTouchSettings({
    joystickSize: 999,
    joystickSensitivity: 0.1,
    attackSize: 10,
    opacity: 5,
    swapHands: true,
    joystickMode: 'floating',
    attackMode: 'tap',
  });
  assert.equal(sanitized.joystickSize, 156);
  assert.equal(sanitized.joystickSensitivity, 0.5);
  assert.equal(sanitized.attackSize, 56);
  assert.equal(sanitized.opacity, 1);
  assert.equal(sanitized.swapHands, true);
  assert.equal(sanitized.joystickMode, 'floating');
  assert.equal(sanitized.attackMode, 'tap');
});

test('detectMobilePlatform classifies iPhone, iPad, iPadOS, Android, and desktop accurately', () => {
  assert.equal(
    detectMobilePlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15', 5),
    'ios'
  );
  assert.equal(
    detectMobilePlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5),
    'ios'
  );
  assert.equal(
    detectMobilePlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile', 5),
    'android'
  );
  assert.equal(
    detectMobilePlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36', 0),
    'desktop'
  );
  assert.equal(isStandaloneDisplayMode(true, false, false), true);
  assert.equal(isStandaloneDisplayMode(false, true, false), true);
  assert.equal(isStandaloneDisplayMode(false, false, true), true);
  assert.equal(isStandaloneDisplayMode(false, false, false), false);
});

test('low-end device detection, adaptive DPR capping, map wallpapers, and graphicsQuality sanitization', () => {
  // Every map defines its own title wallpaper and theme styling
  const wallpapers = new Set(MAPS.map((m) => m.titleWallpaper));
  assert.equal(wallpapers.size, MAPS.length);
  for (const m of MAPS) {
    assert.ok(m.titleWallpaper.startsWith('/src/assets/images/'));
    assert.equal(m.titleMoteColors.length, 2);
  }

  // Low-end device detection
  assert.equal(detectLowEndDevice({ hardwareConcurrency: 2, deviceMemory: 8 }), true);
  assert.equal(detectLowEndDevice({ hardwareConcurrency: 8, deviceMemory: 4 }), true);
  assert.equal(detectLowEndDevice({ hardwareConcurrency: 8, deviceMemory: 8, reducedMotion: true }), true);
  assert.equal(detectLowEndDevice({ hardwareConcurrency: 8, deviceMemory: 8, reducedMotion: false }), false);

  // Adaptive DPR capping
  assert.equal(resolveTargetDpr(3, true, true), 1);
  assert.equal(resolveTargetDpr(3, true, false), 1);
  assert.equal(resolveTargetDpr(3, false, true), 1.35);
  assert.equal(resolveTargetDpr(3, false, false), 2);
  assert.equal(resolveTargetDpr(1.25, false, true), 1.25);

  // graphicsQuality sanitization
  assert.equal(sanitizeTouchSettings({ graphicsQuality: 'low' }).graphicsQuality, 'low');
  assert.equal(sanitizeTouchSettings({ graphicsQuality: 'high' }).graphicsQuality, 'high');
  assert.equal(
    sanitizeTouchSettings({ graphicsQuality: 'ultra' as unknown as 'auto' }).graphicsQuality,
    'auto'
  );
});

test('generatePvpArenaMap builds a compact 18x14 dueling pit with 4 clear spawn points', () => {
  const arena = generatePvpArenaMap(8881, 'christmas');
  assert.equal(arena.cols, PVP_WORLD_COLS);
  assert.equal(arena.rows, PVP_WORLD_ROWS);
  assert.ok(arena.cols < WORLD_COLS && arena.rows < WORLD_ROWS);
  assert.equal(arena.spawnPoints?.length, 4);
  for (const sp of arena.spawnPoints ?? []) {
    assert.equal(circleCollidesWithCave(sp.x, sp.y, PLAYER_RADIUS, arena), false);
  }
});

test('Overdrive Power-Up unlocks at 20 -> 40 -> 60 -> 80 kills and lasts strictly 15 seconds', () => {
  assert.equal(OVERDRIVE_DURATION, 15);
  assert.equal(getOverdriveThreshold(0), 20);
  assert.equal(getOverdriveThreshold(1), 40);
  assert.equal(getOverdriveThreshold(2), 60);
  assert.equal(getOverdriveThreshold(3), 80);

  const state = {
    overdriveTier: 0,
    overdriveKills: 0,
    overdriveThreshold: 20,
    overdriveTimer: 0,
  };

  for (let i = 1; i <= 19; i++) {
    const r = advanceOverdriveOnKill(state);
    assert.equal(r.triggered, false);
  }
  const firstTrigger = advanceOverdriveOnKill(state);
  assert.equal(firstTrigger.triggered, true);
  assert.equal(state.overdriveTimer, 15);
  assert.equal(state.overdriveThreshold, 40);

  // Kills while Overdrive is active do not stack early
  const duringActive = advanceOverdriveOnKill(state);
  assert.equal(duringActive.triggered, false);

  // After Overdrive ends, requires 40 kills for Tier 2 (next threshold 60)
  state.overdriveTimer = 0;
  for (let i = 1; i <= 39; i++) {
    assert.equal(advanceOverdriveOnKill(state).triggered, false);
  }
  const secondTrigger = advanceOverdriveOnKill(state);
  assert.equal(secondTrigger.triggered, true);
  assert.equal(state.overdriveTimer, 15);
  assert.equal(state.overdriveThreshold, 60);
});

test('all 6 power potions apply distinct buffs (2x HP, 2x Power, Poison, Haste, Solar, Heal)', () => {
  assert.equal(Object.keys(POTION_DEFS).length, 6);
  const player = {
    hp: 60,
    maxHp: 100,
    fuel: 40,
    maxFuel: 100,
    buffs: createEmptyPotionBuffs(),
  };

  applyPotionEffect(player, 100, 'double_hp');
  assert.equal(player.maxHp, 200);
  assert.equal(player.hp, 200);
  assert.ok(player.buffs.doubleHpTimer > 0);

  applyPotionEffect(player, 100, 'double_power');
  assert.equal(player.buffs.doublePowerTimer, 15);

  applyPotionEffect(player, 100, 'poison');
  assert.ok(player.buffs.poisonTimer > 0);

  applyPotionEffect(player, 100, 'haste');
  assert.ok(player.buffs.hasteTimer > 0);

  applyPotionEffect(player, 100, 'lantern_surge');
  assert.equal(player.fuel, 100);
  assert.ok(player.buffs.lanternSurgeTimer > 0);

  assert.equal(pickRandomPotionKind(0.05), 'heal');
  assert.equal(pickRandomPotionKind(0.4), 'double_power');
  assert.equal(pickRandomPotionKind(0.55), 'double_hp');
  assert.equal(pickRandomPotionKind(0.7), 'poison');
  assert.equal(pickRandomPotionKind(0.85), 'haste');
  assert.equal(pickRandomPotionKind(0.95), 'lantern_surge');
});

test('Christmas theme map, mobs, frost splatters, 8 weapons, 8 skins, combo callouts, and daily chest rewards', () => {
  const xmas = getMapDef('christmas');
  assert.equal(xmas.isFestive, true);
  assert.deepEqual(xmas.enemyRoster, ['elf', 'snowman', 'yeti']);
  assert.equal(getSplatterKindForEnemy('elf'), 'frost');
  assert.equal(getSplatterKindForEnemy('snowman'), 'frost');
  assert.equal(getSplatterKindForEnemy('yeti'), 'frost');

  assert.equal(CAVERN_WEAPONS.length, 8);
  assert.equal(CAVERN_OUTFITS.length, 8);
  assert.equal(CYBER_WEAPONS.length, 6);
  assert.equal(CYBER_OUTFITS.length, 4);
  assert.equal(WEAPONS.length, 14);
  assert.equal(OUTFITS.length, 12);
  assert.equal(getWeaponDef('candy_scythe').isFestive, true);
  assert.equal(getWeaponDef('frost_reaver').isFestive, true);
  assert.equal(getOutfitDef('santa_forge').isFestive, true);
  assert.equal(getOutfitDef('frost_claus').isFestive, true);

  assert.equal(getComboCallout(2), '');
  assert.equal(getComboCallout(3), 'TRIPLE SLAY!');
  assert.equal(getComboCallout(5, true), 'FESTIVE FRENZY!');
  assert.equal(getComboCallout(8), 'UNSTOPPABLE!');
  assert.equal(getComboCallout(12), 'GODLIKE!');
  assert.equal(getComboCallout(20), 'CAVERN LEGEND!');

  assert.ok(getDailyRewardCoins(7) > getDailyRewardCoins(1));
});

test('Modern Tech mode has 1 Extreme map, cyber mobs, guns, exo-suits, grenades, custom keybind, and 17 unique kill effects', () => {
  const cyberMaps = getRealmMaps('cyber');
  assert.equal(cyberMaps.length, 1);
  assert.equal(cyberMaps[0].id, 'cyber_citadel');
  assert.equal(CYBER_MAP.difficultyLabel, 'Extreme');
  assert.ok(CYBER_MAP.difficultyMult > getMapDef('basalt').difficultyMult);
  assert.equal(CYBER_MAP.coinMultiplier, 3.0);
  assert.deepEqual(CYBER_MAP.enemyRoster, ['drone', 'cyber_mech', 'apex_juggernaut']);

  // Distinct themed borders across all 5 maps
  const borderPairs = new Set(ALL_MAPS.map((m) => `${m.borderPrimary}-${m.borderSecondary}`));
  assert.equal(borderPairs.size, ALL_MAPS.length);

  // Cyber map generation creates valid rectilinear bunker layout with clear spawn
  const cyberCave = generateCaveMap(44, 34, 48, 2026, 'cyber_citadel');
  assert.equal(cyberCave.mapId, 'cyber_citadel');
  assert.ok(cyberCave.openTiles.length > 220);
  assert.equal(circleCollidesWithCave(cyberCave.spawnX, cyberCave.spawnY, PLAYER_RADIUS, cyberCave), false);

  // Cyber enemy oil splatters
  assert.equal(getSplatterKindForEnemy('drone'), 'oil');
  assert.equal(getSplatterKindForEnemy('cyber_mech'), 'oil');
  assert.equal(getSplatterKindForEnemy('apex_juggernaut'), 'oil');

  // Tech Armory catalog & grenade purchase flow
  assert.equal(getRealmWeapons('cyber').every((w) => w.combatType === 'ranged'), true);
  assert.equal(getRealmOutfits('cyber').length, 4);
  assert.equal(GRENADES.length, 3);

  const inv = createDefaultInventory();
  assert.equal(inv.equippedGrenade, 'frag_grenade');
  assert.equal(purchaseGrenade(inv, 'emp_grenade').ok, false);
  inv.coins = 1000;
  const empPrice = getGrenadeDef('emp_grenade').price;
  assert.equal(purchaseGrenade(inv, 'emp_grenade').ok, true);
  assert.equal(inv.coins, 1000 - empPrice);
  assert.equal(inv.equippedGrenade, 'emp_grenade');

  // Grenade arc height & AoE damage falloff
  assert.equal(computeGrenadeArcHeight(0), 0);
  assert.equal(computeGrenadeArcHeight(1), 0);
  assert.ok(computeGrenadeArcHeight(0.5) > 35);
  assert.equal(computeGrenadeAoEDamage(0, 120, 200), 200);
  assert.ok(computeGrenadeAoEDamage(60, 120, 200) < 200);
  assert.ok(computeGrenadeAoEDamage(119, 120, 200) >= 80);
  assert.equal(computeGrenadeAoEDamage(150, 120, 200), 0);

  // Grenade key bind validation & formatting
  assert.equal(VALID_GRENADE_KEYS.includes('KeyG'), true);
  assert.equal(sanitizeTouchSettings({ grenadeKey: 'KeyQ' }).grenadeKey, 'KeyQ');
  assert.equal(sanitizeTouchSettings({ grenadeKey: 'ShiftLeft' }).grenadeKey, 'ShiftLeft');
  assert.equal(sanitizeTouchSettings({ grenadeKey: 'InvalidKey' }).grenadeKey, 'KeyG');
  assert.equal(formatKeyBindLabel('KeyG'), 'G');
  assert.equal(formatKeyBindLabel('ShiftLeft'), 'SHIFT');

  // All 14 weapons + 3 grenades have 17 distinct kill effects
  const allKillEffects = new Set([
    ...WEAPONS.map((w) => w.killEffect),
    ...GRENADES.map((g) => g.killEffect),
  ]);
  assert.equal(allKillEffects.size, 17);
});

test('Opening 15-second launch boost-ups, tighter gold economy, and higher weapon prices', () => {
  assert.equal(START_BOOST_DURATION, 15);
  assert.equal(START_BOOST_OFFER_WINDOW, 8);
  assert.equal(Object.keys(START_BOOST_DEFS).length, 3);

  // Tighter gold economy
  assert.equal(COIN_GOLD_VALUE, 10);
  assert.ok(COIN_PULL_RADIUS <= 30);
  assert.ok(COIN_MAGNET_PULL_RADIUS >= 200);
  assert.equal(COIN_DROP_LIFETIME, 14);

  // Higher weapon prices
  assert.ok(getWeaponDef('crystal_cleaver').price >= 250);
  assert.ok(getWeaponDef('dragon_scythe').price >= 2500);
  assert.ok(getWeaponDef('hyper_minigun').price >= 3000);
  assert.ok(getGrenadeDef('thermite_grenade').price >= 1200);

  // Boost modifiers
  const inactive = getStartBoostModifiers(null, 0);
  assert.equal(inactive.active, false);
  assert.equal(inactive.speedMult, 1);
  assert.equal(inactive.shieldActive, false);
  assert.equal(inactive.coinPullRadius, COIN_PULL_RADIUS);

  const expired = getStartBoostModifiers('headstart', 0);
  assert.equal(expired.active, false);
  assert.equal(expired.shieldActive, false);
  assert.equal(expired.speedMult, 1);

  const headstart = getStartBoostModifiers('headstart', 12);
  assert.equal(headstart.active, true);
  assert.ok(headstart.speedMult > 1.4);
  assert.equal(headstart.shieldActive, true);
  assert.equal(headstart.infiniteFuel, true);

  const magnet = getStartBoostModifiers('magnet', 12);
  assert.equal(magnet.active, true);
  assert.equal(magnet.coinPullRadius, COIN_MAGNET_PULL_RADIUS);
  assert.equal(magnet.goldMult, 2);
  assert.equal(magnet.scoreMult, 2);

  const overcharge = getStartBoostModifiers('overcharge', 12);
  assert.equal(overcharge.active, true);
  assert.equal(overcharge.damageMult, 2);
  assert.equal(overcharge.infiniteFuel, true);
  assert.ok(overcharge.lanternBonus >= 40);
});




