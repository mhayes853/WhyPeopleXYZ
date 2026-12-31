/**
 * Pre-shaded rock sprites, painted once onto a sheet: the planet's asteroid
 * belt and the rocks around the crystal.
 */

import { random, valueNoise } from "./random.ts";
import type { Sprite, SpriteSheet } from "./sprites.ts";
import type { Step } from "./startup.ts";
import { smooth } from "#lib/math.ts";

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

/**
 * Paints one lumpy, cratered rock, `size` pixels square, lit by `lighting`.
 * Every pixel's surface normal comes from an irregular ellipsoid roughened
 * with noise.
 */
const paintRock = (size: number, seed: number, lighting: Lighting) => {
  const { direction: light, color, ambient } = lighting;
  const rand = random(seed);
  const noise = valueNoise(rand);
  const image = new ImageData(size, size);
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
      const alpha = smooth(Math.min(1, (1.06 - d) / 0.24));

      const i = (py * size + px) * 4;
      data[i] = Math.sqrt(Math.min(1, r)) * 255;
      data[i + 1] = Math.sqrt(Math.min(1, g)) * 255;
      data[i + 2] = Math.sqrt(Math.min(1, b)) * 255;
      data[i + 3] = alpha * 255;
    }
  }
  return image;
};

/** Rocks painted onto `sheet`, whose sprites are `size` pixels across. */
export class RockSprites {
  readonly sheet: SpriteSheet;
  /** The rocks painted so far. */
  readonly sprites: Sprite[] = [];
  /** Steps for the startup queue that paint them, one each. */
  readonly steps: Step[];

  constructor(
    sheet: SpriteSheet,
    count: number,
    size: number,
    seed: number,
    lighting: Lighting,
  ) {
    this.sheet = sheet;
    this.steps = Array.from({ length: count }, (_, i) => () => {
      const rock = paintRock(size, seed + i * 7919, lighting);
      this.sprites.push(
        sheet.add((ctx, x, y) => ctx.putImageData(rock, x, y)),
      );
    });
  }
}
