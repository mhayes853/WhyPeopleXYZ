/**
 * Pre-shaded rock sprites, painted once onto a 2D canvas and then drawn as
 * images: the home page's asteroid belt and the rocks around the crystal.
 */

import type { Step } from "./startup.ts";

type Vec3 = [number, number, number];

export type Lighting = {
  /**
   * Direction to the light, in the sprite's space: x right, y up, z toward
   * the viewer. Normalized.
   */
  direction: Vec3;
  /** The light's color, in linear light. */
  color: Vec3;
  /** Light reaching every side, in linear light. */
  ambient: Vec3;
};

/** A small seeded random number generator, so rocks look the same each visit. */
export const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Smooth 2D value noise, from 0 to 1, that repeats every 64 units. */
export const valueNoise = (rand: () => number) => {
  // A power of two, so the mask below wraps around the grid.
  const size = 64;
  const wrap = size - 1;
  const grid = Float32Array.from({ length: size * size }, rand);
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let fx = x - xi;
    let fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const left = xi & wrap;
    const right = (xi + 1) & wrap;
    const upper = (yi & wrap) * size;
    const lower = ((yi + 1) & wrap) * size;
    const top = grid[upper + left] + (grid[upper + right] - grid[upper + left]) * fx;
    const bottom =
      grid[lower + left] + (grid[lower + right] - grid[lower + left]) * fx;
    return top + (bottom - top) * fy;
  };
};

/**
 * Paints one lumpy, cratered rock, `size` pixels square, lit by `lighting`.
 * Every pixel's surface normal comes from an irregular ellipsoid roughened
 * with noise.
 */
export const paintRock = (size: number, seed: number, lighting: Lighting) => {
  const { direction: light, color, ambient } = lighting;
  const rand = random(seed);
  const noise = valueNoise(rand);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(size, size);
  const { data } = image;

  // An irregular outline: the radius wobbles with the angle.
  const lobes = [2, 3, 4, 5, 7].map((k) => ({
    k,
    amplitude: ((0.3 + rand() * 0.7) * 0.22) / Math.sqrt(k - 1),
    phase: rand() * Math.PI * 2,
  }));
  const stretch = 0.72 + rand() * 0.28;
  const tilt = rand() * Math.PI;
  const outline = (angle: number) => {
    let sum = 0;
    for (const l of lobes) sum += l.amplitude * Math.cos(l.k * angle + l.phase);
    return 1 + sum;
  };
  const maxOutline = 1 + lobes.reduce((sum, l) => sum + l.amplitude, 0);

  const craters = Array.from({ length: 3 + Math.floor(rand() * 5) }, () => {
    const angle = rand() * Math.PI * 2;
    const distance = Math.sqrt(rand()) * 0.75;
    return {
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      radius: 0.08 + rand() * 0.2,
    };
  });

  const albedo = 0.2 + rand() * 0.1;
  const warmth = rand() * 0.06;
  const offset = rand() * 50;
  const height = (x: number, y: number) => {
    let h =
      (noise(x * 2.2 + offset, y * 2.2) - 0.5) * 0.5 +
      (noise(x * 5 + offset, y * 5 + 9) - 0.5) * 0.22 +
      (noise(x * 11 + 3, y * 11 + offset) - 0.5) * 0.08;
    for (const c of craters) {
      const cx = (x - c.x) / c.radius;
      const cy = (y - c.y) / c.radius;
      const squared = cx * cx + cy * cy;
      if (squared < 1.3 * 1.3) {
        const dd = Math.sqrt(squared);
        // A bowl with a slightly raised rim.
        h += dd < 1 ? -(1 - dd * dd) * c.radius * 0.9 : (1.3 - dd) * c.radius * 0.6;
      }
    }
    return h;
  };

  const half = size / 2;
  const scale = (half * 0.94) / maxOutline;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const step = 1 / scale;

  // The surface's slope at a pixel comes from the heights of the pixels
  // around it, so each height is kept for its neighbors to use. The grid is
  // a pixel larger than the sprite on every side.
  const across = size + 2;
  const heights = new Float64Array(across * across).fill(NaN);
  const heightAt = (px: number, py: number) => {
    const i = (py + 1) * across + px + 1;
    if (Number.isNaN(heights[i])) {
      heights[i] = height((px + 0.5 - half) / scale, (half - py - 0.5) / scale);
    }
    return heights[i];
  };

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      // Rock space, y up, before the outline's tilt and squash.
      const sx = (px + 0.5 - half) / scale;
      const sy = (half - py - 0.5) / scale;
      const rx = sx * cosT + sy * sinT;
      const ry = (-sx * sinT + sy * cosT) / stretch;
      const distance = Math.sqrt(rx * rx + ry * ry);
      // Clear of the rock wherever its outline is.
      if (distance >= 1.06 * maxOutline) continue;
      const reach = outline(Math.atan2(ry, rx));
      const d = distance / reach;
      if (d >= 1.06) continue;

      const z = Math.sqrt(Math.max(0, 1 - d * d));
      // The base ellipsoid's normal, roughened by the height field.
      const gx = (heightAt(px + 1, py) - heightAt(px - 1, py)) / (2 * step);
      const gy = (heightAt(px, py - 1) - heightAt(px, py + 1)) / (2 * step);
      let nx = sx / reach - gx * 0.68;
      let ny = sy / reach - gy * 0.68;
      let nz = z + 0.15;
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= length;
      ny /= length;
      nz /= length;

      const diffuse = Math.max(0, nx * light[0] + ny * light[1] + nz * light[2]);
      const grain = 0.85 + noise(sx * 18 + offset, sy * 18) * 0.3;
      const a = albedo * grain;
      // Linear light.
      const r = a * (diffuse * color[0] + ambient[0]) * (1 + warmth);
      const g = a * (diffuse * color[1] + ambient[1]);
      const b = a * (diffuse * color[2] + ambient[2]) * (1 - warmth);
      // Feather the silhouette before making the smaller copies, so the
      // edge stays soft as the rock moves between pixels.
      const t = Math.min(1, (1.06 - d) / 0.24);
      const alpha = t * t * (3 - 2 * t);

      const i = (py * size + px) * 4;
      data[i] = Math.sqrt(Math.min(1, r)) * 255;
      data[i + 1] = Math.sqrt(Math.min(1, g)) * 255;
      data[i + 2] = Math.sqrt(Math.min(1, b)) * 255;
      data[i + 3] = alpha * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
};

