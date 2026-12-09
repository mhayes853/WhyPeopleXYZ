<!--
  @component
  The view behind every page by day, painted like a game's open world: a
  sunny lawn on a hilltop with an iron railing running off to the right
  and leafy trees behind it, looking down over a city of towers that fades
  into blue haze out to the sea, where a space needle rises into the sky.
  A soft haze, like sun glare, lifts the scene behind the column of
  writing, most of all low down where the trees and railing are dark, so
  the writing reads straight over it without a backing, while the scene
  stays vivid toward the sides.

  The sky, with heaps of cumulus on the horizon and clouds drifting
  overhead, is drawn by a WebGL shader at half resolution (it's soft),
  reading noise baked once into a texture, and redrawn 20 times a second
  as the clouds drift.
  Everything on the ground holds still, so it's drawn once by another
  shader, in a worker so the page doesn't freeze while it compiles, and
  kept on a plain 2D canvas over the sky. It's drawn again only when the
  window changes size.

  Without WebGL only the body's CSS background shows. The clouds hold
  still for people who prefer reduced motion.
-->
<script module lang="ts">
  // The last picture of the ground, kept between visits, so coming back to
  // the notes at the same window size shows it straight away.
  let cached: ImageBitmap | undefined;
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import { onFrame } from "./frame-clock.ts";
  import { createFullscreenShader } from "./gl.ts";
  import { holdUntil } from "./settle.ts";
  import LAND from "./shaders/vista-land.frag.glsl?raw";
  import SKY from "./shaders/vista-sky.frag.glsl?raw";
  import NOISE from "./shaders/tiled-noise.frag.glsl?raw";
  import LandWorker from "./vista-land.worker.ts?worker";
  import type { LandRequest, LandResponse } from "./vista-land.worker.ts";

  // How far down the screen the horizon is.
  const HORIZON = 0.46;
  // Where the needle stands, across the screen, and on narrow screens,
  // where it's nearer the edge to stay out from behind the writing.
  const TOWER_X = 0.8;
  const NARROW_TOWER_X = 0.94;
  const NARROW = 720;
  // The sky is drawn at this fraction of the CSS resolution.
  const SKY_SCALE = 0.5;
  // The ground is drawn at up to this many device pixels per CSS pixel.
  const MAX_DPR = 2;
  const NOISE_SIZE = 512;

  let skyCanvas: HTMLCanvasElement;
  let landCanvas: HTMLCanvasElement;
  let ready = $state(false);
  let landReady = $state(false);

  onMount(() => {
    let sky = createFullscreenShader(skyCanvas, SKY, { alpha: false });
    if (sky) {
      const { gl, uniform, bake } = sky;
      const noise = bake(NOISE, NOISE_SIZE, NOISE_SIZE, { tile: true });
      if (noise) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, noise);
        gl.uniform1i(uniform("uNoise"), 0);
      } else {
        sky.dispose();
        sky = null;
      }
    }
    if (!sky) return;
    const landContext = landCanvas.getContext("2d");
    if (!landContext) {
      sky.dispose();
      return;
    }

    // The light between pages waits for the first picture of the ground.
    let landShown = () => {};
    holdUntil(new Promise<void>((resolve) => (landShown = resolve)));

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // A fixed starting point, so the clouds have the same shapes each visit.
    const epoch = performance.now() / 1000 - 60;

    const renderSky = (seconds: number) => {
      if (!sky) return;
      const { gl, uniform, draw } = sky;
      gl.uniform2f(
        uniform("uResolution"),
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
      );
      gl.uniform1f(uniform("uTime"), seconds);
      gl.uniform1f(uniform("uHorizon"), HORIZON);
      draw();
    };

    // The size the ground should be drawn at, in device pixels.
    let wanted = { width: 0, height: 0 };
    let towerX = TOWER_X;
    const fits = (picture: { width: number; height: number }) =>
      picture.width === wanted.width && picture.height === wanted.height;

    // The canvas keeps the old picture until the new one is ready, so the
    // ground doesn't blink out while the window is resized.
    const show = (
      picture: CanvasImageSource & { width: number; height: number },
    ) => {
      landCanvas.width = picture.width;
      landCanvas.height = picture.height;
      landContext.drawImage(picture, 0, 0);
      landReady = true;
      landShown();
    };

    const keep = (bitmap: ImageBitmap) => {
      if (cached !== bitmap) cached?.close();
      cached = bitmap;
    };

    // Without a worker that can use WebGL, the ground is drawn here, with a
    // short-lived WebGL canvas, so the GPU holds nothing for it afterwards.
    const renderLandHere = () => {
      const scratch = document.createElement("canvas");
      scratch.width = wanted.width;
      scratch.height = wanted.height;
      const land = createFullscreenShader(scratch, LAND, {
        alpha: true,
        preserveDrawingBuffer: true,
      });
      if (!land) {
        landShown();
        return;
      }
      const { gl, uniform, draw } = land;
      gl.uniform2f(uniform("uResolution"), scratch.width, scratch.height);
      gl.uniform1f(uniform("uHorizon"), HORIZON);
      gl.uniform1f(uniform("uTowerX"), towerX);
      draw();
      show(scratch);
      land.dispose();
      createImageBitmap(landCanvas).then(keep, () => {});
    };

    let worker: Worker | null | undefined;
    const startWorker = () => {
      if (typeof OffscreenCanvas === "undefined") return null;
      try {
        const started = new LandWorker();
        started.onmessage = ({ data }: MessageEvent<LandResponse>) => {
          if (!data) {
            started.terminate();
            worker = null;
            renderLandHere();
          } else if (fits(data)) {
            keep(data);
            show(data);
          } else {
            data.close();
          }
        };
        return started;
      } catch {
        return null;
      }
    };

    const renderLand = () => {
      if (cached && fits(cached)) {
        show(cached);
        return;
      }
      if (worker === undefined) worker = startWorker();
      if (worker) {
        worker.postMessage({
          ...wanted,
          horizon: HORIZON,
          towerX,
        } satisfies LandRequest);
      } else {
        renderLandHere();
      }
    };

    let width = 0;
    let height = 0;
    const resize = () => {
      const box = landCanvas.getBoundingClientRect();
      if (box.width === width && box.height === height) return;
      width = box.width;
      height = box.height;
      skyCanvas.width = Math.max(1, Math.round(width * SKY_SCALE));
      skyCanvas.height = Math.max(1, Math.round(height * SKY_SCALE));
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      wanted = {
        width: Math.max(1, Math.round(width * dpr)),
        height: Math.max(1, Math.round(height * dpr)),
      };
      towerX = width < NARROW ? NARROW_TOWER_X : TOWER_X;
      renderLand();
      renderSky(performance.now() / 1000 - epoch);
    };

    resize();
    ready = true;
    const stop = reducedMotion
      ? undefined
      : onFrame((now) => renderSky(now / 1000 - epoch), 1);
    const observer = new ResizeObserver(resize);
    observer.observe(landCanvas);

    return () => {
      landShown();
      stop?.();
      observer.disconnect();
      worker?.terminate();
      sky?.dispose();
    };
  });
