/**
 * A WebGL canvas that draws a whole scene, however many shaders it takes.
 *
 * A scene is a stack of layers: some are a fragment shader run over every
 * pixel, some are drawn into textures of their own, at their own size and
 * pace (`pass`), and some are batches of sprites (`sprites.ts`). They're all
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

export type DrawOptions = { blend?: Blend; box?: Box };

export type Shader = {
  /**
   * Sets uniforms by name. They keep their values between draws. Names the
   * shader doesn't use are ignored.
   */
  set: (values: Values) => void;
  /**
   * Gets ready to draw with it: to the canvas, or `box` within it, with its
   * textures bound. `uniform vec2 uSize` gets the size of what's drawn on,
   * and `uniform vec4 uBox` the box, as gl_FragCoord counts.
   */
  begin: (options?: DrawOptions) => void;
  /** Runs it over every pixel of the canvas, or of `box`. */
  draw: (options?: DrawOptions) => void;
};

/** A layer in a texture of its own, for one that's smaller or slower. */
export type Pass = {
  texture: WebGLTexture;
  set: Shader["set"];
  /** Draws it again at the given size. */
  render: (width: number, height: number, values?: Values) => void;
};

export type Texture = {
  texture: WebGLTexture;
  upload: (
    image:
      | TexImageSource
      | { width: number; height: number; data: Uint8Array | null },
  ) => void;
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

/** Everything here throws if it can't be made, which fails a startup step. */
export type Stage = {
  gl: WebGLRenderingContext;
  shader: (source: Source) => Shader;
  /** Sets up a fragment shader that draws into a texture of its own. */
  pass: (fragment: string) => Pass;
  /**
   * Runs a fragment shader once into a texture, so a pattern that never
   * changes can be looked up each frame instead of worked out again.
   */
  bake: (
    fragment: string,
    width: number,
    height: number,
    options?: { tile?: boolean },
  ) => WebGLTexture;
  texture: (options?: TextureOptions) => Texture;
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

/** Links shaders, which can be started ahead and finished later. */
const createLinker = (gl: WebGLRenderingContext) => {
  const vertices = new Map<string, WebGLShader>();
  const started = new Map<Source, Linking>();
  const highp =
    (gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)
      ?.precision ?? 0) > 0;
  // GLSL has no includes, so the noise functions are prepended.
  const header = `precision ${highp ? "highp" : "mediump"} float;\n${NOISE}\n`;

  const compile = (type: number, text: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    return shader;
  };

  /** Starts compiling and linking, without waiting for either. */
  const start = (source: Source) => {
    const { vertex, fragment, attributes } =
      typeof source === "string"
        ? { vertex: FULLSCREEN, fragment: source, attributes: ["aPosition"] }
        : source;
    if (!vertices.has(vertex)) {
      vertices.set(vertex, compile(gl.VERTEX_SHADER, vertex));
    }
    const program = gl.createProgram()!;
    const linking = {
      program,
      fragment: compile(gl.FRAGMENT_SHADER, header + fragment),
    };
    gl.attachShader(program, vertices.get(vertex)!);
    gl.attachShader(program, linking.fragment);
    attributes.forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    started.set(source, linking);
    return linking;
  };

  /** Finishes one, starting it now if it wasn't already. */
  const finish = (source: Source) => {
    const { program, fragment } = started.get(source) ?? start(source);
    started.delete(source);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(
        gl.getShaderInfoLog(fragment) ||
          gl.getProgramInfoLog(program) ||
          "A shader didn't link",
      );
    }
    return program;
  };

  return { start, finish };
};

type Linker = ReturnType<typeof createLinker>;

/** What a pass draws into, instead of the canvas. */
type Target = { framebuffer: WebGLFramebuffer; width: number; height: number };

