import type { MapId } from './types';

export interface VelocityResult {
  vx: number;
  vy: number;
  speedRatio: number;
}

/**
 * Physics-driven acceleration, deceleration, and subtle directional inertia.
 * Replaces instant linear snapping with weighty, responsive cavern footwork.
 */
export function stepPhysicsVelocity(
  curVx: number,
  curVy: number,
  inputX: number,
  inputY: number,
  maxSpeed: number,
  dt: number,
  accelRate = 17.5,
  decelRate = 13.5
): VelocityResult {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  const inputMag = Math.hypot(inputX, inputY);
  const clampedMag = Math.min(1, inputMag);
  const nx = inputMag > 0.001 ? inputX / inputMag : 0;
  const ny = inputMag > 0.001 ? inputY / inputMag : 0;

  const targetVx = nx * maxSpeed * clampedMag;
  const targetVy = ny * maxSpeed * clampedMag;

  let vx = curVx;
  let vy = curVy;

  if (clampedMag > 0.01) {
    // Higher counter-steering response when reversing direction for crisp turn-around snap
    const dot = curVx * nx + curVy * ny;
    const rate = dot < 0 ? accelRate * 1.45 : accelRate;
    const blend = 1 - Math.exp(-rate * safeDt);
    vx = curVx + (targetVx - curVx) * blend;
    vy = curVy + (targetVy - curVy) * blend;
  } else {
    const friction = Math.exp(-decelRate * safeDt);
    vx = curVx * friction;
    vy = curVy * friction;
    if (Math.hypot(vx, vy) < 3.5) {
      vx = 0;
      vy = 0;
    }
  }

  const speed = Math.hypot(vx, vy);
  return {
    vx,
    vy,
    speedRatio: maxSpeed > 0 ? Math.min(1.25, speed / maxSpeed) : 0,
  };
}

export interface CameraFollowState {
  camX: number;
  camY: number;
  lookX: number;
  lookY: number;
}

/**
 * Smooth damped camera follow with gentle look-ahead in the player's movement & aim direction.
 */
export function stepCameraWithLookAhead(
  camX: number,
  camY: number,
  lookX: number,
  lookY: number,
  playerX: number,
  playerY: number,
  vx: number,
  vy: number,
  aimAngle: number,
  maxSpeed: number,
  dt: number,
  lookAheadMax = 46
): CameraFollowState {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  const speed = Math.hypot(vx, vy);
  const speedRatio = maxSpeed > 0 ? Math.min(1, speed / maxSpeed) : 0;

  // Blend subtle aim look-ahead (16px idle) + velocity lead (up to lookAheadMax when moving)
  const dirX = speed > 12 ? vx / speed : Math.cos(aimAngle);
  const dirY = speed > 12 ? vy / speed : Math.sin(aimAngle);
  const desiredDist = 14 + speedRatio * (lookAheadMax - 14);
  const targetLookX = dirX * desiredDist;
  const targetLookY = dirY * desiredDist;

  const lookBlend = 1 - Math.exp(-5.8 * safeDt);
  const nextLookX = lookX + (targetLookX - lookX) * lookBlend;
  const nextLookY = lookY + (targetLookY - lookY) * lookBlend;

  const targetCamX = playerX + nextLookX;
  const targetCamY = playerY + nextLookY;

  const followBlend = 1 - Math.exp(-9.2 * safeDt);
  return {
    camX: camX + (targetCamX - camX) * followBlend,
    camY: camY + (targetCamY - camY) * followBlend,
    lookX: nextLookX,
    lookY: nextLookY,
  };
}

export interface SpringScaleState {
  scaleX: number;
  scaleY: number;
  velX: number;
  velY: number;
}

/**
 * Underdamped squash-and-stretch spring that returns smoothly to (1, 1) with subtle tactile overshoot.
 */
export function stepSpringScale(
  scaleX: number,
  scaleY: number,
  velX: number,
  velY: number,
  dt: number,
  stiffness = 260,
  damping = 18
): SpringScaleState {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  const ax = (1 - scaleX) * stiffness - velX * damping;
  const ay = (1 - scaleY) * stiffness - velY * damping;
  const nextVelX = velX + ax * safeDt;
  const nextVelY = velY + ay * safeDt;
  const nextScaleX = Math.max(0.68, Math.min(1.38, scaleX + nextVelX * safeDt));
  const nextScaleY = Math.max(0.68, Math.min(1.38, scaleY + nextVelY * safeDt));
  return {
    scaleX: nextScaleX,
    scaleY: nextScaleY,
    velX: nextVelX,
    velY: nextVelY,
  };
}

export type ImpactWeight = 'light' | 'medium' | 'heavy' | 'explosion';

export interface ImpactJuiceProfile {
  hitstopSec: number;
  traumaDelta: number;
  squashX: number;
  squashY: number;
}