</script>

<div
  class="pointer-events-none fixed inset-x-0 top-0 z-0 h-lvh transition-opacity duration-700"
  class:opacity-0={!ready}
  aria-hidden="true"
>
  <canvas bind:this={skyCanvas} class="absolute inset-0 size-full"></canvas>
  <canvas
    bind:this={landCanvas}
    class="absolute inset-0 size-full transition-opacity duration-500"
    class:opacity-0={!landReady}
  ></canvas>
  <div class="haze absolute inset-0"></div>
</div>

<style>
  /* The haze behind the writing: strongest across the page's column and
     low on the screen, where the scene is darkest, and thinning gradually
     toward the sides and the sky, so it has no edge. */
  .haze {
    background-color: rgb(238 244 250);
    --across: linear-gradient(
      90deg,
      rgb(0 0 0 / 0.4),
      rgb(0 0 0 / 0.75) calc(50% - 36rem),
      #000 calc(50% - 24rem),
      #000 calc(50% + 24rem),
      rgb(0 0 0 / 0.75) calc(50% + 36rem),
      rgb(0 0 0 / 0.4)
    );
    --down: linear-gradient(
      180deg,
      rgb(0 0 0 / 0.1),
      rgb(0 0 0 / 0.12) 44%,
      rgb(0 0 0 / 0.68) 56%,
      rgb(0 0 0 / 0.7)
    );
    mask-image: var(--across), var(--down);
    mask-composite: intersect;
    -webkit-mask-image: var(--across), var(--down);
    -webkit-mask-composite: source-in;
  }
</style>
