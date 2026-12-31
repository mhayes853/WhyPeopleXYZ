import { Horizon, type Lens, type MonthStart } from "#lib/horizon.ts";
import { fit } from "./canvas.ts";
import { seededRandom, valueNoise } from "./random.ts";
import { clamp, mix, smoothstep } from "#lib/math.ts";

export const HEIGHT = 96;
const HORIZON_TOP = 48;
const GROUND = HEIGHT - HORIZON_TOP;
export const OVERFLOW = 70;

type Color = readonly [number, number, number];

export type Line = {
  length: number;
  essay: boolean;
  opened: boolean;
};

export type Scene = {
  width: number;
  overflow: number;
  day: boolean;
  seconds: number;
  lines: Line[];
  months: MonthStart[];
  lens: Lens;
  sunX: number;
  currentIndex: number;
  pointedIndex: number;
};

type Look = {
  x: number;
  magnification: number;
  color: Color;
  height: number;
};

type Frame = Scene & {
  palette: Palette;
  horizon: Horizon;
  sunY: number;
  sunReach: number;
  looks: Look[];
};

type Palette = {
  aurora: readonly [Color, Color, Color];
  sunlit: Color;
  current: Color;
  pointed: Color;
  essay: Color;
  glow: Color;
  ground: readonly [Color, Color];
  shadow: Color;
  shadowStrength: number;
  dawn: Color;
  dawnStrength: number;
  sun: Color;
  rim: Color;
  rimAtSun: Color;
  auroraStrength: number;
  year: Color;
  month: Color;
  // Light adds up at night, but by day it can only tint.
  glowBlend: GlobalCompositeOperation;
};

const NIGHT: Palette = {
  aurora: [
    [98, 112, 255],
    [156, 104, 255],
    [204, 98, 252],
  ],
  sunlit: [255, 214, 140],
  current: [255, 250, 242],
  pointed: [255, 255, 255],
  essay: [255, 47, 79],
  glow: [190, 160, 255],
  ground: [
    [80, 58, 91],
    [143, 126, 199],
  ],
  shadow: [10, 3, 2],
  shadowStrength: 0.6,
  dawn: [255, 140, 80],
  dawnStrength: 0.4,
  sun: [255, 214, 170],
  rim: [190, 170, 255],
  rimAtSun: [255, 236, 214],
  auroraStrength: 1,
  year: [255, 255, 255],
  month: [168, 174, 200],
  glowBlend: "lighter",
};

const DAY: Palette = {
  aurora: [
    [58, 74, 205],
    [112, 58, 212],
    [148, 46, 200],
  ],
  sunlit: [176, 78, 24],
  current: [110, 34, 10],
  pointed: [11, 15, 29],
  essay: [224, 24, 58],
  glow: [91, 63, 208],
  ground: [
    [126, 135, 180],
    [200, 193, 223],
  ],
  shadow: [40, 40, 80],
  shadowStrength: 0.3,
  dawn: [255, 164, 74],
  dawnStrength: 0.65,
  sun: [255, 176, 72],
  rim: [70, 84, 140],
  rimAtSun: [150, 60, 20],
  auroraStrength: 0.8,
  year: [11, 15, 29],
  month: [52, 62, 86],
  glowBlend: "source-over",
};

const blend = (a: Color, b: Color, t: number): Color => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
const rgba = ([r, g, b]: Color, alpha: number) =>
  `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${clamp(alpha).toFixed(3)})`;

const createLayeredNoise = () => {
  const layer = valueNoise(seededRandom(7));
  return (x: number, y: number) =>
    layer(x, y) * 0.5 +
    layer(x * 2, y * 2) * 0.25 +
    layer(x * 4, y * 4) * 0.125 +
    layer(x * 8, y * 8) * 0.0625;
};

const glow = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: Color,
  alpha: number,
) => {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, rgba(color, alpha));
  gradient.addColorStop(0.4, rgba(color, alpha * 0.33));
  gradient.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

const GROUND_LIGHT_DEPTH = 15;
const GROUND_LIGHT_WIDENING = 1.15;
const ROOM_ABOVE = 24;
const ROOM_BESIDE = 12;
// The auroras are so soft that few pixels are enough.
const COLUMNS_PER_LINE = 2.5;
const CSS_PIXELS_PER_ROW = 2;

type Plume = {
  x: number;
  y: number;
  slope: number;
  spread: number;
  rise: number;
  color: Color;
  strength: number;
};

