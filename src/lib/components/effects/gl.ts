/**
 * Small helpers shared by the WebGL backgrounds: compiling a full-screen
 * fragment shader, baking patterns that never change into textures, and
 * keeping a texture that another shader redraws now and then.
 * The shaders themselves live in `./shaders`.
 */

import NOISE from "./shaders/noise.glsl?raw";
import VERTEX_SHADER from "./shaders/fullscreen.vert.glsl?raw";

export type FullscreenShader = {
  gl: WebGLRenderingContext;
  uniform: (name: string) => WebGLUniformLocation | null;
  draw: () => void;
  /**
   * Runs another fragment shader once over a `width` x `height` texture and
   * returns the texture, so a pattern that never changes can be looked up
   * each frame instead of worked out again. The shader gets the texture's
   * size as `uniform vec2 uSize`. The texture repeats horizontally, and
   * vertically too with `tile`, and is smoothly filtered. A repeating side
   * must be a power of two. Returns `null` if it can't be made.
   */
  bake: (
    fragmentSource: string,
    width: number,
    height: number,
    options?: { tile?: boolean },
  ) => WebGLTexture | null;
  /**
   * Sets up another fragment shader to draw into a texture whenever
   * `render` is called, for a layer that changes more slowly than the main
   * shader runs. `render` sizes the texture, lets `setup` set the pass's
   * uniforms, and draws. The shader gets the texture's size as
   * `uniform vec2 uSize`; its samplers read units 0 to 6 (unit 7 is used
   * to set the texture up), and the main shader can read the texture on
   * any unit but those the pass reads. The texture is smoothly filtered
   * and clamped at its edges. Returns `null` if it can't be made.
   */
  pass: (fragmentSource: string) => Pass | null;
  dispose: () => void;
};

export type Pass = {
  texture: WebGLTexture;
  render: (
    width: number,
    height: number,
    setup: (uniform: (name: string) => WebGLUniformLocation | null) => void,
  ) => void;
};

const compile = (gl: WebGLRenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn(gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

/**
 * Sets up a canvas to run one fragment shader over every pixel. The noise
 * functions in `noise.glsl` are prepended, since GLSL has no includes. The
 * canvas can be an offscreen one, in a worker. Returns `null` when WebGL
 * isn't available, so callers can leave the CSS fallback.
 */
export const createFullscreenShader = (
  canvas: HTMLCanvasElement | OffscreenCanvas,
  fragmentSource: string,
  attributes: WebGLContextAttributes,
): FullscreenShader | null => {
  const gl = canvas.getContext("webgl", {
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
    ...attributes,
  }) as WebGLRenderingContext | null;
  if (!gl) return null;

  const highp =
    (gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)
      ?.precision ?? 0) > 0;
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  if (!vertex) return null;

  const link = (source: string) => {
    const fragment = compile(
      gl,
      gl.FRAGMENT_SHADER,
      `precision ${highp ? "highp" : "mediump"} float;\n${NOISE}\n${source}`,
    );
    const program = gl.createProgram();
    if (!fragment || !program) return null;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn(gl.getProgramInfoLog(program));
      return null;
    }
    return { program, fragment };
  };

  const main = link(fragmentSource);
  if (!main) return null;
  const { program, fragment } = main;
  gl.useProgram(program);

  // One triangle that covers the whole viewport.
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const usePosition = (target: WebGLProgram) => {
    const position = gl.getAttribLocation(target, "aPosition");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  };
  usePosition(program);

  const locations = new Map<string, WebGLUniformLocation | null>();
  const textures: WebGLTexture[] = [];

  const bake: FullscreenShader["bake"] = (
    source,
    width,
    height,
    { tile = false } = {},
  ) => {
    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < Math.max(width, height)) {
      return null;
    }
    const baker = link(source);
    const texture = gl.createTexture();
    const framebuffer = gl.createFramebuffer();
    if (!baker || !texture || !framebuffer) {
      if (baker) gl.deleteProgram(baker.program);
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(framebuffer);
      return null;
    }

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // Repeating needs a power-of-two size in WebGL 1.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_WRAP_T,
      tile ? gl.REPEAT : gl.CLAMP_TO_EDGE,
    );

    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0,
    );
    const complete =
      gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    if (complete) {
      gl.useProgram(baker.program);
      usePosition(baker.program);
      gl.uniform2f(gl.getUniformLocation(baker.program, "uSize"), width, height);
      gl.viewport(0, 0, width, height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // Back to drawing the main shader to the canvas.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(framebuffer);
    gl.useProgram(program);
    usePosition(program);
    gl.deleteProgram(baker.program);
    gl.deleteShader(baker.fragment);
    if (!complete) {
      gl.deleteTexture(texture);
      return null;
    }
    textures.push(texture);
    return texture;
  };

  const programs: { program: WebGLProgram; fragment: WebGLShader }[] = [];
  const framebuffers: WebGLFramebuffer[] = [];

  const pass: FullscreenShader["pass"] = (source) => {
    const linked = link(source);
    const texture = gl.createTexture();
    const framebuffer = gl.createFramebuffer();
    if (!linked || !texture || !framebuffer) {
      if (linked) gl.deleteProgram(linked.program);
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(framebuffer);
      return null;
    }
    programs.push(linked);
    textures.push(texture);
    framebuffers.push(framebuffer);
    // The texture is set up on a spare unit, so whatever the main shader
    // has bound stays bound.
    const onSpareUnit = (work: () => void) => {
      const unit = gl.getParameter(gl.ACTIVE_TEXTURE);
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      work();
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(unit);
    };
    onSpareUnit(() => {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    });

    const locations = new Map<string, WebGLUniformLocation | null>();
    const uniform = (name: string) => {
      if (!locations.has(name)) {
        locations.set(name, gl.getUniformLocation(linked.program, name));
      }
      return locations.get(name)!;
    };
    let size = { width: 0, height: 0 };

    return {
      texture,
      render: (width, height, setup) => {
        if (width !== size.width || height !== size.height) {
          size = { width, height };
          onSpareUnit(() =>
            gl.texImage2D(
              gl.TEXTURE_2D,
              0,
              gl.RGBA,
              width,
              height,
              0,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              null,
            ),
          );
          gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
          gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            texture,
            0,
          );
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.useProgram(linked.program);
        usePosition(linked.program);
        gl.uniform2f(uniform("uSize"), width, height);
        setup(uniform);
        gl.viewport(0, 0, width, height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.useProgram(program);
        usePosition(program);
      },
    };
  };

  return {
    gl,
    uniform: (name) => {
      if (!locations.has(name)) {
        locations.set(name, gl.getUniformLocation(program, name));
      }
      return locations.get(name)!;
    },
    draw: () => {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    bake,
    pass,
    dispose: () => {
      for (const texture of textures) gl.deleteTexture(texture);
      for (const framebuffer of framebuffers) gl.deleteFramebuffer(framebuffer);
      for (const linked of programs) {
        gl.deleteProgram(linked.program);
        gl.deleteShader(linked.fragment);
      }
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
};