const createStage = (
  gl: WebGLRenderingContext,
  { finish }: Linker,
): Stage => {
  // One triangle that covers the whole viewport, which clips it.
  const triangle = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);

  const blendWith = (blend: Blend) => {
    if (blend === "none") {
      gl.disable(gl.BLEND);
      return;
    }
    gl.enable(gl.BLEND);
    if (blend === "over") gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    else if (blend === "under") gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
    else gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
  };

  const createShader = (source: Source) => {
    const program = finish(source);
    const setters = new Map<string, (value: Values[string]) => void>();
    // The texture each of its samplers reads, on the unit of its index.
    const textures: (WebGLTexture | null)[] = [];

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
        const unit = textures.push(null) - 1;
        gl.uniform1i(at, unit);
        setters.set(name, (value) => (textures[unit] = value as WebGLTexture));
      } else if (setter) {
        // An array's name comes with its first index.
        setters.set(name.replace("[0]", ""), setter as (value: unknown) => void);
      }
    }

    const set = (values: Values) => {
      gl.useProgram(program);
      for (const name in values) setters.get(name)?.(values[name]);
    };

    const beginOn = (
      { blend = "none", box }: DrawOptions,
      target: Target | null,
    ) => {
      const width = target?.width ?? gl.drawingBufferWidth;
      const height = target?.height ?? gl.drawingBufferHeight;
      const area = box
        ? [box.x, height - box.y - box.height, box.width, box.height]
        : [0, 0, width, height];
      gl.bindFramebuffer(gl.FRAMEBUFFER, target && target.framebuffer);
      gl.viewport(area[0], area[1], area[2], area[3]);
      blendWith(blend);
      set({ uSize: [width, height], uBox: area });
      textures.forEach((texture, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      });
    };

    const drawOn = (options: DrawOptions, target: Target | null) => {
      beginOn(options, target);
      gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    return { program, set, beginOn, drawOn };
  };

  const createTexture: Stage["texture"] = ({
    smooth = true,
    repeat = false,
    tile = false,
    mipmaps = false,
    premultiply = false,
  } = {}) => {
    const texture = gl.createTexture()!;
    const filter = smooth ? gl.LINEAR : gl.NEAREST;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : filter],
      [gl.TEXTURE_MAG_FILTER, filter],
      [gl.TEXTURE_WRAP_S, repeat || tile ? gl.REPEAT : gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, tile ? gl.REPEAT : gl.CLAMP_TO_EDGE],
    ]) {
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    }
    return {
      texture,
      upload: (image) => {
        const { TEXTURE_2D, RGBA, UNSIGNED_BYTE } = gl;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
        if ("data" in image && !(image instanceof ImageData)) {
          const { width, height, data } = image;
          // prettier-ignore
          gl.texImage2D(
            TEXTURE_2D, 0, RGBA, width, height, 0, RGBA, UNSIGNED_BYTE, data,
          );
        } else {
          gl.texImage2D(TEXTURE_2D, 0, RGBA, RGBA, UNSIGNED_BYTE, image);
        }
        if (mipmaps) gl.generateMipmap(TEXTURE_2D);
      },
    };
  };

  /** A texture that can be drawn into, sized by `resize`. */
  const createTarget = (options?: TextureOptions) => {
    const { texture, upload } = createTexture(options);
    const target = { framebuffer: gl.createFramebuffer()!, width: 0, height: 0 };
    const resize = (width: number, height: number) => {
      if (width === target.width && height === target.height) return;
      target.width = width;
      target.height = height;
      upload({ width, height, data: null });
      // An RGBA texture of bytes, within the maximum size, can always be
      // drawn to in WebGL 1, so the framebuffer isn't checked: checking
      // waits for the GPU process, which may be busy with other shaders.
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        texture,
        0,
      );
    };
    return { target, texture, resize };
  };

  return {
    gl,
    shader: (source) => {
      const { set, beginOn, drawOn } = createShader(source);
      return {
        set,
        begin: (options = {}) => beginOn(options, null),
        draw: (options = {}) => drawOn(options, null),
      };
    },
    pass: (fragment) => {
      const { set, drawOn } = createShader(fragment);
      const { target, texture, resize } = createTarget();
      return {
        texture,
        set,
        render: (width, height, values = {}) => {
          resize(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
          set(values);
          drawOn({}, target);
        },
      };
    },
    bake: (fragment, width, height, { tile = false } = {}) => {
      if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < Math.max(width, height)) {
        throw new Error(`Can't bake a texture ${width} pixels wide`);
      }
      const { program, drawOn } = createShader(fragment);
      const { target, texture, resize } = createTarget({ repeat: true, tile });
      resize(width, height);
      drawOn({}, target);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(target.framebuffer);
      gl.deleteProgram(program);
      return texture;
    },
    texture: createTexture,
  };
};

/** Lets go of a context and everything made with it. */
const release = (gl: WebGLRenderingContext | null) =>
  gl?.getExtension("WEBGL_lose_context")?.loseContext();

/**
 * Sets up a stage right away, or returns `null` without WebGL. Finishing its
 * shaders holds up the page; the scenes use `prepareStage` instead.
 */
export const openStage = (canvas: Canvas, attributes: WebGLContextAttributes) => {
  const gl = contextFor(canvas, attributes);
  if (!gl) return null;
  return { stage: createStage(gl, createLinker(gl)), dispose: () => release(gl) };
};

export type PreparedStage = {
  /** The steps that set the stage up, for the startup queue. */
  steps: Step[];
  /** The stage. Only for once the steps are done. */
  readonly stage: Stage;
  /**
   * Steps that prepare more shaders, once the stage is set up, for part of
   * the scene that can come in later. `meanwhile` has steps to run while the
   * browser works on them.
   */
  prepare: (shaders: Source[], meanwhile?: Step[]) => Step[];
  /** Lets go of the stage, or of whatever of it has been set up. */
  dispose: () => void;
};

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
export const prepareStage = (
  canvas: Canvas,
  attributes: WebGLContextAttributes,
  {
    shaders,
    size,
    meanwhile = [],
  }: { shaders: Source[]; size?: () => void; meanwhile?: Step[] },
): PreparedStage => {
  let gl: WebGLRenderingContext | null = null;
  let linker: Linker;
  let stage: Stage;
  let parallel: { COMPLETION_STATUS_KHR: number } | null = null;

  const prepare: PreparedStage["prepare"] = (shaders, meanwhile = []) => {
    // The programs the browser is still working on.
    let working: WebGLProgram[] = [];
    return [
      () => {
        working = shaders.map((source) => linker.start(source).program);
      },
      ...meanwhile,
      () => {
        if (!parallel) return;
        const { COMPLETION_STATUS_KHR } = parallel;
        working = working.filter(
          (program) => !gl!.getProgramParameter(program, COMPLETION_STATUS_KHR),
        );
        return working.length > 0 ? "wait" : "done";
      },
    ];
  };

  // Each step runs only once the one before it has succeeded.
  const steps: Step[] = [
    opening(() => {
      size?.();
      gl = contextFor(canvas, attributes);
      if (!gl) return "fail";
      parallel = gl.getExtension("KHR_parallel_shader_compile");
      linker = createLinker(gl);
      stage = createStage(gl, linker);
    }),
    ...prepare(shaders, meanwhile),
  ];

  return {
    steps,
    get stage() {
      return stage;
    },
    prepare,
    dispose: () => release(gl),
  };
};