// Adding the auroras up in memory and drawing one image is several times quicker
// than having the browser draw a gradient or an image for each.
class AuroraImage {
  #blend: GlobalCompositeOperation;
  #width: number;
  #count: number;
  #canvas = document.createElement("canvas");
  #ctx: CanvasRenderingContext2D;
  #image: ImageData;
  #premultipliedSums: Float32Array;

  constructor(blend: GlobalCompositeOperation, width: number, count: number) {
    this.#blend = blend;
    this.#width = width;
    this.#count = count;
    this.#canvas.width = Math.ceil(COLUMNS_PER_LINE * count);
    this.#canvas.height = (HEIGHT + ROOM_ABOVE) / CSS_PIXELS_PER_ROW;
    this.#ctx = this.#canvas.getContext("2d")!;
    const { width: columns, height: rows } = this.#canvas;
    this.#image = this.#ctx.createImageData(columns, rows);
    this.#premultipliedSums = new Float32Array(columns * rows * 4);
  }

  suits(blend: GlobalCompositeOperation, width: number, count: number) {
    return (
      this.#blend === blend && this.#width === width && this.#count === count
    );
  }

  add({ x, y, slope, spread, rise, color, strength }: Plume) {
    const sums = this.#premultipliedSums;
    const { width: columns, height: rows } = this.#image;
    const column = (this.#width + ROOM_BESIDE * 2) / columns;
    const addsUp = this.#blend === "lighter";
    const [red, green, blue] = color;
    const pixelMiddle = 0.5;
    const rowAt = (y: number) =>
      (y + ROOM_ABOVE) / CSS_PIXELS_PER_ROW - pixelMiddle;
    const first = Math.max(0, Math.ceil(rowAt(y - rise)));
    const last = Math.min(rows - 1, Math.floor(rowAt(y + GROUND_LIGHT_DEPTH)));
    for (let row = first; row <= last; row++) {
      const up = y + ROOM_ABOVE - (row + pixelMiddle) * CSS_PIXELS_PER_ROW;
      let middle: number;
      let half = spread / column / 2;
      if (up > 0) {
        const t = up / rise;
        middle = strength * 0.265 * (t < 0.5 ? 1 - 0.8 * t : 1.2 * (1 - t));
      } else {
        middle = strength * 0.228 * (1 + up / GROUND_LIGHT_DEPTH);
        half *= GROUND_LIGHT_WIDENING;
      }
      const center = (x + slope * up + ROOM_BESIDE) / column - pixelMiddle;
      const from = Math.max(0, Math.ceil(center - half));
      const to = Math.min(columns - 1, Math.floor(center + half));
      for (let i = from; i <= to; i++) {
        const across = (i - center) / half;
        const alpha = middle * (1 - across * across);
        const rest = addsUp ? 1 : 1 - alpha;
        const at = (row * columns + i) * 4;
        sums[at] = sums[at] * rest + red * alpha;
        sums[at + 1] = sums[at + 1] * rest + green * alpha;
        sums[at + 2] = sums[at + 2] * rest + blue * alpha;
        sums[at + 3] = sums[at + 3] * rest + alpha;
      }
    }
  }

  drawOn(target: CanvasRenderingContext2D) {
    const sums = this.#premultipliedSums;
    const { data } = this.#image;
    for (let at = 0; at < sums.length; at += 4) {
      const alpha = sums[at + 3];
      data[at + 3] = alpha * 255;
      if (alpha === 0) continue;
      data[at] = sums[at] / alpha;
      data[at + 1] = sums[at + 1] / alpha;
      data[at + 2] = sums[at + 2] / alpha;
    }
    sums.fill(0);
    this.#ctx.putImageData(this.#image, 0, 0);
    target.globalCompositeOperation = this.#blend;
    target.drawImage(
      this.#canvas,
      -ROOM_BESIDE,
      -ROOM_ABOVE,
      this.#width + ROOM_BESIDE * 2,
      HEIGHT + ROOM_ABOVE,
    );
    target.globalCompositeOperation = "source-over";
  }
}

export class AuroraHorizon {
  #ctx: CanvasRenderingContext2D;
  #texture: CanvasRenderingContext2D;
  #lit: CanvasRenderingContext2D;
  #noise = createLayeredNoise();
  #textured = "";
  #litFor: number | undefined;
  #aurora: AuroraImage | undefined;

