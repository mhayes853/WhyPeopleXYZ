<!--
  @component
  The sky behind the whole site: dark violet and blue nebulae with lanes of
  dust, slowly churning. It is drawn by a WebGL shader at a low resolution
  (the clouds are soft, so nothing is lost). The clouds drift only a pixel
  or two a second, so it redraws just five times a second. Scrolling moves
  the sky a little: the canvas extends past the screen, and between redraws
  it slides with the page.

  It's set up through the startup queue (`startup.ts`), behind what's on
  screen, and fades in once its shader is ready. Without WebGL the canvas
  stays hidden and the body's CSS background shows.
  The clouds hold still for people who prefer reduced motion.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { onFrame } from "./frame-clock.ts";
  import {
    fit,
    prepareFullscreenShader,
    type FullscreenShader,
  } from "./gl.ts";
  import NOISE from "./shaders/tiled-noise.frag.glsl?raw";
  import { alone, enqueue } from "./startup.ts";
  import FRAGMENT from "./shaders/nebula.frag.glsl?raw";

  let {
    intensity = 1,
  }: {
    /** How bright the clouds are; reading pages use a dimmer sky. */
    intensity?: number;
  } = $props();

  // The clouds are drawn at a fraction of the CSS resolution and scaled up.
  const SCALE = 0.5;
  // Ticks of the shared 20 Hz clock between redraws.
  const CADENCE = 4;
  // The sky moves at this fraction of the page's scrolling speed.
  const PARALLAX = 0.06;
  // How much sky is drawn above and below the screen, in CSS pixels, for it
  // to slide into between redraws.
  const MARGIN = 48;

  let canvas: HTMLCanvasElement;
  let ready = $state(false);

  /** Sizes the canvas to the window, with its margins. */
  const fitCanvas = () =>
    fit(
      canvas,
      window.innerWidth * SCALE,
      (window.innerHeight + MARGIN * 2) * SCALE,
    );

  onMount(() => {
    fitCanvas();
    const prepared = prepareFullscreenShader(
      canvas,
      FRAGMENT,
      { alpha: false },
      { extras: [NOISE] },
    );
    const bakeNoise = alone(() => {
      const { gl, uniform, bake } = prepared.shader!;
      const noise = bake(NOISE, 512, 512, { tile: true });
      if (!noise) return "fail";
      gl.bindTexture(gl.TEXTURE_2D, noise);
      gl.uniform1i(uniform("uNoise"), 0);
    });
    const setup = new AbortController();
    let stop = () => {};
    enqueue("backdrop", [...prepared.steps, bakeNoise], setup.signal).then(
      (done) => {
        if (done) stop = start(prepared.shader!);
      },
    );
    return () => {
      setup.abort();
      stop();
      prepared.dispose();
    };
  });

  /** Draws the sky and keeps it moving. Returns a function to stop it. */
  const start = ({ gl, uniform, draw }: FullscreenShader) => {
    ready = true;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // A fixed starting point, so the sky has the same character each visit.
    const epoch = performance.now() / 1000 - 40;
    let drawnScroll = 0;
    // How far the sky has slid since it was drawn, in CSS pixels.
    const slide = () => (window.scrollY - drawnScroll) * PARALLAX;

    const render = (seconds: number) => {
      gl.uniform2f(
        uniform("uResolution"),
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
      );
      gl.uniform1f(uniform("uScale"), SCALE);
      gl.uniform1f(uniform("uTime"), seconds);
      drawnScroll = window.scrollY;
      gl.uniform1f(uniform("uOffset"), drawnScroll * PARALLAX - MARGIN);
      gl.uniform1f(uniform("uIntensity"), intensity);
      draw();
      canvas.style.transform = "";
    };

    fitCanvas();
    render(40);
    // Redraw on the next frame once the sky has slid through half its
    // margin, so a fast scroll doesn't reach the edge.
    const stop = reducedMotion
      ? undefined
      : onFrame(
          (now) => render(now / 1000 - epoch),
          () => (Math.abs(slide()) > MARGIN / 2 ? 0 : CADENCE),
        );

    // Slide the drawn sky with the page. The compositor moves it, so it
    // keeps pace with scrolling without redrawing.
    const onScroll = () => {
      const offset = Math.max(-MARGIN, Math.min(MARGIN, slide()));
      canvas.style.transform = offset ? `translateY(${-offset}px)` : "";
    };

    const onResize = () => {
      fitCanvas();
      render(reducedMotion ? 40 : performance.now() / 1000 - epoch);
    };
    window.addEventListener("resize", onResize);
    if (!reducedMotion) {
      window.addEventListener("scroll", onScroll, { passive: true });
    }

    return () => {
      stop?.();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
    };
  };
</script>

<canvas
  bind:this={canvas}
  class="pointer-events-none fixed inset-x-0 z-0 w-full transition-opacity duration-700"
  class:opacity-0={!ready}
  style:top="-{MARGIN}px"
  style:height="calc(100% + {MARGIN * 2}px)"
  aria-hidden="true"
></canvas>
