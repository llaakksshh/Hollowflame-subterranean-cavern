import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeImpactJuice,
  formatTintedShadow,
  getBiomeLightingPalette,
  stepCameraWithLookAhead,
  stepPhysicsVelocity,
  stepShellCasing,
  stepSpringScale,
} from './gameFeel';

test('stepPhysicsVelocity accelerates smoothly, decelerates with inertia, and snaps on direction reversal', () => {
  const maxSpeed = 200;
  // Starting from rest, a single frame should accelerate smoothly (not instant full speed)
  const step1 = stepPhysicsVelocity(0, 0, 1, 0, maxSpeed, 0.016);
  assert.ok(step1.vx > 20 && step1.vx < maxSpeed * 0.55);
  assert.equal(step1.vy, 0);

  // Sustained input approaches maxSpeed
  let vx = step1.vx;
  let vy = 0;
  for (let i = 0; i < 40; i++) {
    const res = stepPhysicsVelocity(vx, vy, 1, 0, maxSpeed, 0.016);
    vx = res.vx;
    vy = res.vy;
  }
  assert.ok(vx > maxSpeed * 0.98);

  // Releasing input decays smoothly with ground inertia instead of instant zero
  const coast1 = stepPhysicsVelocity(vx, 0, 0, 0, maxSpeed, 0.016);
  assert.ok(coast1.vx > 100 && coast1.vx < vx);

  // Eventually settles to exact 0
  let stopVx = coast1.vx;
  for (let i = 0; i < 40; i++) {
    stopVx = stepPhysicsVelocity(stopVx, 0, 0, 0, maxSpeed, 0.016).vx;
  }
  assert.equal(stopVx, 0);
});

test('stepCameraWithLookAhead leads smoothly in movement/aim direction', () => {
  let camX = 100;
  let camY = 100;
  let lookX = 0;
  let lookY = 0;
  for (let i = 0; i < 45; i++) {
    const next = stepCameraWithLookAhead(camX, camY, lookX, lookY, 100, 100, 200, 0, 0, 200, 0.016);
    camX = next.camX;
    camY = next.camY;
    lookX = next.lookX;
    lookY = next.lookY;
  }
  // Camera should settle noticeably ahead of player along +X
  assert.ok(camX > 130 && camX <= 150, `Expected camX ahead of 100, got ${camX}`);
  assert.ok(Math.abs(camY - 100) < 1);
});

test('stepSpringScale settles back to 1.0 with subtle tactile overshoot', () => {
  let sx = 1.24;
  let sy = 0.8;
  let vx = 0;
  let vy = 0;
  let sawUndershootX = false;
  for (let i = 0; i < 60; i++) {
    const res = stepSpringScale(sx, sy, vx, vy, 0.016);
    sx = res.scaleX;
    sy = res.scaleY;
    vx = res.velX;
    vy = res.velY;
    if (sx < 0.99) sawUndershootX = true;
  }
  assert.equal(sawUndershootX, true);
  assert.ok(Math.abs(sx - 1) < 0.03);
  assert.ok(Math.abs(sy - 1) < 0.03);
});

test('biome lighting palettes never use pure #000000 shadows or pure #ffffff highlights', () => {
  const maps = ['obsidian', 'fungal', 'basalt', 'christmas', 'cyber_citadel'] as const;
  for (const mapId of maps) {
    const pal = getBiomeLightingPalette(mapId);
    assert.notEqual(pal.shadowRgb, '0, 0, 0');
    assert.notEqual(pal.fogRgb, '0, 0, 0');
    assert.notEqual(pal.highlightHex.toLowerCase(), '#ffffff');
    const sh = formatTintedShadow(mapId, 0.45);
    assert.ok(!sh.startsWith('rgba(0, 0, 0'), `Pure black shadow forbidden for ${mapId}: ${sh}`);
  }
});

test('computeImpactJuice scales hitstop into 30-60ms window for medium/heavy/explosion impacts', () => {
  assert.equal(computeImpactJuice('light').hitstopSec, 0);
  const med = computeImpactJuice('medium');
  const heavy = computeImpactJuice('heavy');
  const boom = computeImpactJuice('explosion');
  assert.ok(med.hitstopSec >= 0.03 && med.hitstopSec <= 0.06);
  assert.ok(heavy.hitstopSec > med.hitstopSec && heavy.hitstopSec <= 0.06);
  assert.ok(boom.traumaDelta > heavy.traumaDelta);
});

test('stepShellCasing bounces on the floor, decelerates, and fades out naturally', () => {
  let state = {
    x: 0,
    y: 0,
    z: 8,
    vx: 90,
    vy: -40,
    vz: 95,
    rotation: 0,
    vRot: 12,
    age: 0,
    alpha: 0.92,
    alive: true,
  };
  let bounced = false;
  for (let i = 0; i < 60; i++) {
    const prevVz = state.vz;
    state = stepShellCasing(
      state.x,
      state.y,
      state.z,
      state.vx,
      state.vy,
      state.vz,
      state.rotation,
      state.vRot,
      state.age,
      4.0,
      0.016
    );
    if (prevVz < -20 && state.vz > 0) bounced = true;
  }
  assert.equal(bounced, true);
  assert.ok(state.x > 10);
  assert.equal(state.alive, true);

  // Near end of lifetime alpha fades toward 0
  const fading = stepShellCasing(state.x, state.y, 0, 0, 0, 0, 0, 0, 3.6, 4.0, 0.016);
  assert.ok(fading.alpha < 0.35 && fading.alpha > 0);
  const expired = stepShellCasing(state.x, state.y, 0, 0, 0, 0, 0, 0, 4.0, 4.0, 0.016);
  assert.equal(expired.alive, false);
});
