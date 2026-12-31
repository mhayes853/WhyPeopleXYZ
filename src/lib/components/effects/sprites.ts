/**
 * Sprites: small images painted once onto a sheet, and drawn from it by the
 * hundred, all in one call to the GPU.
 */

import type { DrawOptions, Source, Stage } from "./stage.ts";
import FRAGMENT from "./shaders/sprite.frag.glsl?raw";
import VERTEX from "./shaders/sprite.vert.glsl?raw";

/** The shader the batches use, to prepare with a stage's others. */
export const SPRITE_SHADER: Source = {
  vertex: VERTEX,
  fragment: FRAGMENT,
  attributes: ["aCorner", "aPlace", "aCell", "aTint", "aHeight"],
};

/** Where one size of a sprite is on its sheet, in pixels. */
export type Cell = { x: number; y: number; width: number; height: number };

/** A sprite's sizes, smallest first. */
export type Sprite = readonly Cell[];

const SMALLEST = 3;
// Clear pixels between the sprites on a sheet, so none shows at the edge of
// its neighbor when it's drawn smaller.
const GAP = 2;

export type SpriteSheet = {
  canvas: HTMLCanvasElement;
  sprites: Sprite[];
  /**
   * Adds a sprite. `paint` paints it in the `size` pixels right and down
   * from (`x`, `y`).
   */
  add: (
    paint: (ctx: CanvasRenderingContext2D, x: number, y: number) => void,
  ) => Sprite;
};

/**
 * Makes a sheet with room for `count` square sprites. Each is halved down to
 * a few pixels, so ones drawn small come from a copy near their size:
 * shrinking the full sprite that far skips most of its pixels, and makes it
 * sparkle as it moves.
 */
