import type { MapId } from './types';

function hash2d(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Generates an offscreen procedural surface-grain tile (stone, frost-slate, volcanic basalt,
 * mossy shale, or brushed carbon-titanium metal) so terrain never looks like flat solid primitives.
 */
export function createProceduralTerrainGrainTile(mapId: MapId): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const seed =
    mapId === 'obsidian'
      ? 11
      : mapId === 'fungal'
        ? 29
        : mapId === 'basalt'
          ? 47
          : mapId === 'christmas'
            ? 71
            : 97;

  const isCyber = mapId === 'cyber_citadel';

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      if (isCyber) {
        // Horizontal brushed titanium grain + subtle micro-grid weave
        const rowStreak = hash2d(Math.floor(x / 6), y, seed);
        const fine = hash2d(x, y, seed + 7);
        const val = (rowStreak * 0.65 + fine * 0.35 - 0.5) * 28;
        const positive = val >= 0;
        data[idx] = positive ? 182 : 12;
        data[idx + 1] = positive ? 214 : 20;
        data[idx + 2] = positive ? 228 : 34;
        data[idx + 3] = Math.min(34, Math.abs(Math.round(val)));
      } else {
        // Layered 2-octave pitted cavern stone grain (warm/cool tinted, never pure black/white)
        const coarse = hash2d(Math.floor(x / 4), Math.floor(y / 4), seed);
        const medium = hash2d(Math.floor(x / 2), Math.floor(y / 2), seed + 13);
        const fine = hash2d(x, y, seed + 31);
        const n = coarse * 0.5 + medium * 0.3 + fine * 0.2 - 0.5;
        const mag = Math.min(40, Math.abs(Math.round(n * 62)));
        const light = n >= 0;

        if (mapId === 'basalt') {
          data[idx] = light ? 214 : 24;
          data[idx + 1] = light ? 176 : 13;
          data[idx + 2] = light ? 152 : 11;
        } else if (mapId === 'fungal') {
          data[idx] = light ? 168 : 10;
          data[idx + 1] = light ? 204 : 22;
          data[idx + 2] = light ? 186 : 19;
        } else if (mapId === 'christmas') {
          data[idx] = light ? 212 : 14;
          data[idx + 1] = light ? 232 : 26;
          data[idx + 2] = light ? 248 : 44;
        } else {
          data[idx] = light ? 198 : 14;
          data[idx + 1] = light ? 190 : 13;
          data[idx + 2] = light ? 210 : 25;
        }
        data[idx + 3] = mag;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle carved stone mortar fissures or brushed plate rivets
  if (isCyber) {
    ctx.strokeStyle = 'rgba(130, 178, 198, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(size, 64);
    ctx.moveTo(64, 0);
    ctx.lineTo(64, size);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(12, 11, 20, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const sx = hash2d(i, 1, seed) * size;
      const sy = hash2d(i, 2, seed) * size;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (hash2d(i, 3, seed) - 0.5) * 28, sy + (hash2d(i, 4, seed) - 0.5) * 22);
      ctx.stroke();
    }
  }

  return c;
}

/**
 * Generates an offscreen 128x128 monochrome analog film-grain noise tile for subtle post-processing.
 */
export function createFilmGrainTile(): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const v = hash2d(x, y, 503);
      const bright = v > 0.5;
      // Warm-tinted light grain and deep indigo dark grain (never pure #000/#fff)
      data[idx] = bright ? 245 : 14;
      data[idx + 1] = bright ? 238 : 13;
      data[idx + 2] = bright ? 222 : 24;
      data[idx + 3] = Math.round(Math.abs(v - 0.5) * 2 * 22);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
