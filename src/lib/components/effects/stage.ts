/**
 * A WebGL canvas that draws a whole scene, however many shaders it takes.
 *
 * A scene is a stack of layers: some are a fragment shader run over every
 * pixel, some are drawn into textures of their own, at their own size and
 * pace (`Pass`), and some are batches of sprites (`sprites.ts`). They're all
 * drawn onto one canvas, so the page has one context to set up and the
 * browser one layer to blend with what's around it.
 *
 * Uniforms are set by name, textures included, and each draw sets all the
 * state it needs, so layers can be drawn in any order. The shaders
 * themselves live in `./shaders`.
 */

import NOISE from "./shaders/noise.glsl?raw";
import FULLSCREEN from "./shaders/fullscreen.vert.glsl?raw";
import { opening, type Step } from "./startup.ts";

/**
 * A fragment shader, to run over every pixel, or one with its own vertex
 * shader and the names of its attributes, in the order of their locations.
 */
export type Source =
  | string
  | { vertex: string; fragment: string; attributes: string[] };

export type Values = Record<
  string,
  number | readonly number[] | Float32Array | WebGLTexture
>;

/**
 * How a layer lands on what's already drawn. All of them take colors that
 * are multiplied by their alpha.
 * - `none` replaces it.
 * - `over` goes on top.
 * - `under` goes beneath, showing only where the canvas is still clear. A
 *   scene drawn from front to back with it can dim or fade a few layers
 *   together before the ones behind them are drawn.
 * - `multiply` scales it by the layer's color and alpha, to dim or mask it.
 */
export type Blend = "none" | "over" | "under" | "multiply";

/** Part of the canvas, in its pixels from its top left. */
export type Box = { x: number; y: number; width: number; height: number };

export type DrawOptions = {
  blend?: Blend;
  box?: Box;
  /** Draws into it, instead of onto the canvas. */
  target?: Target;
};

export type TextureOptions = {
  /** Blends between texels, rather than taking the nearest. */
  smooth?: boolean;
  /** Repeats across, and with `tile` down too. Sides are powers of two. */
  repeat?: boolean;
  tile?: boolean;
  /** Keeps smaller copies, for an image that's drawn much smaller. */
  mipmaps?: boolean;
  /** Multiplies an image's colors by its alpha as it's uploaded. */
  premultiply?: boolean;
};

/** A fragment shader and the program it's linked into. */
type Linking = { program: WebGLProgram; fragment: WebGLShader };

type Canvas = HTMLCanvasElement | OffscreenCanvas;

const contextFor = (canvas: Canvas, attributes: WebGLContextAttributes) =>
  canvas.getContext("webgl", {
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
    ...attributes,
  }) as WebGLRenderingContext | null;

/** Lets go of a context and everything made with it. */
const release = (gl: WebGLRenderingContext | null) =>
  gl?.getExtension("WEBGL_lose_context")?.loseContext();

/** Links shaders, which can be started ahead and finished later. */
class Linker {
  #gl: WebGLRenderingContext;
  #header: string;
  #vertices = new Map<string, WebGLShader>();
  #started = new Map<Source, Linking>();

  constructor(gl: WebGLRenderingContext) {
    this.#gl = gl;
    const highp =
      (gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)
        ?.precision ?? 0) > 0;
    // GLSL has no includes, so the noise functions are prepended.
    this.#header = `precision ${highp ? "highp" : "mediump"} float;\n${NOISE}\n`;
  }

  /** Starts compiling and linking, without waiting for either. */
  start(source: Source): Linking {
    const gl = this.#gl;
    const { vertex, fragment, attributes } =
      typeof source === "string"
        ? { vertex: FULLSCREEN, fragment: source, attributes: ["aPosition"] }
        : source;
    if (!this.#vertices.has(vertex)) {
      this.#vertices.set(vertex, this.#compile(gl.VERTEX_SHADER, vertex));
    }
    const program = gl.createProgram()!;
    const linking = {
      program,
      fragment: this.#compile(gl.FRAGMENT_SHADER, this.#header + fragment),
    };
    gl.attachShader(program, this.#vertices.get(vertex)!);
    gl.attachShader(program, linking.fragment);
    attributes.forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    this.#started.set(source, linking);
    return linking;
  }

  /** Finishes one, starting it now if it wasn't already. */
  finish(source: Source): WebGLProgram {
    const gl = this.#gl;
    const { program, fragment } =
      this.#started.get(source) ?? this.start(source);
    this.#started.delete(source);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(
        gl.getShaderInfoLog(fragment) ||
          gl.getProgramInfoLog(program) ||
          "A shader didn't link",
      );
    }
    return program;
  }

  #compile(type: number, text: string) {
    const gl = this.#gl;
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    return shader;
  }
}