export function computeImpactJuice(weight: ImpactWeight): ImpactJuiceProfile {
  switch (weight) {
    case 'light':
      return { hitstopSec: 0, traumaDelta: 0.1, squashX: 1.12, squashY: 0.9 };
    case 'medium':
      return { hitstopSec: 0.032, traumaDelta: 0.24, squashX: 1.18, squashY: 0.85 };
    case 'heavy':
      return { hitstopSec: 0.052, traumaDelta: 0.42, squashX: 1.24, squashY: 0.8 };
    case 'explosion':
      return { hitstopSec: 0.06, traumaDelta: 0.65, squashX: 1.26, squashY: 0.78 };
  }
}

/**
 * Environment-tinted shadow & highlight palettes — strictly avoids pure #000000 and pure #ffffff.
 */
export interface BiomeLightingPalette {
  shadowRgb: string;
  fogRgb: string;
  rimColor: string;
  highlightHex: string;
  ambientMoteColors: [string, string];
  gradeTintRgba: string;
}

export function getBiomeLightingPalette(mapId: MapId): BiomeLightingPalette {
  switch (mapId) {
    case 'fungal':
      return {
        shadowRgb: '8, 17, 15',
        fogRgb: '6, 13, 12',
        rimColor: 'rgba(134, 239, 172, 0.52)',
        highlightHex: '#e6f9ed',
        ambientMoteColors: ['#6ee7b7', '#d9f99d'],
        gradeTintRgba: 'rgba(16, 48, 36, 0.06)',
      };
    case 'basalt':
      return {
        shadowRgb: '19, 10, 9',
        fogRgb: '14, 7, 7',
        rimColor: 'rgba(253, 186, 116, 0.58)',
        highlightHex: '#fef0d6',
        ambientMoteColors: ['#fb923c', '#fde68a'],
        gradeTintRgba: 'rgba(64, 24, 12, 0.06)',
      };
    case 'christmas':
      return {
        shadowRgb: '9, 16, 28',
        fogRgb: '7, 13, 24',
        rimColor: 'rgba(186, 230, 253, 0.58)',
        highlightHex: '#eaf6ff',
        ambientMoteColors: ['#dbeafe', '#bae6fd'],
        gradeTintRgba: 'rgba(18, 38, 62, 0.06)',
      };
    case 'cyber_citadel':
      return {
        shadowRgb: '7, 12, 20',
        fogRgb: '6, 10, 17',
        rimColor: 'rgba(103, 232, 249, 0.56)',
        highlightHex: '#dff6fa',
        ambientMoteColors: ['#38c6d9', '#e89c31'],
        gradeTintRgba: 'rgba(10, 26, 38, 0.05)',
      };
    case 'obsidian':
    default:
      return {
        shadowRgb: '11, 10, 20',
        fogRgb: '8, 8, 16',
        rimColor: 'rgba(251, 198, 116, 0.56)',
        highlightHex: '#fbf2dc',
        ambientMoteColors: ['#f3b749', '#a5c8e4'],
        gradeTintRgba: 'rgba(28, 22, 16, 0.05)',
      };
  }
}

export function formatTintedShadow(mapId: MapId, alpha: number): string {
  const pal = getBiomeLightingPalette(mapId);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${pal.shadowRgb}, ${clamped.toFixed(2)})`;
}

export interface ShellCasingStep {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotation: number;
  vRot: number;
  age: number;
  alpha: number;
  alive: boolean;
}

/**
 * Steps a bouncing ejected shell casing or stone chip with gravity, floor bounces, and natural fade-out.
 */
export function stepShellCasing(
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  rotation: number,
  vRot: number,
  age: number,
  maxAge: number,
  dt: number
): ShellCasingStep {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  const nextAge = age + safeDt;
  if (nextAge >= maxAge) {
    return { x, y, z: 0, vx: 0, vy: 0, vz: 0, rotation, vRot: 0, age: nextAge, alpha: 0, alive: false };
  }

  let nx = x + vx * safeDt;
  let ny = y + vy * safeDt;
  let nz = z + vz * safeDt;
  let nvx = vx;
  let nvy = vy;
  let nvz = vz - 360 * safeDt;
  let nRot = rotation + vRot * safeDt;
  let nvRot = vRot;

  if (nz <= 0) {
    nz = 0;
    if (Math.abs(nvz) > 22) {
      nvz = -nvz * 0.44;
      nvx *= 0.62;
      nvy *= 0.62;
      nvRot *= 0.58;
    } else {
      nvz = 0;
      const groundDrag = Math.exp(-10 * safeDt);
      nvx *= groundDrag;
      nvy *= groundDrag;
      nvRot *= groundDrag;
    }
  }

  const fadeStart = maxAge * 0.65;
  const alpha =
    nextAge <= fadeStart
      ? 0.92
      : Math.max(0, 0.92 * (1 - (nextAge - fadeStart) / Math.max(0.1, maxAge - fadeStart)));

  return {
    x: nx,
    y: ny,
    z: nz,
    vx: nvx,
    vy: nvy,
    vz: nvz,
    rotation: nRot,
    vRot: nvRot,
    age: nextAge,
    alpha,
    alive: true,
  };
}
