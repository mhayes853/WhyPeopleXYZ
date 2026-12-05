<!--
  @component
  The sky behind the whole site: dark violet and blue nebulae with lanes of
  dust, slowly churning. It is drawn by a WebGL shader at a low resolution
  (the clouds are soft, so nothing is lost) and only a few times a second.

  Without WebGL the canvas stays hidden and the body's CSS background shows.
  The clouds hold still for people who prefer reduced motion.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { createFullscreenShader, NOISE_GLSL } from "./gl.ts";

  let {
    intensity = 1,
  }: {
    /** How bright the clouds are; reading pages use a dimmer sky. */
    intensity?: number;
  } = $props();

  const FRAGMENT = /* glsl */ `
uniform vec2 uResolution;
uniform float uScale;
uniform float uTime;
uniform float uScroll;
uniform float uIntensity;

${NOISE_GLSL}

void main() {
  // CSS pixels, y down, scrolling slowly with the page for a sense of depth.
  vec2 css = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uScale;
  vec2 uv = (css + vec2(uTime * 1.5, uScroll * 0.06)) / 760.0;
  float t = uTime * 0.012;

  // Domain-warped noise gives the billowing, filamentary shapes.
  vec2 q = vec2(
    fbm(vec3(uv * 1.3, t)),
    fbm(vec3(uv * 1.3 + vec2(5.2, 1.3), t * 1.1))
  );
  vec2 r = vec2(
    fbm(vec3(uv * 1.3 + 3.0 * q + vec2(1.7, 9.2), t * 0.8)),
    fbm(vec3(uv * 1.3 + 3.0 * q + vec2(8.3, 2.8), t * 0.9))
  );
  float f = fbm(vec3(uv * 1.7 + 2.4 * r, t * 0.5));

  // Clouds gather in a few broad patches, leaving open dark sky between.
  float patches = smoothstep(0.26, 0.56, fbm(vec3(uv * 0.55 + vec2(3.1, 7.4), t * 0.3)));
  float clouds = smoothstep(0.4, 0.95, f) * patches;
  float cores = pow(smoothstep(0.58, 1.0, f), 2.0) * patches;
  float dust = smoothstep(0.42, 0.78, fbm(vec3(uv * 4.2 + r * 1.6, t * 0.4)));

  vec3 indigo = vec3(0.105, 0.07, 0.25);
  vec3 blue = vec3(0.05, 0.11, 0.27);
  vec3 violet = vec3(0.28, 0.14, 0.42);
  vec3 tint = mix(indigo, blue, smoothstep(0.3, 0.75, q.x));

  vec3 sky = tint * clouds * 1.0 + violet * cores * 0.35;
  // Faint lanes of dust across the brighter clouds.
  sky *= 1.0 - dust * 0.35 * clouds;
  // A faint glow so the darkest voids aren't flat.
  sky += vec3(0.006, 0.006, 0.016) * (0.6 + q.y);

  vec3 base = vec3(0.016, 0.02, 0.043);
  gl_FragColor = vec4(base + sky * uIntensity, 1.0);
}
`;

  // The clouds are drawn at a fraction of the CSS resolution and scaled up.
  const SCALE = 0.5;
  const FRAME_INTERVAL = 1000 / 20;

  let canvas: HTMLCanvasElement;
  let ready = $state(false);

  onMount(() => {
    const shader = createFullscreenShader(canvas, FRAGMENT, { alpha: false });
    if (!shader) return;
    const { gl, uniform, draw } = shader;
    ready = true;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // A fixed starting point, so the sky has the same character each visit.
    const epoch = performance.now() / 1000 - 40;
    let frame = 0;
    let lastDraw = 0;

    const render = (seconds: number) => {
      gl.uniform2f(
        uniform("uResolution"),
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
      );
      gl.uniform1f(uniform("uScale"), SCALE);
      gl.uniform1f(uniform("uTime"), seconds);
      gl.uniform1f(uniform("uScroll"), window.scrollY);
      gl.uniform1f(uniform("uIntensity"), intensity);
      draw();
    };

    const resize = () => {
      canvas.width = Math.max(1, Math.round(window.innerWidth * SCALE));
      canvas.height = Math.max(1, Math.round(window.innerHeight * SCALE));
    };

    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      if (time - lastDraw < FRAME_INTERVAL) return;
      lastDraw = time;
      render(time / 1000 - epoch);
    };

    const start = () => {
      if (reducedMotion || frame || document.hidden) return;
      frame = requestAnimationFrame(tick);
    };

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    resize();
    render(40);
    start();

    const onResize = () => {
      resize();
      render(reducedMotion ? 40 : performance.now() / 1000 - epoch);
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stop();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      shader.dispose();
    };
  });
</script>

<canvas
  bind:this={canvas}
  class="pointer-events-none fixed inset-0 z-0 size-full transition-opacity duration-700"
  class:opacity-0={!ready}
  aria-hidden="true"
></canvas>