export class Texture {
  readonly texture: WebGLTexture;
  #gl: WebGLRenderingContext;
  #mipmaps: boolean;
  #premultiply: boolean;

  constructor(
    gl: WebGLRenderingContext,
    {
      smooth = true,
      repeat = false,
      tile = false,
      mipmaps = false,
      premultiply = false,
    }: TextureOptions = {},
  ) {
    this.#gl = gl;
    this.#mipmaps = mipmaps;
    this.#premultiply = premultiply;
    this.texture = gl.createTexture()!;
    const filter = smooth ? gl.LINEAR : gl.NEAREST;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : filter],
      [gl.TEXTURE_MAG_FILTER, filter],
      [gl.TEXTURE_WRAP_S, repeat || tile ? gl.REPEAT : gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, tile ? gl.REPEAT : gl.CLAMP_TO_EDGE],
    ]) {
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    }
  }

  upload(
    image:
      | TexImageSource
      | { width: number; height: number; data: Uint8Array | null },
  ) {
    const gl = this.#gl;
    const { TEXTURE_2D, RGBA, UNSIGNED_BYTE } = gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, this.#premultiply);
    if ("data" in image && !(image instanceof ImageData)) {
      const { width, height, data } = image;
      // prettier-ignore
      gl.texImage2D(
        TEXTURE_2D, 0, RGBA, width, height, 0, RGBA, UNSIGNED_BYTE, data,
      );
    } else {
      gl.texImage2D(TEXTURE_2D, 0, RGBA, RGBA, UNSIGNED_BYTE, image);
    }
    if (this.#mipmaps) gl.generateMipmap(TEXTURE_2D);
  }
}

/** A texture that can be drawn into, sized by `resize`. */
class Target {
  readonly framebuffer: WebGLFramebuffer;
  width = 0;
  height = 0;
  #gl: WebGLRenderingContext;
  #image: Texture;

  constructor(gl: WebGLRenderingContext, options?: TextureOptions) {
    this.#gl = gl;
    this.#image = new Texture(gl, options);
    this.framebuffer = gl.createFramebuffer()!;
  }

  get texture(): WebGLTexture {
    return this.#image.texture;
  }

  resize(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.#image.upload({ width, height, data: null });
    // An RGBA texture of bytes, within the maximum size, can always be
    // drawn to in WebGL 1, so the framebuffer isn't checked: checking
    // waits for the GPU process, which may be busy with other shaders.
    const gl = this.#gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.texture,
      0,
    );
  }
}

export class Shader {
  #gl: WebGLRenderingContext;
  #program: WebGLProgram;
  /** One triangle that covers the whole viewport, which clips it. */
  #triangle: WebGLBuffer;
  #setters = new Map<string, (value: Values[string]) => void>();
  /** The texture each of its samplers reads, on the unit of its index. */
  #textures: (WebGLTexture | null)[] = [];

