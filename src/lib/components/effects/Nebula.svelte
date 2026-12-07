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
  import { createFullscreenShader } from "./gl.ts";
  import FRAGMENT from "./shaders/nebula.frag.glsl?raw";

  let {
    intensity = 1,
  }: {
    /** How bright the clouds are; reading pages use a dimmer sky. */
    intensity?: number;
  } = $props();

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
