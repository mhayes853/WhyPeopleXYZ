import type {
  DrawOptions,
  Shader,
  Source,
  Stage,
  Texture,
} from "./stage.ts";
import FRAGMENT from "./shaders/sprite.frag.glsl?raw";
import VERTEX from "./shaders/sprite.vert.glsl?raw";

export const SPRITE_SHADER: Source = {
  vertex: VERTEX,
  fragment: FRAGMENT,
  attributes: [
    "aCorner",
    "aCenter",
    "aHalfWidth",
    "aSheetCell",
    "aTint",
    "aHalfHeight",
  ],
};

export type Cell = { x: number; y: number; width: number; height: number };

export type Sprite = readonly Cell[];

const SMALLEST_SIZE = 3;
// Keeps a sprite that's drawn smaller from showing its neighbor's edge.
const GAP = 2;

// Each sprite is also kept at half its size, and half that, down to a few
// pixels. Shrinking the full sprite that far skips most of its pixels, which
// makes it sparkle as it moves.
export class SpriteSheet {
  readonly canvas = document.createElement("canvas");
  #ctx: CanvasRenderingContext2D;
  #sizesAscending: number[] = [];
  #stripWidth: number;
  #stripHeight: number;
  #columns: number;
  #count = 0;

  constructor(count: number, size: number) {
    for (let s = size; s >= SMALLEST_SIZE; s /= 2) this.#sizesAscending.unshift(s);
    this.#stripWidth = this.#sizesAscending.reduce((sum, s) => sum + s + GAP, 0);
    this.#stripHeight = size + GAP;
    this.#columns = Math.max(
      1,
      Math.round(Math.sqrt((count * this.#stripHeight) / this.#stripWidth)),
    );
    this.canvas.width = this.#columns * this.#stripWidth;
    this.canvas.height = Math.ceil(count / this.#columns) * this.#stripHeight;
    // Painting a pixel at a time, copying and uploading are all quicker
    // outside the GPU.
    this.#ctx = this.canvas.getContext("2d", { willReadFrequently: true })!;
    this.#ctx.imageSmoothingQuality = "high";
  }

  add(
    paint: (ctx: CanvasRenderingContext2D, x: number, y: number) => void,
  ): Sprite {
    const i = this.#count++;
    let x = (i % this.#columns) * this.#stripWidth;
    const y = Math.floor(i / this.#columns) * this.#stripHeight;
    const cells = this.#sizesAscending.map((s) => {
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

export const glowPainter =
  (size: number, stops: readonly (readonly [at: number, color: string])[]) =>
  (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    const r = size / 2;
    const glow = ctx.createRadialGradient(x + r, y + r, 0, x + r, y + r, r);
    for (const [at, color] of stops) glow.addColorStop(at, color);
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, size, size);
  };

export const smallestSizeAtLeast = (sprite: Sprite, width: number) =>
  sprite.find((cell) => cell.width >= width) ?? sprite.at(-1)!;

export const middlePixelOf = (sprite: Sprite): Cell => {
  const { x, y, width, height } = sprite.at(-1)!;
  return { x: x + width / 2, y: y + height / 2, width: 0, height: 0 };
};

type Color = readonly [number, number, number];
const WHITE: Color = [1, 1, 1];

const INSTANCE_ATTRIBUTE_SIZES = [2, 2, 4, 4, 1];
const FLOATS_PER_SPRITE = 13;
const FLOAT_BYTES = Float32Array.BYTES_PER_ELEMENT;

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

  setPixelRatio(pixelRatio: number) {
    this.#shader.set({ uPixelRatio: pixelRatio });
  }

  load(): LoadedSheet {
    return new LoadedSheet(this, this.#stage);
  }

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
    INSTANCE_ATTRIBUTE_SIZES.forEach((size, i) => {
      const location = i + 1;
      gl.enableVertexAttribArray(location);
      // prettier-ignore
      gl.vertexAttribPointer(
        location, size, gl.FLOAT, false,
        FLOATS_PER_SPRITE * FLOAT_BYTES, offset * FLOAT_BYTES,
      );
      this.#instancing.vertexAttribDivisorANGLE(location, 1);
      offset += size;
    });
    this.#instancing.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, count);
    // The other layers only use the first attribute.
    for (let i = 1; i <= INSTANCE_ATTRIBUTE_SIZES.length; i++) {
      gl.disableVertexAttribArray(i);
    }
  }
}

class LoadedSheet {
  width = 1;
  height = 1;
  #renderer: SpriteRenderer;
  #gl: WebGLRenderingContext;
  #image: Texture;

  constructor(renderer: SpriteRenderer, stage: Stage) {
    this.#renderer = renderer;
    this.#gl = stage.gl;
    this.#image = stage.texture({ premultiplyAlpha: true });
  }

  get texture(): WebGLTexture {
    return this.#image.texture;
  }

  upload(canvas: HTMLCanvasElement) {
    this.width = canvas.width;
    this.height = canvas.height;
    this.#image.upload(canvas);
  }

  batch(initialCapacity: number): SpriteBatch {
    return new SpriteBatch(this.#renderer, this.#gl, this, initialCapacity);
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
    initialCapacity: number,
  ) {
    this.#renderer = renderer;
    this.#gl = gl;
    this.#sheet = sheet;
    this.#buffer = gl.createBuffer()!;
    this.#data = new Float32Array(initialCapacity * FLOATS_PER_SPRITE);
  }

  clear() {
    this.#count = 0;
    this.#changed = true;
  }

  add(
    cell: Cell,
    centerX: number,
    centerY: number,
    width: number,
    height: number,
    alpha: number,
    look?: { color?: Color; turn?: readonly [cos: number, sin: number] },
  ) {
    if ((this.#count + 1) * FLOATS_PER_SPRITE > this.#data.length) {
      const larger = new Float32Array(this.#data.length * 2 + FLOATS_PER_SPRITE);
      larger.set(this.#data);
      this.#data = larger;
    }
    const data = this.#data;
    const sheet = this.#sheet;
    const [cos, sin] = look?.turn ?? [1, 0];
    const [red, green, blue] = look?.color ?? WHITE;
    let at = this.#count++ * FLOATS_PER_SPRITE;
    data[at++] = centerX;
    data[at++] = centerY;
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

  draw(options?: DrawOptions) {
    if (this.#count === 0) return;
    if (this.#changed) {
      this.#changed = false;
      const gl = this.#gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        this.#data.subarray(0, this.#count * FLOATS_PER_SPRITE),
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