  constructor(
    gl: WebGLRenderingContext,
    program: WebGLProgram,
    triangle: WebGLBuffer,
  ) {
    this.#gl = gl;
    this.#program = program;
    this.#triangle = triangle;

    gl.useProgram(program);
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const { name, type } = gl.getActiveUniform(program, i)!;
      const at = gl.getUniformLocation(program, name);
      const setter = {
        [gl.FLOAT]: (value: number) => gl.uniform1f(at, value),
        [gl.FLOAT_VEC2]: (value: number[]) => gl.uniform2fv(at, value),
        [gl.FLOAT_VEC3]: (value: number[]) => gl.uniform3fv(at, value),
        [gl.FLOAT_VEC4]: (value: number[]) => gl.uniform4fv(at, value),
        [gl.FLOAT_MAT3]: (value: number[]) =>
          gl.uniformMatrix3fv(at, false, value),
      }[type];
      if (type === gl.SAMPLER_2D) {
        const unit = this.#textures.push(null) - 1;
        gl.uniform1i(at, unit);
        this.#setters.set(
          name,
          (value) => (this.#textures[unit] = value as WebGLTexture),
        );
      } else if (setter) {
        // An array's name comes with its first index.
        this.#setters.set(
          name.replace("[0]", ""),
          setter as (value: unknown) => void,
        );
      }
    }
  }

  /**
   * Sets uniforms by name. They keep their values between draws. Names the
   * shader doesn't use are ignored.
   */
  set(values: Values) {
    this.#gl.useProgram(this.#program);
    for (const name in values) this.#setters.get(name)?.(values[name]);
  }

  /**
   * Gets ready to draw with it: to the canvas, or `box` within it, with its
   * textures bound. `uniform vec2 uSize` gets the size of what's drawn on,
   * and `uniform vec4 uBox` the box, as gl_FragCoord counts.
   */
  begin({ blend = "none", box, target }: DrawOptions = {}) {
    const gl = this.#gl;
    const width = target?.width ?? gl.drawingBufferWidth;
    const height = target?.height ?? gl.drawingBufferHeight;
    const area = box
      ? [box.x, height - box.y - box.height, box.width, box.height]
      : [0, 0, width, height];
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.framebuffer ?? null);
    gl.viewport(area[0], area[1], area[2], area[3]);
    this.#blendWith(blend);
    this.set({ uSize: [width, height], uBox: area });
    this.#textures.forEach((texture, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
  }

  /** Runs it over every pixel of the canvas, or of `box`. */
  draw(options?: DrawOptions) {
    const gl = this.#gl;
    this.begin(options);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#triangle);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Lets go of it, for one that's only drawn once. */
  dispose() {
    this.#gl.deleteProgram(this.#program);
  }

  #blendWith(blend: Blend) {
    const gl = this.#gl;
    if (blend === "none") {
      gl.disable(gl.BLEND);
      return;
    }
    gl.enable(gl.BLEND);
    if (blend === "over") gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    else if (blend === "under") gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
    else gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
  }
}

/** A layer in a texture of its own, for one that's smaller or slower. */
export class Pass {
  #shader: Shader;
  #target: Target;

  constructor(gl: WebGLRenderingContext, shader: Shader) {
    this.#shader = shader;
    this.#target = new Target(gl);
  }

  get texture(): WebGLTexture {
    return this.#target.texture;
  }

  /** Sets the shader's uniforms, as `Shader.set` does. */
  set(values: Values) {
    this.#shader.set(values);
  }

  /** Draws it again at the given size. */
  render(width: number, height: number, values: Values = {}) {
    this.#target.resize(
      Math.max(1, Math.round(width)),
      Math.max(1, Math.round(height)),
    );
    this.#shader.set(values);
    this.#shader.draw({ target: this.#target });
  }
}

/**
 * Makes everything a scene draws with. All of it throws if it can't be made,
 * which fails a startup step.
 */
export class Stage {
  readonly gl: WebGLRenderingContext;
  #linker: Linker;
  #triangle: WebGLBuffer;

  constructor(gl: WebGLRenderingContext, linker: Linker) {
    this.gl = gl;
    this.#linker = linker;
    this.#triangle = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#triangle);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
  }