  constructor(
    ctx: CanvasRenderingContext2D,
    texture: CanvasRenderingContext2D,
    lit: CanvasRenderingContext2D,
  ) {
    this.#ctx = ctx;
    this.#texture = texture;
    this.#lit = lit;
  }

  static open(canvas: HTMLCanvasElement): AuroraHorizon | null {
    const ctx = canvas.getContext("2d");
    const texture = document.createElement("canvas").getContext("2d");
    const lit = document.createElement("canvas").getContext("2d");
    return ctx && texture && lit && new AuroraHorizon(ctx, texture, lit);
  }

  draw(scene: Scene) {
    const ctx = this.#ctx;
    const { width, overflow, day, sunX } = scene;
    const palette = day ? DAY : NIGHT;
    const horizon = new Horizon(width, HORIZON_TOP);
    const sunReach = Math.max(50, width * 0.126);
    const frame: Frame = {
      ...scene,
      palette,
      horizon,
      sunY: horizon.heightAt(sunX),
      sunReach,
      looks: this.#looksOf(scene, palette, sunReach),
    };

    const scale = Math.min(devicePixelRatio || 1, 3);
    const fullWidth = width + overflow * 2;
    const fullHeight = HEIGHT + OVERFLOW * 2;
    fit(ctx.canvas, fullWidth * scale, fullHeight * scale);
    ctx.setTransform(scale, 0, 0, scale, overflow * scale, OVERFLOW * scale);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(-overflow, -OVERFLOW, fullWidth, fullHeight);

    this.#drawDawn(frame);
    this.#paintTexture(scene, palette, horizon, scale);
    this.#lightGround(scene, frame.sunY, scale);
    ctx.drawImage(this.#lit.canvas, 0, HORIZON_TOP, width, GROUND);
    this.#drawAuroras(frame);
    this.#drawShadows(frame);
    this.#drawRim(frame);
    this.#drawSun(frame);
    this.#drawLines(frame);
    this.#drawMonths(scene, palette, horizon);
  }

  #looksOf(
    { lines, lens, seconds, sunX }: Scene,
    palette: Palette,
    sunReach: number,
  ): Look[] {
    return lines.map((line, i) => {
      const x = lens.across[i];
      const magnification = lens.magnification[i];
      const drift = this.#noise(i / 16, 2.2 + seconds * 0.03);
      const hue = smoothstep(0.3, 0.62, drift) * 2;
      const [blue, violet, magenta] = palette.aurora;
      const auroraColor =
        hue < 1 ? blend(blue, violet, hue) : blend(violet, magenta, hue - 1);
      const sunlight = Math.exp(-(((x - sunX) / sunReach) ** 2)) * 1.15;
      return {
        x,
        magnification,
        color: line.essay
          ? palette.essay
          : blend(auroraColor, palette.sunlit, Math.min(1, sunlight)),
        height: (6 + 25 * line.length) * (1 + 0.4 * magnification),
      };
    });
  }

  #drawDawn(frame: Frame) {
    const ctx = this.#ctx;
    const { palette, horizon, lens, day, sunX, sunY } = frame;
    const { currentIndex, pointedIndex } = frame;
    ctx.globalCompositeOperation = palette.glowBlend;
    glow(ctx, sunX, sunY, 96, palette.dawn, palette.dawnStrength);
    if (pointedIndex >= 0 && pointedIndex !== currentIndex) {
      const x = lens.across[pointedIndex];
      const y = horizon.heightAt(x) - 10;
      glow(ctx, x, y, 56, palette.glow, day ? 0.16 : 0.3);
    }
    ctx.globalCompositeOperation = "source-over";
  }

  #drawAuroras(frame: Frame) {
    const { width, lines, palette, horizon, looks, seconds } = frame;
    if (!this.#aurora?.suits(palette.glowBlend, width, lines.length)) {
      this.#aurora = new AuroraImage(palette.glowBlend, width, lines.length);
    }
    const aurora = this.#aurora;
    for (const [i, { x, magnification, color, height }] of looks.entries()) {
      if (i === frame.currentIndex) continue;
      const wave = this.#noise(i / 9 + seconds * 0.12, seconds * 0.1);
      aurora.add({
        x,
        y: horizon.heightAt(x),
        slope: Math.tan(horizon.leanAt(x)),
        spread: (width / lines.length) * 3 + magnification * 4,
        rise: height * 1.15 + 12 * wave + 4,
        color,
        strength: palette.auroraStrength * (lines[i].opened ? 0.5 : 1),
      });
    }
    aurora.drawOn(this.#ctx);
  }