const SMALLEST_SPRITE = 3;

/**
 * Halves a sprite down to `SMALLEST_SPRITE`, smallest first, so rocks drawn
 * a few pixels wide come from a copy near their size. Shrinking the full
 * sprite that far skips most of its pixels and makes small rocks sparkle as
 * they move.
 */
export const spriteSizes = (sprite: HTMLCanvasElement) => {
  const sizes = [sprite];
  while (sizes[0].width > SMALLEST_SPRITE) {
    const larger = sizes[0];
    const smaller = document.createElement("canvas");
    smaller.width = smaller.height = larger.width / 2;
    const ctx = smaller.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(larger, 0, 0, smaller.width, smaller.height);
    sizes.unshift(smaller);
  }
  return sizes;
};

/** Where one size of a sprite is on its sheet: a square, in pixels. */
export type SpriteCell = { x: number; y: number; size: number };

/**
 * Every sprite in every size, on one canvas. A scene draws hundreds of
 * rocks a frame, and the browser can draw a run of images from the same
 * canvas in one go, where each image from a canvas of its own is a
 * separate piece of work for the GPU.
 */
export type SpriteSheet = {
  canvas: HTMLCanvasElement;
  /** Each sprite's sizes, smallest first. */
  sprites: SpriteCell[][];
};

// Clear pixels between the sprites on a sheet, so none shows at the edge
// of its neighbor when it's drawn smaller.
const SHEET_GAP = 2;

/**
 * Steps for the startup queue that paint `count` rock sprites, one each,
 * onto the returned `sheet`, each in all its sizes.
 */
export const spriteSteps = (
  count: number,
  size: number,
  seed: number,
  lighting: Lighting,
) => {
  // A sprite's sizes sit side by side in a strip, smallest first, and the
  // strips are stacked in columns that make the sheet roughly square.
  const sizes: number[] = [];
  for (let s = size; s >= SMALLEST_SPRITE; s /= 2) sizes.unshift(s);
  const stripWidth = sizes.reduce((sum, s) => sum + s + SHEET_GAP, 0);
  const stripHeight = size + SHEET_GAP;
  const columns = Math.max(
    1,
    Math.round(Math.sqrt((count * stripHeight) / stripWidth)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = columns * stripWidth;
  canvas.height = Math.ceil(count / columns) * stripHeight;
  const ctx = canvas.getContext("2d")!;

  const sprites: SpriteCell[][] = [];
  const steps: Step[] = Array.from({ length: count }, (_, i) => () => {
    let x = (i % columns) * stripWidth;
    const y = Math.floor(i / columns) * stripHeight;
    sprites[i] = spriteSizes(paintRock(size, seed + i * 7919, lighting)).map(
      (copy) => {
        ctx.drawImage(copy, x, y);
        const cell = { x, y, size: copy.width };
        x += copy.width + SHEET_GAP;
        return cell;
      },
    );
  });
  const sheet: SpriteSheet = { canvas, sprites };
  return { sheet, steps };
};

/**
 * Draws a sprite `width` CSS pixels wide with its top-left at (`x`, `y`),
 * from the smallest of its sizes at least as wide as it is on the canvas,
 * where `scale` is the canvas's pixels per CSS pixel.
 */
export const drawSprite = (
  ctx: CanvasRenderingContext2D,
  sheet: SpriteSheet,
  sprite: number,
  x: number,
  y: number,
  width: number,
  scale: number,
) => {
  const sizes = sheet.sprites[sprite];
  let level = 0;
  while (level < sizes.length - 1 && sizes[level].size < width * scale) {
    level++;
  }
  const cell = sizes[level];
  ctx.drawImage(
    sheet.canvas,
    cell.x,
    cell.y,
    cell.size,
    cell.size,
    x,
    y,
    width,
    width,
  );
};
