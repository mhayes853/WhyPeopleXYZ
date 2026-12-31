/**
 * Draws the timeline below an article: a planet's horizon with a line for
 * each piece of writing, each giving off a faint aurora. The sun rises at
 * the open article, warming the lines next to it and throwing their
 * shadows across the ground.
 *
 * It's drawn with a 2D canvas, as most of it is a line per writing. The
 * aurora is added up in memory and drawn as one image, since a gradient or
 * an image for each writing takes the browser several times as long. The
 * ground's texture is painted once and kept, and lit again only when the
 * sun moves over it.
 */
import {
  createHorizon,
  type Horizon,
  type Lens,
  type MonthStart,
} from "#lib/horizon.ts";
import { fit } from "./gl.ts";
import { random, valueNoise } from "./rocks.ts";

/** How tall the timeline is, and how far down it the horizon peaks. */
export const HEIGHT = 96;
const TOP = 48;
const GROUND = HEIGHT - TOP;
/** How far the glow reaches past the timeline, above and below it. */
export const OVERFLOW = 70;

type Color = readonly [number, number, number];

/** A writing's line. */
export type Line = {
  /** From 0 to 1, by how much was written. */
  length: number;
  essay: boolean;
  /** Whether the visitor has already opened it. */
  opened: boolean;
};

export type Scene = {
  width: number;
  /** How far the glow can reach to either side before it's cut off. */
  overflow: number;
  day: boolean;
  /** In seconds. The aurora drifts with it. */
  time: number;
  lines: Line[];
  months: MonthStart[];
  lens: Lens;
  /** How far across the sun is. */
  sun: number;
  /** The index of the open article. */
  current: number;
  /** The index of the writing being pointed at, or -1. */
  pointed: number;
};

type Palette = {
  /** The aurora's colors, which it drifts between. */
  aurora: readonly [Color, Color, Color];
  /** What the lines next to the sun turn to. */
  sunlit: Color;
  /** The open article's line, and the one being pointed at. */
  current: Color;
  pointed: Color;
  crystal: Color;
  glow: Color;
  /** The ground's darker and lighter bands. */
  ground: readonly [Color, Color];
  shadow: Color;
  shadowStrength: number;
  /** The light around the sun, and its strength, wide and close. */
  dawn: Color;
  dawnStrength: number;
  sun: Color;
  /** The horizon's edge, and where the sun meets it. */
  rim: Color;
  rimLit: Color;
  /** How strongly the aurora shows. */
  auroraStrength: number;
  year: Color;
  month: Color;
  /** Light adds up at night, but by day it can only tint. */
  light: GlobalCompositeOperation;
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
  crystal: [255, 47, 79],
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
  rimLit: [255, 236, 214],
  auroraStrength: 1,
  year: [255, 255, 255],
  month: [168, 174, 200],
  light: "lighter",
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
  crystal: [224, 24, 58],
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
  rimLit: [150, 60, 20],
  auroraStrength: 0.8,
  year: [11, 15, 29],
  month: [52, 62, 86],
  light: "source-over",
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: Color, b: Color, t: number): Color => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
const smoothstep = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min((x - from) / (to - from), 1));
  return t * t * (3 - 2 * t);
};
const rgba = ([r, g, b]: Color, alpha: number) =>
  `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Math.max(0, Math.min(alpha, 1)).toFixed(3)})`;

/** Finer and finer noise added up, mostly between 0.25 and 0.7. */
const createNoise = () => {
  const layer = valueNoise(random(7));
  return (x: number, y: number) =>
    layer(x, y) * 0.5 +
    layer(x * 2, y * 2) * 0.25 +
    layer(x * 4, y * 4) * 0.125 +
    layer(x * 8, y * 8) * 0.0625;
};

/** A soft round glow. */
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

/** How far down the aurora's light on the ground reaches. */
const BELOW = 15;
// The aurora's image starts this far above the timeline, over the tallest
// aurora, and reaches this far past its sides, for those that lean out.
const SKY = 24;
const SIDE = 12;
// It's so soft that few pixels do: this many across for each writing, and
// one down for every two CSS pixels.
const COLUMNS_PER_LINE = 2.5;
const ROW = 2;

/** One writing's aurora. It fades out toward its sides and its top. */
type Plume = {
  x: number;
  /** Where it stands on the ground. */
  y: number;
  /** How far it leans to the right for each pixel up. */
  slope: number;
  spread: number;
  rise: number;
  color: Color;
  strength: number;
};