  /**
   * Sets up a stage right away, or returns `null` without WebGL. Finishing
   * its shaders holds up the page; the scenes use `PreparedStage` instead.
   */
  static open(canvas: Canvas, attributes: WebGLContextAttributes): Stage | null {
    const gl = contextFor(canvas, attributes);
    return gl && new Stage(gl, new Linker(gl));
  }

  shader(source: Source): Shader {
    return new Shader(this.gl, this.#linker.finish(source), this.#triangle);
  }

  /** Sets up a fragment shader that draws into a texture of its own. */
  pass(fragment: string): Pass {
    return new Pass(this.gl, this.shader(fragment));
  }

  /**
   * Runs a fragment shader once into a texture, so a pattern that never
   * changes can be looked up each frame instead of worked out again.
   */
  bake(
    fragment: string,
    width: number,
    height: number,
    { tile = false }: { tile?: boolean } = {},
  ): WebGLTexture {
    const { gl } = this;
    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < Math.max(width, height)) {
      throw new Error(`Can't bake a texture ${width} pixels wide`);
    }
    const shader = this.shader(fragment);
    const target = new Target(gl, { repeat: true, tile });
    target.resize(width, height);
    shader.draw({ target });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(target.framebuffer);
    shader.dispose();
    return target.texture;
  }

  texture(options?: TextureOptions): Texture {
    return new Texture(this.gl, options);
  }

  /** Lets go of the context and everything made with it. */
  dispose() {
    release(this.gl);
  }
}

/**
 * Sets up a stage in steps for the startup queue (`startup.ts`): creating
 * the context, which runs alone in its frame; starting `shaders`, everything
 * the scene is going to use; and waiting for the browser to prepare them.
 * Where it supports `KHR_parallel_shader_compile`, it prepares them in the
 * background and the waiting step only checks; elsewhere the waiting
 * happens when the scene first asks for one.
 *
 * `size` sizes the canvas (see `fit`) right before its context is created.
 * `meanwhile` has more of the scene's steps, to run while the shaders are
 * being prepared.
 */
export class PreparedStage {
  /** The steps that set the stage up, for the startup queue. */
  readonly steps: Step[];
  #gl: WebGLRenderingContext | null = null;
  #parallel: { COMPLETION_STATUS_KHR: number } | null = null;
  #linker!: Linker;
  #stage!: Stage;

  constructor(
    canvas: Canvas,
    attributes: WebGLContextAttributes,
    {
      shaders,
      size,
      meanwhile,
    }: { shaders: Source[]; size?: () => void; meanwhile?: Step[] },
  ) {
    // Each step runs only once the one before it has succeeded.
    this.steps = [
      opening(() => {
        size?.();
        const gl = contextFor(canvas, attributes);
        if (!gl) return "fail";
        this.#gl = gl;
        this.#parallel = gl.getExtension("KHR_parallel_shader_compile");
        this.#linker = new Linker(gl);
        this.#stage = new Stage(gl, this.#linker);
      }),
      ...this.prepare(shaders, meanwhile),
    ];
  }

  /** The stage. Only for once the steps are done. */
  get stage(): Stage {
    return this.#stage;
  }

  /**
   * Steps that prepare more shaders, once the stage is set up, for part of
   * the scene that can come in later. `meanwhile` has steps to run while the
   * browser works on them.
   */
  prepare(shaders: Source[], meanwhile: Step[] = []): Step[] {
    // The programs the browser is still working on.
    let working: WebGLProgram[] = [];
    return [
      () => {
        working = shaders.map((source) => this.#linker.start(source).program);
      },
      ...meanwhile,
      () => {
        if (!this.#parallel) return;
        const { COMPLETION_STATUS_KHR } = this.#parallel;
        working = working.filter(
          (program) =>
            !this.#gl!.getProgramParameter(program, COMPLETION_STATUS_KHR),
        );
        return working.length > 0 ? "wait" : "done";
      },
    ];
  }

  /** Lets go of the stage, or of whatever of it has been set up. */
  dispose() {
    release(this.#gl);
  }
}
