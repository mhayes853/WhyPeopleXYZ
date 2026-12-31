import NOISE from "./shaders/noise.glsl?raw";
import FULLSCREEN from "./shaders/fullscreen.vert.glsl?raw";
import { createsContext, type Step } from "./startup.ts";

export type Source =
  | string
  | { vertex: string; fragment: string; attributes: string[] };

export type Values = Record<
  string,
  number | readonly number[] | Float32Array | WebGLTexture
>;

export type Blend = "none" | "over" | "under" | "multiply";

export type PixelBox = { x: number; y: number; width: number; height: number };

export type DrawOptions = {
  blend?: Blend;
  box?: PixelBox;
  target?: RenderTarget;
};

export type TextureOptions = {
  smooth?: boolean;
  repeatX?: boolean;
  repeatY?: boolean;
  mipmaps?: boolean;
  premultiplyAlpha?: boolean;
};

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

const releaseContext = (gl: WebGLRenderingContext | null) =>
  gl?.getExtension("WEBGL_lose_context")?.loseContext();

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
    // GLSL has no includes.
    this.#header = `precision ${highp ? "highp" : "mediump"} float;\n${NOISE}\n`;
  }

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
  #premultiplyAlpha: boolean;

  constructor(
    gl: WebGLRenderingContext,
    {
      smooth = true,
      repeatX = false,
      repeatY = false,
      mipmaps = false,
      premultiplyAlpha = false,
    }: TextureOptions = {},
  ) {
    this.#gl = gl;
    this.#mipmaps = mipmaps;
    this.#premultiplyAlpha = premultiplyAlpha;
    this.texture = gl.createTexture()!;
    const filter = smooth ? gl.LINEAR : gl.NEAREST;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : filter],
      [gl.TEXTURE_MAG_FILTER, filter],
      [gl.TEXTURE_WRAP_S, repeatX ? gl.REPEAT : gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, repeatY ? gl.REPEAT : gl.CLAMP_TO_EDGE],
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
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, this.#premultiplyAlpha);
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

class RenderTarget {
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
    // Its completeness isn't checked, because checking waits for the GPU
    // process. WebGL 1 can always draw to an RGBA texture of bytes.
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
  #viewportTriangle: WebGLBuffer;
  #setters = new Map<string, (value: Values[string]) => void>();
  #texturesByUnit: (WebGLTexture | null)[] = [];

  constructor(
    gl: WebGLRenderingContext,
    program: WebGLProgram,
    viewportTriangle: WebGLBuffer,
  ) {
    this.#gl = gl;
    this.#program = program;
    this.#viewportTriangle = viewportTriangle;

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
        const unit = this.#texturesByUnit.push(null) - 1;
        gl.uniform1i(at, unit);
        this.#setters.set(
          name,
          (value) => (this.#texturesByUnit[unit] = value as WebGLTexture),
        );
      } else if (setter) {
        // WebGL names an array uniform after its first element.
        this.#setters.set(
          name.replace("[0]", ""),
          setter as (value: unknown) => void,
        );
      }
    }
  }

  set(values: Values) {
    this.#gl.useProgram(this.#program);
    for (const name in values) this.#setters.get(name)?.(values[name]);
  }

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
    this.#texturesByUnit.forEach((texture, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
  }

  draw(options?: DrawOptions) {
    const gl = this.#gl;
    this.begin(options);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#viewportTriangle);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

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

export class Pass {
  #shader: Shader;
  #target: RenderTarget;

  constructor(gl: WebGLRenderingContext, shader: Shader) {
    this.#shader = shader;
    this.#target = new RenderTarget(gl);
  }

  get texture(): WebGLTexture {
    return this.#target.texture;
  }

  set(values: Values) {
    this.#shader.set(values);
  }

  render(width: number, height: number, values: Values = {}) {
    this.#target.resize(
      Math.max(1, Math.round(width)),
      Math.max(1, Math.round(height)),
    );
    this.#shader.set(values);
    this.#shader.draw({ target: this.#target });
  }
}

// One canvas draws a whole scene, because each WebGL context takes a while to
// set up, and each canvas is another layer for the browser to blend.
export class Stage {
  readonly gl: WebGLRenderingContext;
  #linker: Linker;
  #viewportTriangle: WebGLBuffer;

  constructor(gl: WebGLRenderingContext, linker: Linker) {
    this.gl = gl;
    this.#linker = linker;
    this.#viewportTriangle = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#viewportTriangle);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
  }

  static openSync(canvas: Canvas, attributes: WebGLContextAttributes): Stage | null {
    const gl = contextFor(canvas, attributes);
    return gl && new Stage(gl, new Linker(gl));
  }

  shader(source: Source): Shader {
    return new Shader(this.gl, this.#linker.finish(source), this.#viewportTriangle);
  }

  pass(fragment: string): Pass {
    return new Pass(this.gl, this.shader(fragment));
  }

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
    const target = new RenderTarget(gl, { repeatX: true, repeatY: tile });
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

  dispose() {
    releaseContext(this.gl);
  }
}

export class PreparedStage {
  readonly steps: Step[];
  #gl: WebGLRenderingContext | null = null;
  #parallel: { COMPLETION_STATUS_KHR: number } | null = null;
  // The first step sets these, and the others only run if it succeeds.
  #linker!: Linker;
  #stage!: Stage;

  constructor(
    canvas: Canvas,
    attributes: WebGLContextAttributes,
    {
      shaders,
      fitCanvas,
      meanwhile,
    }: { shaders: Source[]; fitCanvas?: () => void; meanwhile?: Step[] },
  ) {
    this.steps = [
      createsContext(() => {
        // Resizing a canvas that has a context waits for the GPU process.
        fitCanvas?.();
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

  get stage(): Stage {
    return this.#stage;
  }

  prepare(shaders: Source[], meanwhile: Step[] = []): Step[] {
    let compiling: WebGLProgram[] = [];
    return [
      () => {
        compiling = shaders.map((source) => this.#linker.start(source).program);
      },
      ...meanwhile,
      () => {
        // Without the extension, asking would wait for the shaders.
        if (!this.#parallel) return;
        const { COMPLETION_STATUS_KHR } = this.#parallel;
        compiling = compiling.filter(
          (program) =>
            !this.#gl!.getProgramParameter(program, COMPLETION_STATUS_KHR),
        );
        return compiling.length > 0 ? "wait" : "done";
      },
    ];
  }

  dispose() {
    releaseContext(this.#gl);
  }
}
