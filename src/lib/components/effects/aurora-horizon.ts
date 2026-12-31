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
import { Horizon, type Lens, type MonthStart } from "#lib/horizon.ts";
import { fit } from "./canvas.ts";
import { random, valueNoise } from "./random.ts";
import { clamp, mix, smoothstep } from "#lib/math.ts";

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

const blend = (a: Color, b: Color, t: number): Color => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
const rgba = ([r, g, b]: Color, alpha: number) =>
  `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${clamp(alpha).toFixed(3)})`;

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
class AuroraImage {
  #light: GlobalCompositeOperation;
  #width: number;
  #count: number;
  #canvas = document.createElement("canvas");
  #ctx: CanvasRenderingContext2D;
  #image: ImageData;
  // Red, green, blue and alpha, with the colors multiplied by the alpha.
  #sums: Float32Array;

  constructor(light: GlobalCompositeOperation, width: number, count: number) {
    this.#light = light;
    this.#width = width;
    this.#count = count;
    this.#canvas.width = Math.ceil(COLUMNS_PER_LINE * count);
    this.#canvas.height = (HEIGHT + SKY) / ROW;
    this.#ctx = this.#canvas.getContext("2d")!;
    const { width: columns, height: rows } = this.#canvas;
    this.#image = this.#ctx.createImageData(columns, rows);
    this.#sums = new Float32Array(columns * rows * 4);
  }

  /** Whether it can be used again for these. */
  suits(light: GlobalCompositeOperation, width: number, count: number) {
    return (
      this.#light === light && this.#width === width && this.#count === count
    );
  }

  add({ x, y, slope, spread, rise, color, strength }: Plume) {
    const sums = this.#sums;
    const { width: columns, height: rows } = this.#image;
    const column = (this.#width + SIDE * 2) / columns;
    const addsUp = this.#light === "lighter";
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
  }

  /** Draws what's been added, and starts over. */
  drawOn(target: CanvasRenderingContext2D) {
    const sums = this.#sums;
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
    target.globalCompositeOperation = this.#light;
    target.drawImage(
      this.#canvas,
      -SIDE,
      -SKY,
      this.#width + SIDE * 2,
      HEIGHT + SKY,
    );
    target.globalCompositeOperation = "source-over";
  }
}

/** Draws the horizon, and what stands on it, on a canvas. */
export class AuroraHorizon {
  #ctx: CanvasRenderingContext2D;
  #texture: CanvasRenderingContext2D;
  #lit: CanvasRenderingContext2D;
  #noise = createNoise();
  // What the texture and the lit ground were last drawn for.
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

  /** Gets ready to draw on `canvas`, or returns `null` if it can't. */
  static open(canvas: HTMLCanvasElement): AuroraHorizon | null {
    const ctx = canvas.getContext("2d");
    const texture = document.createElement("canvas").getContext("2d");
    const lit = document.createElement("canvas").getContext("2d");
    return ctx && texture && lit && new AuroraHorizon(ctx, texture, lit);
  }

  draw(scene: Scene) {
    const ctx = this.#ctx;
    const noise = this.#noise;
    const { width, overflow, day, time, lines, lens, sun } = scene;
    const { current, pointed } = scene;
    const palette = day ? DAY : NIGHT;
    const horizon = new Horizon(width, TOP);
    const sunY = horizon.heightAt(sun);
    // How far its light reaches along the ground.
    const sunReach = Math.max(50, width * 0.126);
    const scale = Math.min(devicePixelRatio || 1, 3);
    fit(ctx.canvas, (width + overflow * 2) * scale, (HEIGHT + OVERFLOW * 2) * scale);
    ctx.setTransform(scale, 0, 0, scale, overflow * scale, OVERFLOW * scale);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(-overflow, -OVERFLOW, width + overflow * 2, HEIGHT + OVERFLOW * 2);

    // Dawn, and a cooler light around what's being pointed at.
    ctx.globalCompositeOperation = palette.light;
    glow(ctx, sun, sunY, 96, palette.dawn, palette.dawnStrength);
    if (pointed >= 0 && pointed !== current) {
      const x = lens.across[pointed];
      glow(ctx, x, horizon.heightAt(x) - 10, 56, palette.glow, day ? 0.16 : 0.3);
    }
    ctx.globalCompositeOperation = "source-over";

    this.#paintTexture(scene, palette, horizon, scale);
    this.#lightGround(scene, sunY, scale);
    ctx.drawImage(this.#lit.canvas, 0, TOP, width, GROUND);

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
    if (!this.#aurora?.suits(palette.light, width, lines.length)) {
      this.#aurora = new AuroraImage(palette.light, width, lines.length);
    }
    const aurora = this.#aurora;
    for (const [i, { x, near, color, height }] of looks.entries()) {
      if (i === current) continue;
      const wave = noise(i / 9 + time * 0.12, time * 0.1);
      aurora.add({
        x,
        y: horizon.heightAt(x),
        slope: Math.tan(horizon.leanAt(x)),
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
      const y = horizon.heightAt(x) + 1;
      ctx.strokeStyle = rgba(palette.shadow, palette.shadowStrength * light);
      ctx.lineWidth = mix(1.2, 2.6, near);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (x - sun) * 0.16, y + 5 + 11 * line.length);
      ctx.stroke();
    });

    // The horizon's edge, brightest at the sun.
    const at = clamp(sun / width, 0.02, 0.98);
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
      horizon.leanAt(0) - Math.PI / 2,
      horizon.leanAt(width) - Math.PI / 2,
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
      const lean = horizon.leanAt(x);
      const right = Math.sin(lean);
      const down = -Math.cos(lean);
      const y = horizon.heightAt(x);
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

    this.#drawMonths(scene, palette, horizon);
  }

  /**
   * The ground's bands, following the horizon down and fading out at its
   * other edges. The canvas starts at the horizon's highest point.
   */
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
    ctx.setTransform(scale, 0, 0, scale, 0, -TOP * scale);
    ctx.clearRect(0, TOP, width, GROUND);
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
    const down = ctx.createLinearGradient(0, TOP, 0, HEIGHT);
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
      ctx.fillRect(0, TOP, width, GROUND);
    }
    ctx.globalCompositeOperation = "source-over";
  }

  /** Lights the ground around the sun. */
  #lightGround({ width, sun }: Scene, sunY: number, scale: number) {
    const ctx = this.#lit;
    const texture = this.#texture.canvas;
    // The light falls off too gradually for less than this to show.
    const key = Math.round(sun / 2);
    if (this.#litFor === key) return;
    this.#litFor = key;
    fit(ctx.canvas, texture.width, texture.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(texture, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, -TOP * scale);
    ctx.globalCompositeOperation = "destination-in";
    const reach = Math.max(200, width * 0.45);
    const around = ctx.createRadialGradient(sun, sunY, 0, sun, sunY, reach);
    around.addColorStop(0, "#000");
    around.addColorStop(0.35, "rgb(0 0 0 / 0.71)");
    around.addColorStop(1, "rgb(0 0 0 / 0.42)");
    ctx.fillStyle = around;
    ctx.fillRect(0, TOP, width, GROUND);
  }

  /** A tick where each month begins, and names for those with the room. */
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
    for (const { index, label, year } of months) {
      // Halfway between its newest writing and the one before that.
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
      ctx.fillStyle = rgba(year ? palette.year : palette.month, year ? 0.85 : 0.95);
      ctx.fillText(label, x, horizon.heightAt(x + labelWidth / 2) + 24);
    }
  }
}
