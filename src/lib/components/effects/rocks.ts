import { seededRandom, valueNoise } from "./random.ts";
import type { Sprite, SpriteSheet } from "./sprites.ts";
import type { Step } from "./startup.ts";
import { smooth } from "#lib/math.ts";

type Vec3 = [number, number, number];

export type Lighting = {
  towardLight: Vec3;
  linearColor: Vec3;
  linearAmbient: Vec3;
};

const EDGE = 1.06;

const paintRock = (size: number, seed: number, lighting: Lighting) => {
  const { towardLight, linearColor: color, linearAmbient: ambient } = lighting;
  const rand = seededRandom(seed);
  const noise = valueNoise(rand);
  const image = new ImageData(size, size);
  const { data } = image;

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
        const fromCenter = Math.sqrt(squared);
        const bowl = -(1 - fromCenter * fromCenter) * c.radius * 0.9;
        const raisedRim = (1.3 - fromCenter) * c.radius * 0.6;
        h += fromCenter < 1 ? bowl : raisedRim;
      }
    }
    return h;
  };

  const half = size / 2;
  const scale = (half * 0.94) / maxOutline;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const step = 1 / scale;

  // A pixel's slope comes from its neighbors' heights, so each height is kept
  // for the others to use.
  const gridWidth = size + 2;
  const heights = new Float64Array(gridWidth * gridWidth).fill(NaN);
  const heightAt = (px: number, py: number) => {
    const i = (py + 1) * gridWidth + px + 1;
    if (Number.isNaN(heights[i])) {
      heights[i] = height((px + 0.5 - half) / scale, (half - py - 0.5) / scale);
    }
    return heights[i];
  };

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const sx = (px + 0.5 - half) / scale;
      const sy = (half - py - 0.5) / scale;
      const untiltedX = sx * cosT + sy * sinT;
      const untiltedY = (-sx * sinT + sy * cosT) / stretch;
      const distance = Math.sqrt(untiltedX * untiltedX + untiltedY * untiltedY);
      // Skips the slower outline for pixels clear of the rock whatever its shape.
      if (distance >= EDGE * maxOutline) continue;
      const reach = outline(Math.atan2(untiltedY, untiltedX));
      const d = distance / reach;
      if (d >= EDGE) continue;

      const z = Math.sqrt(Math.max(0, 1 - d * d));
      const slopeX = (heightAt(px + 1, py) - heightAt(px - 1, py)) / (2 * step);
      const slopeY = (heightAt(px, py - 1) - heightAt(px, py + 1)) / (2 * step);
      let nx = sx / reach - slopeX * 0.68;
      let ny = sy / reach - slopeY * 0.68;
      let nz = z + 0.15;
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= length;
      ny /= length;
      nz /= length;

      const facingLight =
        nx * towardLight[0] + ny * towardLight[1] + nz * towardLight[2];
      const diffuse = Math.max(0, facingLight);
      const grain = 0.85 + noise(sx * 18 + offset, sy * 18) * 0.3;
      const a = albedo * grain;
      const linearRed = a * (diffuse * color[0] + ambient[0]) * (1 + warmth);
      const linearGreen = a * (diffuse * color[1] + ambient[1]);
      const linearBlue = a * (diffuse * color[2] + ambient[2]) * (1 - warmth);
      // Feathered before the smaller copies are made, so the edge stays soft
      // as the rock moves between pixels.
      const alpha = smooth(Math.min(1, (EDGE - d) / 0.24));

      const i = (py * size + px) * 4;
      data[i] = Math.sqrt(Math.min(1, linearRed)) * 255;
      data[i + 1] = Math.sqrt(Math.min(1, linearGreen)) * 255;
      data[i + 2] = Math.sqrt(Math.min(1, linearBlue)) * 255;
      data[i + 3] = alpha * 255;
    }
  }
  return image;
};

export class RockSprites {
  readonly sheet: SpriteSheet;
  readonly sprites: Sprite[] = [];
  readonly paintSteps: Step[];

  constructor(
    sheet: SpriteSheet,
    count: number,
    size: number,
    seed: number,
    lighting: Lighting,
  ) {
    this.sheet = sheet;
    this.paintSteps = Array.from({ length: count }, (_, i) => () => {
      const rock = paintRock(size, seed + i * 7919, lighting);
      this.sprites.push(
        sheet.add((ctx, x, y) => ctx.putImageData(rock, x, y)),
      );
    });
  }
}