export const createSheet = (count: number, size: number): SpriteSheet => {
  // A sprite's sizes sit side by side in a strip, smallest first, and the
  // strips are stacked in columns that make the sheet roughly square.
  const sizes: number[] = [];
  for (let s = size; s >= SMALLEST; s /= 2) sizes.unshift(s);
  const stripWidth = sizes.reduce((sum, s) => sum + s + GAP, 0);
  const stripHeight = size + GAP;
  const columns = Math.max(
    1,
    Math.round(Math.sqrt((count * stripHeight) / stripWidth)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = columns * stripWidth;
  canvas.height = Math.ceil(count / columns) * stripHeight;
  // It's painted a pixel at a time and copied onto itself, then handed to
  // WebGL, all of which is quicker outside the GPU.
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";

  const sprites: Sprite[] = [];
  return {
    canvas,
    sprites,
    add: (paint) => {
      const i = sprites.length;
      let x = (i % columns) * stripWidth;
      const y = Math.floor(i / columns) * stripHeight;
      const cells = sizes.map((s) => {
        const cell = { x, y, width: s, height: s };
        x += s + GAP;
        return cell;
      });
      paint(ctx, cells.at(-1)!.x, y);
      for (let level = cells.length - 2; level >= 0; level--) {
        const [to, from] = [cells[level], cells[level + 1]];
        // prettier-ignore
        ctx.drawImage(
          canvas,
          from.x, from.y, from.width, from.height,
          to.x, to.y, to.width, to.height,
        );
      }
      sprites.push(cells);
      return cells;
    },
  };
};

/** Paints a soft disc of light, `size` pixels across, for `SpriteSheet.add`. */
export const paintGlow =
  (size: number, stops: readonly (readonly [at: number, color: string])[]) =>
  (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    const r = size / 2;
    const glow = ctx.createRadialGradient(x + r, y + r, 0, x + r, y + r, r);
    for (const [at, color] of stops) glow.addColorStop(at, color);
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, size, size);
  };

/** The smallest of a sprite's sizes at least `width` pixels wide. */
export const sizeFor = (sprite: Sprite, width: number) =>
  sprite.find((cell) => cell.width >= width) ?? sprite.at(-1)!;

/** One pixel out of the middle of a sprite, to draw plain shapes with. */
export const middleOf = (sprite: Sprite): Cell => {
  const { x, y, width, height } = sprite.at(-1)!;
  return { x: x + width / 2, y: y + height / 2, width: 0, height: 0 };
};

type Color = readonly [number, number, number];
const WHITE: Color = [1, 1, 1];

export type SpriteBatch = {
  /** Empties the batch, to fill it again. */
  clear: () => void;
  /**
   * Adds a rectangle showing `cell`, centered at (`x`, `y`). `turn` is the
   * direction its right side faces, as a cosine and a sine.
   */
  add: (
    cell: Cell,
    x: number,
    y: number,
    width: number,
    height: number,
    alpha: number,
    look?: { color?: Color; turn?: readonly [number, number] },
  ) => void;
  /**
   * Draws the batch, in the order it was added. It's kept, so it can be
   * drawn again without filling it again.
   */
  draw: (options?: DrawOptions) => void;
};

// Numbers for each sprite: its place, cell, tint and height.
const STRIDE = 13;

export type SpriteRenderer = {
  /** Sets how many canvas pixels make a CSS pixel. */
  setScale: (scale: number) => void;
  /** Gets ready to draw from a sheet. */
  load: () => {
    /** Hands over the sheet, once it's painted or whenever it's changed. */
    upload: (canvas: HTMLCanvasElement) => void;
    /** `capacity` is how many sprites it starts with room for. */
    batch: (capacity: number) => SpriteBatch;
  };
};

/** Draws batches of sprites on a stage. */
export const createSpriteRenderer = (stage: Stage): SpriteRenderer => {
  const { gl } = stage;
  const instancing = gl.getExtension("ANGLE_instanced_arrays");
  if (!instancing) throw new Error("Can't draw sprites in batches");
  const shader = stage.shader(SPRITE_SHADER);
  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW,
  );

  const createBatch = (
    capacity: number,
    sheet: { texture: WebGLTexture; width: number; height: number },
  ): SpriteBatch => {
    const buffer = gl.createBuffer();
    let data = new Float32Array(capacity * STRIDE);
    let count = 0;
    let changed = false;

    return {
      clear: () => {
        count = 0;
        changed = true;
      },
      add: (cell, x, y, width, height, alpha, look) => {
        if ((count + 1) * STRIDE > data.length) {
          const larger = new Float32Array(data.length * 2 + STRIDE);
          larger.set(data);
          data = larger;
        }
        const [cos, sin] = look?.turn ?? [1, 0];
        const [red, green, blue] = look?.color ?? WHITE;
        let at = count++ * STRIDE;
        data[at++] = x;
        data[at++] = y;
        data[at++] = (cos * width) / 2;
        data[at++] = (sin * width) / 2;
        data[at++] = cell.x / sheet.width;
        data[at++] = cell.y / sheet.height;
        data[at++] = cell.width / sheet.width;
        data[at++] = cell.height / sheet.height;
        data[at++] = red * alpha;
        data[at++] = green * alpha;
        data[at++] = blue * alpha;
        data[at++] = alpha;
        data[at] = height / 2;
      },
      draw: (options) => {
        if (count === 0) return;
        shader.set({ uSheet: sheet.texture });
        shader.begin(options);
        gl.bindBuffer(gl.ARRAY_BUFFER, corners);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        if (changed) {
          changed = false;
          gl.bufferData(
            gl.ARRAY_BUFFER,
            data.subarray(0, count * STRIDE),
            gl.DYNAMIC_DRAW,
          );
        }
        let offset = 0;
        [4, 4, 4, 1].forEach((size, i) => {
          const location = i + 1;
          gl.enableVertexAttribArray(location);
          // prettier-ignore
          gl.vertexAttribPointer(
            location, size, gl.FLOAT, false, STRIDE * 4, offset * 4,
          );
          instancing.vertexAttribDivisorANGLE(location, 1);
          offset += size;
        });
        instancing.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, count);
        // The other layers only use the first.
        for (let i = 1; i <= 4; i++) gl.disableVertexAttribArray(i);
      },
    };
  };

  return {
    setScale: (scale) => shader.set({ uScale: scale }),
    load: () => {
      const image = stage.texture({ premultiply: true });
      const sheet = { texture: image.texture, width: 1, height: 1 };
      return {
        upload: (canvas) => {
          sheet.width = canvas.width;
          sheet.height = canvas.height;
          image.upload(canvas);
        },
        batch: (capacity) => createBatch(capacity, sheet),
      };
    },
  };
};