/** Adds up auroras into an image. */
const createAuroraImage = (
  light: GlobalCompositeOperation,
  width: number,
  count: number,
) => {
  const canvas = document.createElement("canvas");
  const columns = Math.ceil(COLUMNS_PER_LINE * count);
  const rows = (HEIGHT + SKY) / ROW;
  canvas.width = columns;
  canvas.height = rows;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(columns, rows);
  const column = (width + SIDE * 2) / columns;
  // Red, green, blue and alpha, with the colors multiplied by the alpha.
  const sums = new Float32Array(columns * rows * 4);
  const addsUp = light === "lighter";

  const add = ({ x, y, slope, spread, rise, color, strength }: Plume) => {
    const [red, green, blue] = color;
    // Each pixel stands for the spot at its middle.
    const first = Math.max(0, Math.ceil((y - rise + SKY) / ROW - 0.5));
    const last = Math.min(rows - 1, Math.floor((y + BELOW + SKY) / ROW - 0.5));
    for (let row = first; row <= last; row++) {
      const up = y + SKY - (row + 0.5) * ROW;
      let middle: number;
      let half = spread / column / 2;
      if (up > 0) {
        const t = up / rise;
        middle = strength * 0.265 * (t < 0.5 ? 1 - 0.8 * t : 1.2 * (1 - t));
      } else {
        // Its light on the ground is a little wider.
        middle = strength * 0.228 * (1 + up / BELOW);
        half *= 1.15;
      }
      const center = (x + slope * up + SIDE) / column - 0.5;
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
  };

  /** Draws what's been added, and starts over. */
  const drawOn = (target: CanvasRenderingContext2D) => {
    const { data } = image;
    for (let at = 0; at < sums.length; at += 4) {
      const alpha = sums[at + 3];
      data[at + 3] = alpha * 255;
      if (alpha === 0) continue;
      data[at] = sums[at] / alpha;
      data[at + 1] = sums[at + 1] / alpha;
      data[at + 2] = sums[at + 2] / alpha;
    }
    sums.fill(0);
    ctx.putImageData(image, 0, 0);
    target.globalCompositeOperation = light;
    target.drawImage(canvas, -SIDE, -SKY, width + SIDE * 2, HEIGHT + SKY);
    target.globalCompositeOperation = "source-over";
  };

  /** Whether it can be used again for these. */
  const suits = (
    otherLight: GlobalCompositeOperation,
    otherWidth: number,
    otherCount: number,
  ) => light === otherLight && width === otherWidth && count === otherCount;

  return { add, drawOn, suits };
};

export type AuroraHorizon = {
  draw: (scene: Scene) => void;
};

export const createAuroraHorizon = (
  canvas: HTMLCanvasElement,
): AuroraHorizon | null => {
  const ctx = canvas.getContext("2d");
  const texture = document.createElement("canvas");
  const lit = document.createElement("canvas");
  const textureCtx = texture.getContext("2d");
  const litCtx = lit.getContext("2d");
  if (!ctx || !textureCtx || !litCtx) return null;

  const noise = createNoise();
  // What the texture and the lit ground were last drawn for.
  let textured = "";
  let litFor: number | undefined;
  let aurora: ReturnType<typeof createAuroraImage> | undefined;

  /**
   * The ground's bands, following the horizon down and fading out at its
   * other edges. The canvas starts at the horizon's highest point.
   */
  const paintTexture = (
    { width, day }: Scene,
    palette: Palette,
    { heightAt }: Horizon,
    scale: number,
  ) => {
    const key = `${width} ${day} ${scale}`;
    if (textured === key) return;
    textured = key;
    litFor = undefined;
    fit(texture, width * scale, GROUND * scale);
    textureCtx.setTransform(scale, 0, 0, scale, 0, -TOP * scale);
    textureCtx.clearRect(0, TOP, width, GROUND);
    textureCtx.save();
    textureCtx.beginPath();
    textureCtx.moveTo(0, HEIGHT);
    for (let x = 0; x <= width; x += 4) textureCtx.lineTo(x, heightAt(x));
    textureCtx.lineTo(width, heightAt(width));
    textureCtx.lineTo(width, HEIGHT);
    textureCtx.clip();
    textureCtx.lineWidth = 1.6;
    for (let depth = 0; depth < GROUND; depth++) {
      const band = smoothstep(0.32, 0.62, noise(depth / 8, 3.3));
      const shade = 0.78 + 0.44 * noise(depth / 3.1, 1.7);
      const color = blend(palette.ground[0], palette.ground[1], band);
      textureCtx.strokeStyle = rgba(
        [color[0] * shade, color[1] * shade, color[2] * shade],
        1,
      );
      textureCtx.beginPath();
      for (let x = -4; x <= width + 4; x += 8) {
        const y =
          heightAt(Math.max(0, Math.min(x, width))) +
          depth +
          (noise(x / 70 + 9, depth / 8) - 0.48) * 7;
        textureCtx.lineTo(x, y);
      }
      textureCtx.stroke();
    }
    textureCtx.restore();

    textureCtx.globalCompositeOperation = "destination-in";
    const down = textureCtx.createLinearGradient(0, TOP, 0, HEIGHT);
    down.addColorStop(0, "#000");
    down.addColorStop(0.45, "rgb(0 0 0 / 0.62)");
    down.addColorStop(1, "transparent");
    const sides = textureCtx.createLinearGradient(0, 0, width, 0);
    sides.addColorStop(0, "transparent");
    sides.addColorStop(0.1, "#000");
    sides.addColorStop(0.9, "#000");
    sides.addColorStop(1, "transparent");
    for (const mask of [down, sides]) {
      textureCtx.fillStyle = mask;
      textureCtx.fillRect(0, TOP, width, GROUND);
    }
    textureCtx.globalCompositeOperation = "source-over";
  };

  /** Lights the ground around the sun. */
  const lightGround = ({ width, sun }: Scene, sunY: number, scale: number) => {
    // The light falls off too gradually for less than this to show.
    const key = Math.round(sun / 2);
    if (litFor === key) return;
    litFor = key;
    fit(lit, texture.width, texture.height);
    litCtx.setTransform(1, 0, 0, 1, 0, 0);
    litCtx.globalCompositeOperation = "copy";
    litCtx.drawImage(texture, 0, 0);
    litCtx.setTransform(scale, 0, 0, scale, 0, -TOP * scale);
    litCtx.globalCompositeOperation = "destination-in";
    const reach = Math.max(200, width * 0.45);
    const around = litCtx.createRadialGradient(sun, sunY, 0, sun, sunY, reach);
    around.addColorStop(0, "#000");
    around.addColorStop(0.35, "rgb(0 0 0 / 0.71)");
    around.addColorStop(1, "rgb(0 0 0 / 0.42)");
    litCtx.fillStyle = around;
    litCtx.fillRect(0, TOP, width, GROUND);
  };

  const draw = (scene: Scene) => {
    const { width, overflow, day, time, lines, lens, sun } = scene;
    const { current, pointed } = scene;
    const palette = day ? DAY : NIGHT;
    const horizon = createHorizon(width, TOP);
    const { heightAt, leanAt } = horizon;
    const sunY = heightAt(sun);
    // How far its light reaches along the ground.
    const sunReach = Math.max(50, width * 0.126);
    const scale = Math.min(devicePixelRatio || 1, 3);
    fit(canvas, (width + overflow * 2) * scale, (HEIGHT + OVERFLOW * 2) * scale);
    ctx.setTransform(scale, 0, 0, scale, overflow * scale, OVERFLOW * scale);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(-overflow, -OVERFLOW, width + overflow * 2, HEIGHT + OVERFLOW * 2);

    // Dawn, and a cooler light around what's being pointed at.
    ctx.globalCompositeOperation = palette.light;
    glow(ctx, sun, sunY, 96, palette.dawn, palette.dawnStrength);
    if (pointed >= 0 && pointed !== current) {
      const x = lens.across[pointed];
      glow(ctx, x, heightAt(x) - 10, 56, palette.glow, day ? 0.16 : 0.3);
    }
    ctx.globalCompositeOperation = "source-over";

    paintTexture(scene, palette, horizon, scale);
    lightGround(scene, sunY, scale);
    ctx.drawImage(lit, 0, TOP, width, GROUND);

    // What each line looks like.
    const looks = lines.map((line, i) => {
      const x = lens.across[i];
      const near = lens.near[i];
      const hue = smoothstep(0.3, 0.62, noise(i / 16, 2.2 + time * 0.03)) * 2;
      const [blue, violet, magenta] = palette.aurora;
      const color = line.essay
        ? palette.crystal
        : blend(
            hue < 1 ? blend(blue, violet, hue) : blend(violet, magenta, hue - 1),
            palette.sunlit,
            Math.min(1, Math.exp(-(((x - sun) / sunReach) ** 2)) * 1.15),
          );
      return {
        x,
        near,
        color,
        height: (6 + 25 * line.length) * (1 + 0.4 * near),
      };
    });

    // The aurora over each, and its light on the ground.
    if (!aurora?.suits(palette.light, width, lines.length)) {
      aurora = createAuroraImage(palette.light, width, lines.length);
    }
    for (const [i, { x, near, color, height }] of looks.entries()) {
      if (i === current) continue;
      const wave = noise(i / 9 + time * 0.12, time * 0.1);
      aurora.add({
        x,
        y: heightAt(x),
        slope: Math.tan(leanAt(x)),
        spread: (width / lines.length) * 3 + near * 4,
        rise: height * 1.15 + 12 * wave + 4,
        color,
        strength: palette.auroraStrength * (lines[i].opened ? 0.5 : 1),
      });
    }
    aurora.drawOn(ctx);

    // Shadows, away from the sun and only near it.
    lines.forEach((line, i) => {
      const { x, near } = looks[i];
      const light = Math.exp(-(((x - sun) / (sunReach * 1.4)) ** 2));
      if (light < 0.05 || i === current) return;
      const y = heightAt(x) + 1;
      ctx.strokeStyle = rgba(palette.shadow, palette.shadowStrength * light);
      ctx.lineWidth = mix(1.2, 2.6, near);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (x - sun) * 0.16, y + 5 + 11 * line.length);
      ctx.stroke();
    });

    // The horizon's edge, brightest at the sun.
    const at = Math.max(0.02, Math.min(sun / width, 0.98));
    const reach = Math.min(0.22, at, 1 - at) * 0.98;
    const edge = ctx.createLinearGradient(0, 0, width, 0);
    edge.addColorStop(0, rgba(palette.rim, 0.1));
    edge.addColorStop(at - reach, rgba(palette.rim, 0.5));
    edge.addColorStop(at, rgba(palette.rimLit, 1));
    edge.addColorStop(at + reach, rgba(palette.rim, 0.5));
    edge.addColorStop(1, rgba(palette.rim, 0.1));
    ctx.strokeStyle = edge;
    ctx.beginPath();
    ctx.arc(
      width / 2,
      TOP + horizon.radius,
      horizon.radius,
      leanAt(0) - Math.PI / 2,
      leanAt(width) - Math.PI / 2,
    );
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.16;
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 1;
    ctx.stroke();

    // The sun, with a flare that ends before the canvas does.
    ctx.globalCompositeOperation = palette.light;
    glow(ctx, sun, sunY - 1, 32, palette.sun, 0.95);
    const from = Math.max(-overflow, sun - 96);
    const to = Math.min(width + overflow, sun + 96);
    const flare = ctx.createLinearGradient(from, 0, to, 0);
    flare.addColorStop(0, rgba([255, 200, 150], 0));
    flare.addColorStop((sun - from) / (to - from), rgba([255, 240, 225], 0.85));
    flare.addColorStop(1, rgba([255, 200, 150], 0));
    ctx.fillStyle = flare;
    ctx.fillRect(from, sunY - 1.6, to - from, 1.2);
    ctx.globalCompositeOperation = "source-over";

    // The lines themselves.
    ctx.lineCap = "round";
    lines.forEach((line, i) => {
      const { x, near, height } = looks[i];
      const isCurrent = i === current;
      const isPointed = i === pointed;
      let { color } = looks[i];
      if (!line.essay) {
        if (isCurrent) color = palette.current;
        else if (isPointed) color = palette.pointed;
      }
      const thickness =
        mix(width < 480 ? 1.2 : 2, 3.6, near) + (isCurrent ? 0.6 : 0);
      const alpha =
        isCurrent || isPointed
          ? 1
          : (0.86 + 0.14 * near) * (line.opened ? 0.45 : 1);
      // Up from the ground isn't quite straight up.
      const lean = leanAt(x);
      const right = Math.sin(lean);
      const down = -Math.cos(lean);
      const y = heightAt(x);
      if (isCurrent || isPointed || (line.essay && !line.opened)) {
        ctx.globalCompositeOperation = palette.light;
        glow(
          ctx,
          x + right * height * 0.7,
          y + down * height * 0.7,
          isPointed ? 18 : 9,
          line.essay ? palette.crystal : palette.glow,
          isPointed ? 0.6 : 0.35,
        );
        ctx.globalCompositeOperation = "source-over";
      }
      // Its round ends are part of its height.
      const from = 1 + thickness / 2;
      const to = 1 + height - thickness / 2;
      ctx.strokeStyle = rgba(color, alpha);
      ctx.lineWidth = thickness;
      ctx.beginPath();
      ctx.moveTo(x + right * from, y + down * from);
      ctx.lineTo(x + right * to, y + down * to);
      ctx.stroke();
    });
    ctx.lineCap = "butt";

    drawMonths(scene, palette, horizon);
  };

  /** A tick where each month begins, and names for those with the room. */
  const drawMonths = (
    { width, months, lens }: Scene,
    palette: Palette,
    { heightAt, radius }: Horizon,
  ) => {
    ctx.font = "500 12px Geist, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(palette.year, 0.3);
    let free = 0;
    for (const { index, label, year } of months) {
      // Halfway between its newest writing and the one before that.
      const x =
        index > 0 ? (lens.across[index - 1] + lens.across[index]) / 2 : 0;
      if (index > 0) {
        const y = heightAt(x) + 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - ((x - width / 2) / radius) * 6, y + 6);
        ctx.stroke();
      }
      const labelWidth = ctx.measureText(label).width;
      if (x < free || x + labelWidth > width) continue;
      free = x + labelWidth + 12;
      ctx.fillStyle = rgba(year ? palette.year : palette.month, year ? 0.85 : 0.95);
      ctx.fillText(label, x, heightAt(x + labelWidth / 2) + 24);
    }
  };

  return { draw };
};
