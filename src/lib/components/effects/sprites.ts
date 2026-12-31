/**
 * Sprites: small images painted once onto a sheet, and drawn from it by the
 * hundred, all in one call to the GPU.
 */

import type {
  DrawOptions,
  Shader,
  Source,
  Stage,
  Texture,
} from "./stage.ts";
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

/**
 * A sheet with room for `count` square sprites. Each is halved down to a few
 * pixels, so ones drawn small come from a copy near their size: shrinking
 * the full sprite that far skips most of its pixels, and makes it sparkle as
 * it moves.
 */
export class SpriteSheet {
  readonly canvas = document.createElement("canvas");
  #ctx: CanvasRenderingContext2D;
  // A sprite's sizes sit side by side in a strip, smallest first, and the
  // strips are stacked in columns that make the sheet roughly square.
  #sizes: number[] = [];
  #stripWidth: number;
  #stripHeight: number;
  #columns: number;
  #count = 0;

  constructor(count: number, size: number) {
    for (let s = size; s >= SMALLEST; s /= 2) this.#sizes.unshift(s);
    this.#stripWidth = this.#sizes.reduce((sum, s) => sum + s + GAP, 0);
    this.#stripHeight = size + GAP;
    this.#columns = Math.max(
      1,
      Math.round(Math.sqrt((count * this.#stripHeight) / this.#stripWidth)),
    );
    this.canvas.width = this.#columns * this.#stripWidth;
    this.canvas.height = Math.ceil(count / this.#columns) * this.#stripHeight;
    // It's painted a pixel at a time and copied onto itself, then handed to
    // WebGL, all of which is quicker outside the GPU.
    this.#ctx = this.canvas.getContext("2d", { willReadFrequently: true })!;
    this.#ctx.imageSmoothingQuality = "high";
  }

  /**
   * Adds a sprite. `paint` paints it in the `size` pixels right and down
   * from (`x`, `y`).
   */
  add(
    paint: (ctx: CanvasRenderingContext2D, x: number, y: number) => void,
  ): Sprite {
    const i = this.#count++;
    let x = (i % this.#columns) * this.#stripWidth;
    const y = Math.floor(i / this.#columns) * this.#stripHeight;
    const cells = this.#sizes.map((s) => {
      const cell = { x, y, width: s, height: s };
      x += s + GAP;
      return cell;
    });
    paint(this.#ctx, cells.at(-1)!.x, y);
    for (let level = cells.length - 2; level >= 0; level--) {
      const [to, from] = [cells[level], cells[level + 1]];
      // prettier-ignore
      this.#ctx.drawImage(
        this.canvas,
        from.x, from.y, from.width, from.height,
        to.x, to.y, to.width, to.height,
      );
    }
    return cells;
  }
}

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

// Numbers for each sprite: its place, cell, tint and height.
const STRIDE = 13;

/** Draws batches of sprites on a stage. */
export class SpriteRenderer {
  #stage: Stage;
  #instancing: ANGLE_instanced_arrays;
  #shader: Shader;
  #corners: WebGLBuffer;

  constructor(stage: Stage) {
    const { gl } = stage;
    const instancing = gl.getExtension("ANGLE_instanced_arrays");
    if (!instancing) throw new Error("Can't draw sprites in batches");
    this.#stage = stage;
    this.#instancing = instancing;
    this.#shader = stage.shader(SPRITE_SHADER);
    this.#corners = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#corners);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
  }

  /** Sets how many canvas pixels make a CSS pixel. */
  setScale(scale: number) {
    this.#shader.set({ uScale: scale });
  }

  /** Gets ready to draw from a sheet. */
  load(): LoadedSheet {
    return new LoadedSheet(this, this.#stage);
  }

  /** Draws `count` sprites from what a batch put in `buffer`. */
  draw(
    texture: WebGLTexture,
    buffer: WebGLBuffer,
    count: number,
    options?: DrawOptions,
  ) {
    const { gl } = this.#stage;
    this.#shader.set({ uSheet: texture });
    this.#shader.begin(options);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#corners);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    let offset = 0;
    [4, 4, 4, 1].forEach((size, i) => {
      const location = i + 1;
      gl.enableVertexAttribArray(location);
      // prettier-ignore
      gl.vertexAttribPointer(
        location, size, gl.FLOAT, false, STRIDE * 4, offset * 4,
      );
      this.#instancing.vertexAttribDivisorANGLE(location, 1);
      offset += size;
    });
    this.#instancing.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, count);
    // The other layers only use the first.
    for (let i = 1; i <= 4; i++) gl.disableVertexAttribArray(i);
  }
}

/** A sheet the GPU has, to draw batches from. */
class LoadedSheet {
  width = 1;
  height = 1;
  #renderer: SpriteRenderer;
  #gl: WebGLRenderingContext;
  #image: Texture;

  constructor(renderer: SpriteRenderer, stage: Stage) {
    this.#renderer = renderer;
    this.#gl = stage.gl;
    this.#image = stage.texture({ premultiply: true });
  }

  get texture(): WebGLTexture {
    return this.#image.texture;
  }

  /** Hands over the sheet, once it's painted or whenever it's changed. */
  upload(canvas: HTMLCanvasElement) {
    this.width = canvas.width;
    this.height = canvas.height;
    this.#image.upload(canvas);
  }

  /** `capacity` is how many sprites it starts with room for. */
  batch(capacity: number): SpriteBatch {
    return new SpriteBatch(this.#renderer, this.#gl, this, capacity);
  }
}

export class SpriteBatch {
  #renderer: SpriteRenderer;
  #gl: WebGLRenderingContext;
  #sheet: LoadedSheet;
  #buffer: WebGLBuffer;
  #data: Float32Array<ArrayBuffer>;
  #count = 0;
  #changed = false;

  constructor(
    renderer: SpriteRenderer,
    gl: WebGLRenderingContext,
    sheet: LoadedSheet,
    capacity: number,
  ) {
    this.#renderer = renderer;
    this.#gl = gl;
    this.#sheet = sheet;
    this.#buffer = gl.createBuffer()!;
    this.#data = new Float32Array(capacity * STRIDE);
  }

  /** Empties the batch, to fill it again. */
  clear() {
    this.#count = 0;
    this.#changed = true;
  }

  /**
   * Adds a rectangle showing `cell`, centered at (`x`, `y`). `turn` is the
   * direction its right side faces, as a cosine and a sine.
   */
  add(
    cell: Cell,
    x: number,
    y: number,
    width: number,
    height: number,
    alpha: number,
    look?: { color?: Color; turn?: readonly [number, number] },
  ) {
    if ((this.#count + 1) * STRIDE > this.#data.length) {
      const larger = new Float32Array(this.#data.length * 2 + STRIDE);
      larger.set(this.#data);
      this.#data = larger;
    }
    const data = this.#data;
    const sheet = this.#sheet;
    const [cos, sin] = look?.turn ?? [1, 0];
    const [red, green, blue] = look?.color ?? WHITE;
    let at = this.#count++ * STRIDE;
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
  }

  /**
   * Draws the batch, in the order it was added. It's kept, so it can be
   * drawn again without filling it again.
   */
  draw(options?: DrawOptions) {
    if (this.#count === 0) return;
    if (this.#changed) {
      this.#changed = false;
      const gl = this.#gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        this.#data.subarray(0, this.#count * STRIDE),
        gl.DYNAMIC_DRAW,
      );
    }
    this.#renderer.draw(
      this.#sheet.texture,
      this.#buffer,
      this.#count,
      options,
    );
  }
}