  #drawShadows(frame: Frame) {
    const ctx = this.#ctx;
    const { lines, looks, palette, horizon, sunX, sunReach } = frame;
    lines.forEach((line, i) => {
      const { x, magnification } = looks[i];
      const light = Math.exp(-(((x - sunX) / (sunReach * 1.4)) ** 2));
      if (light < 0.05 || i === frame.currentIndex) return;
      const y = horizon.heightAt(x) + 1;
      const awayFromSun = (x - sunX) * 0.16;
      ctx.strokeStyle = rgba(palette.shadow, palette.shadowStrength * light);
      ctx.lineWidth = mix(1.2, 2.6, magnification);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + awayFromSun, y + 5 + 11 * line.length);
      ctx.stroke();
    });
  }

  #drawRim({ width, palette, horizon, sunX }: Frame) {
    const ctx = this.#ctx;
    const at = clamp(sunX / width, 0.02, 0.98);
    const reach = Math.min(0.22, at, 1 - at) * 0.98;
    const brightestAtSun = ctx.createLinearGradient(0, 0, width, 0);
    brightestAtSun.addColorStop(0, rgba(palette.rim, 0.1));
    brightestAtSun.addColorStop(at - reach, rgba(palette.rim, 0.5));
    brightestAtSun.addColorStop(at, rgba(palette.rimAtSun, 1));
    brightestAtSun.addColorStop(at + reach, rgba(palette.rim, 0.5));
    brightestAtSun.addColorStop(1, rgba(palette.rim, 0.1));
    ctx.strokeStyle = brightestAtSun;
    ctx.beginPath();
    ctx.arc(
      width / 2,
      HORIZON_TOP + horizon.radius,
      horizon.radius,
      horizon.leanAt(0) - Math.PI / 2,
      horizon.leanAt(width) - Math.PI / 2,
    );
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.16;
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 1;
    ctx.stroke();
  }

  #drawSun({ width, overflow, palette, sunX, sunY }: Frame) {
    const ctx = this.#ctx;
    ctx.globalCompositeOperation = palette.glowBlend;
    glow(ctx, sunX, sunY - 1, 32, palette.sun, 0.95);
    const from = Math.max(-overflow, sunX - 96);
    const to = Math.min(width + overflow, sunX + 96);
    const flare = ctx.createLinearGradient(from, 0, to, 0);
    flare.addColorStop(0, rgba([255, 200, 150], 0));
    flare.addColorStop((sunX - from) / (to - from), rgba([255, 240, 225], 0.85));
    flare.addColorStop(1, rgba([255, 200, 150], 0));
    ctx.fillStyle = flare;
    ctx.fillRect(from, sunY - 1.6, to - from, 1.2);
    ctx.globalCompositeOperation = "source-over";
  }

  #drawLines(frame: Frame) {
    const ctx = this.#ctx;
    const { width, lines, looks, palette, horizon } = frame;
    ctx.lineCap = "round";
    lines.forEach((line, i) => {
      const { x, magnification, height } = looks[i];
      const isCurrent = i === frame.currentIndex;
      const isPointed = i === frame.pointedIndex;
      let { color } = looks[i];
      if (!line.essay) {
        if (isCurrent) color = palette.current;
        else if (isPointed) color = palette.pointed;
      }
      const thickness =
        mix(width < 480 ? 1.2 : 2, 3.6, magnification) + (isCurrent ? 0.6 : 0);
      const alpha =
        isCurrent || isPointed
          ? 1
          : (0.86 + 0.14 * magnification) * (line.opened ? 0.45 : 1);
      const lean = horizon.leanAt(x);
      const upX = Math.sin(lean);
      const upY = -Math.cos(lean);
      const y = horizon.heightAt(x);
      if (isCurrent || isPointed || (line.essay && !line.opened)) {
        ctx.globalCompositeOperation = palette.glowBlend;
        glow(
          ctx,
          x + upX * height * 0.7,
          y + upY * height * 0.7,
          isPointed ? 18 : 9,
          line.essay ? palette.essay : palette.glow,
          isPointed ? 0.6 : 0.35,
        );
        ctx.globalCompositeOperation = "source-over";
      }
      // The line's round ends are part of its height.
      const from = 1 + thickness / 2;
      const to = 1 + height - thickness / 2;
      ctx.strokeStyle = rgba(color, alpha);
      ctx.lineWidth = thickness;
      ctx.beginPath();
      ctx.moveTo(x + upX * from, y + upY * from);
      ctx.lineTo(x + upX * to, y + upY * to);
      ctx.stroke();
    });
    ctx.lineCap = "butt";
  }

  #paintTexture(
    { width, day }: Scene,
    palette: Palette,
    horizon: Horizon,
    scale: number,
  ) {
    const ctx = this.#texture;
    const noise = this.#noise;
    const key = `${width} ${day} ${scale}`;
    if (this.#textured === key) return;
    this.#textured = key;
    this.#litFor = undefined;
    fit(ctx.canvas, width * scale, GROUND * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, -HORIZON_TOP * scale);
    ctx.clearRect(0, HORIZON_TOP, width, GROUND);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    for (let x = 0; x <= width; x += 4) ctx.lineTo(x, horizon.heightAt(x));
    ctx.lineTo(width, horizon.heightAt(width));
    ctx.lineTo(width, HEIGHT);
    ctx.clip();
    ctx.lineWidth = 1.6;
    for (let depth = 0; depth < GROUND; depth++) {
      const band = smoothstep(0.32, 0.62, noise(depth / 8, 3.3));
      const shade = 0.78 + 0.44 * noise(depth / 3.1, 1.7);
      const color = blend(palette.ground[0], palette.ground[1], band);
      ctx.strokeStyle = rgba(
        [color[0] * shade, color[1] * shade, color[2] * shade],
        1,
      );
      ctx.beginPath();
      for (let x = -4; x <= width + 4; x += 8) {
        const y =
          horizon.heightAt(clamp(x, 0, width)) +
          depth +
          (noise(x / 70 + 9, depth / 8) - 0.48) * 7;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    ctx.globalCompositeOperation = "destination-in";
    const down = ctx.createLinearGradient(0, HORIZON_TOP, 0, HEIGHT);
    down.addColorStop(0, "#000");
    down.addColorStop(0.45, "rgb(0 0 0 / 0.62)");
    down.addColorStop(1, "transparent");
    const sides = ctx.createLinearGradient(0, 0, width, 0);
    sides.addColorStop(0, "transparent");
    sides.addColorStop(0.1, "#000");
    sides.addColorStop(0.9, "#000");
    sides.addColorStop(1, "transparent");
    for (const mask of [down, sides]) {
      ctx.fillStyle = mask;
      ctx.fillRect(0, HORIZON_TOP, width, GROUND);
    }
    ctx.globalCompositeOperation = "source-over";
  }

  #lightGround({ width, sunX }: Scene, sunY: number, scale: number) {
    const ctx = this.#lit;
    const texture = this.#texture.canvas;
    // The light falls off too gradually for less than this to show.
    const key = Math.round(sunX / 2);
    if (this.#litFor === key) return;
    this.#litFor = key;
    fit(ctx.canvas, texture.width, texture.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(texture, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, -HORIZON_TOP * scale);
    ctx.globalCompositeOperation = "destination-in";
    const reach = Math.max(200, width * 0.45);
    const around = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, reach);
    around.addColorStop(0, "#000");
    around.addColorStop(0.35, "rgb(0 0 0 / 0.71)");
    around.addColorStop(1, "rgb(0 0 0 / 0.42)");
    ctx.fillStyle = around;
    ctx.fillRect(0, HORIZON_TOP, width, GROUND);
  }

  #drawMonths(
    { width, months, lens }: Scene,
    palette: Palette,
    horizon: Horizon,
  ) {
    const ctx = this.#ctx;
    ctx.font = "500 12px Geist, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(palette.year, 0.3);
    let free = 0;
    for (const { index, label, hasYear } of months) {
      const x =
        index > 0 ? (lens.across[index - 1] + lens.across[index]) / 2 : 0;
      if (index > 0) {
        const y = horizon.heightAt(x) + 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - ((x - width / 2) / horizon.radius) * 6, y + 6);
        ctx.stroke();
      }
      const labelWidth = ctx.measureText(label).width;
      if (x < free || x + labelWidth > width) continue;
      free = x + labelWidth + 12;
      ctx.fillStyle = hasYear
        ? rgba(palette.year, 0.85)
        : rgba(palette.month, 0.95);
      ctx.fillText(label, x, horizon.heightAt(x + labelWidth / 2) + 24);
    }
  }
}
