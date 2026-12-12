<!--
  @component
  The view behind every page by day, painted like a game's open world: a
  sunny lawn on a hilltop with an iron railing running off to the right
  and leafy trees behind it, looking down over a city of towers that fades
  into blue haze out to the sea, where a space needle rises into the sky
  with rings orbiting its mast.
  A soft haze, like sun glare, lifts the scene behind the column of
  writing, most of all low down where the trees and railing are dark, so
  the writing reads straight over it without a backing, while the scene
  stays vivid toward the sides.

  The sky, with heaps of cumulus on the horizon and clouds drifting
  overhead, is drawn by a WebGL shader at half resolution (it's soft),
  reading noise baked once into a texture, and redrawn 20 times a second
  as the clouds drift. It's drawn only down to the horizon, since the
  ground hides it below. The heaps drift and change slowly, so another
  shader draws them into a texture just 5 times a second, and the sky
  slides them along in between.
  Everything on the ground holds still, so it's drawn once by another
  shader, in a worker so the page doesn't freeze while it compiles, and
  kept on a plain 2D canvas over the sky. It's drawn again only when the
  window changes size.
  The rings around the needle move, so a third shader draws them 20 times
  a second on a small canvas over the needle, hiding the backs of the
  rings where the mast stands in front of them.

  The ground's worker starts as soon as the view is added. The sky and the
  rings are set up through the startup queue (`startup.ts`), so the page
  keeps moving while their shaders are prepared, and the view fades in
  once the sky is ready.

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
  import {
    createFullscreenShader,
    fit,
    prepareFullscreenShader,
    type FullscreenShader,
    type Pass,
  } from "./gl.ts";
  import { holdUntil } from "./settle.ts";
  import { alone, enqueue, opens } from "./startup.ts";
  import LAND from "./shaders/vista-land.frag.glsl?raw";
  import SKY from "./shaders/vista-sky.frag.glsl?raw";
  import HEAPS from "./shaders/vista-heaps.frag.glsl?raw";
  import RINGS from "./shaders/vista-rings.frag.glsl?raw";
  import NOISE from "./shaders/tiled-noise.frag.glsl?raw";
  import LandWorker from "./vista-land.worker.ts?worker";
  import type { LandRequest, LandResponse } from "./vista-land.worker.ts";

  // How far down the screen the horizon is.
  const HORIZON = 0.46;
  // Where the needle stands, across the screen, and on narrow screens,
  // where the writing spans the whole width anyway, so the needle stands
  // further in, with its deck and rings clear of the right edge.
  const TOWER_X = 0.8;
  const NARROW_TOWER_X = 0.75;
  const NARROW = 720;
  // The sky is drawn at this fraction of the CSS resolution.
  const SKY_SCALE = 0.5;
  // The ground is drawn at up to this many device pixels per CSS pixel.
  const MAX_DPR = 2;
  const NOISE_SIZE = 512;
  // The sky is drawn down to this far below the horizon, as a fraction of
  // the screen's height; the ground hides it below there.
  const SKY_BELOW_HORIZON = 0.01;
  // The heaps of cumulus reach no higher than this above the horizon, in
  // screen heights, matching HEAPS_TOP in vista-sky.frag.glsl. They drift
  // and change slowly, so they're redrawn only this often, in seconds.
  const HEAPS_TOP = 0.42;
  const HEAPS_EVERY = 0.2;
  // How wide the canvas for the needle's rings is, and how far above the
  // horizon it ends, in screen heights. It reaches down from the top of
  // the screen, just past the rings.
  const RINGS_WIDTH = 0.18;
  const RINGS_ABOVE_HORIZON = 0.1;

  let skyCanvas: HTMLCanvasElement;
  let landCanvas: HTMLCanvasElement;
  let ringsCanvas: HTMLCanvasElement;
  let ready = $state(false);
  let landReady = $state(false);

  onMount(() => {
    const landContext = landCanvas.getContext("2d");
    if (!landContext) return;

    // Set by the startup queue once they're ready.
    let sky: FullscreenShader | null = null;
    let heaps: Pass | null = null;
    let rings: FullscreenShader | null = null;
    const preparedSky = prepareFullscreenShader(
      skyCanvas,
      SKY,
      { alpha: false },
      [NOISE, HEAPS],
    );
    const preparedRings = prepareFullscreenShader(ringsCanvas, RINGS, {
      alpha: true,
      premultipliedAlpha: true,
    });
    // The sky's noise and the heaps' texture, in a frame of their own.
    const skyTextures = alone(() => {
      const shader = preparedSky.shader;
      if (!shader) return "fail";
      const { gl, uniform, bake, pass } = shader;
      const noise = bake(NOISE, NOISE_SIZE, NOISE_SIZE, { tile: true });
      const heapsPass = noise && pass(HEAPS);
      if (!heapsPass) return "fail";
      // The heaps' pass reads the noise on unit 0 too.
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, noise);
      gl.uniform1i(uniform("uNoise"), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, heapsPass.texture);
      gl.uniform1i(uniform("uHeaps"), 1);
      gl.activeTexture(gl.TEXTURE0);
      sky = shader;
      heaps = heapsPass;
    });

    // The light between pages waits for the first picture of the ground.
    let landShown = () => {};
    holdUntil(new Promise<void>((resolve) => (landShown = resolve)));

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // A fixed starting point, so the clouds have the same shapes each visit.
    const epoch = performance.now() / 1000 - 60;

    // The whole screen's size in the sky's pixels, of which the canvas
    // covers the top.
    let skyScreen = { width: 1, height: 1 };
    // When the heaps were last drawn; -Infinity to draw them next time.
    let heapsTime = -Infinity;
    const renderSky = (seconds: number) => {
      if (!sky || !heaps) return;
      const { gl, uniform, draw } = sky;
      const heapsSize = {
        width: skyScreen.width,
        height: Math.max(1, Math.ceil(skyScreen.height * HEAPS_TOP)),
      };
      // (A little early, so ticks that come a touch soon still count.)
      if (seconds - heapsTime >= HEAPS_EVERY - 0.02 || seconds < heapsTime) {
        heapsTime = seconds;
        heaps.render(heapsSize.width, heapsSize.height, (passUniform) => {
          gl.uniform2f(
            passUniform("uResolution"),
            skyScreen.width,
            skyScreen.height,
          );
          gl.uniform1f(passUniform("uTime"), seconds);
        });
      }
      gl.uniform2f(uniform("uHeapsSize"), heapsSize.width, heapsSize.height);
      gl.uniform1f(uniform("uHeapsTime"), heapsTime);
      gl.uniform2f(uniform("uResolution"), skyScreen.width, skyScreen.height);
      gl.uniform1f(uniform("uBelow"), skyScreen.height - skyCanvas.height);
      gl.uniform1f(uniform("uTime"), seconds);
      gl.uniform1f(uniform("uHorizon"), HORIZON);
      draw();
    };

    // Where the needle's foot is on the rings' canvas, and how many of its
    // pixels make a screen height.
    let foot = { x: 0, y: 0 };
    const renderRings = (seconds: number) => {
      if (!rings) return;
      const { gl, uniform, draw } = rings;
      gl.uniform2f(
        uniform("uResolution"),
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
      );
      gl.uniform1f(uniform("uTime"), seconds);
      gl.uniform2f(uniform("uFoot"), foot.x, foot.y);
      gl.uniform1f(uniform("uHeight"), wanted.height);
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
    /** Sizes the canvases to the screen. Returns whether its size changed. */
    const size = () => {
      const box = landCanvas.getBoundingClientRect();
      if (box.width === width && box.height === height) return false;
      width = box.width;
      height = box.height;
      skyScreen = {
        width: Math.max(1, Math.round(width * SKY_SCALE)),
        height: Math.max(1, Math.round(height * SKY_SCALE)),
      };
      heapsTime = -Infinity;
      fit(
        skyCanvas,
        skyScreen.width,
        Math.max(
          1,
          Math.round(skyScreen.height * (HORIZON + SKY_BELOW_HORIZON)),
        ),
      );
      skyCanvas.style.height = `${(skyCanvas.height / skyScreen.height) * 100}%`;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      wanted = {
        width: Math.max(1, Math.round(width * dpr)),
        height: Math.max(1, Math.round(height * dpr)),
      };
      towerX = width < NARROW ? NARROW_TOWER_X : TOWER_X;
      // The rings' canvas lines up with the ground's pixels, so the mast
      // hides the rings' backs exactly where it's drawn.
      const ratio = wanted.width / width;
      const left = Math.round(towerX * width - (RINGS_WIDTH * height) / 2);
      fit(
        ringsCanvas,
        Math.max(1, Math.round(RINGS_WIDTH * height * ratio)),
        Math.max(
          1,
          Math.round((HORIZON - RINGS_ABOVE_HORIZON) * height * ratio),
        ),
      );
      ringsCanvas.style.left = `${left}px`;
      ringsCanvas.style.width = `${ringsCanvas.width / ratio}px`;
      ringsCanvas.style.height = `${ringsCanvas.height / ratio}px`;
      foot = {
        x: towerX * wanted.width - left * ratio,
        y: ringsCanvas.height - HORIZON * wanted.height,
      };
      return true;
    };
    const resize = () => {
      if (!size()) return;
      renderLand();
      const seconds = performance.now() / 1000 - epoch;
      renderSky(seconds);
      renderRings(seconds);
    };
    // Sized before their contexts are created; see `fit`.
    size();

    const setup = new AbortController();
    const observer = new ResizeObserver(resize);
    let stop: (() => void) | undefined;
    enqueue("visible", [...preparedSky.steps, skyTextures], setup.signal).then(
      (done) => {
        if (setup.signal.aborted) return;
        if (!done) {
          // No sky, so no view: the body's CSS background shows.
          worker?.terminate();
          worker = null;
          landShown();
          return;
        }
        renderSky(performance.now() / 1000 - epoch);
        ready = true;
        if (!reducedMotion) {
          stop = onFrame((now) => {
            renderSky(now / 1000 - epoch);
            renderRings(now / 1000 - epoch);
          }, 1);
        }
      },
    );
    enqueue("visible", preparedRings.steps, setup.signal).then((done) => {
      if (!done || setup.signal.aborted) return;
      rings = preparedRings.shader;
      renderRings(performance.now() / 1000 - epoch);
    });
    // Starts the ground in its worker once the sky and rings have their
    // contexts, which would otherwise wait while the GPU process prepares
    // the ground's shader. The sky and rings draw once they're ready.
    enqueue(
      "visible",
      [
        opens(() => {
          renderLand();
          observer.observe(landCanvas);
        }),
      ],
      setup.signal,
    );

    return () => {
      setup.abort();
      landShown();
      stop?.();
      observer.disconnect();
      worker?.terminate();
      preparedSky.dispose();
      preparedRings.dispose();
    };
  });
</script>

<div
  class="pointer-events-none fixed inset-x-0 top-0 z-0 h-lvh overflow-hidden transition-opacity duration-700"
  class:opacity-0={!ready}
  aria-hidden="true"
>
  <canvas bind:this={skyCanvas} class="absolute inset-x-0 top-0 w-full"></canvas>
  <canvas
    bind:this={landCanvas}
    class="absolute inset-0 size-full transition-opacity duration-500"
    class:opacity-0={!landReady}
  ></canvas>
  <canvas
    bind:this={ringsCanvas}
    class="absolute top-0 transition-opacity duration-500"
    class:opacity-0={!landReady}
  ></canvas>
  <div class="haze absolute inset-0"></div>
</div>

<!-- Safari on iPhones doesn't draw fixed elements under its status bar and
     toolbar. It fills those areas with the flat background color of a
     full-width fixed element at that edge, or else shows the page's own
     background there. These strips give it the colors of the view's top
     and bottom edges, and fade the view into them, so the bars read as
     part of the scene. -->
<div class="edge edge-top" aria-hidden="true"></div>
<div class="edge edge-bottom" aria-hidden="true"></div>

<style>
  .edge {
    display: none;
  }
  /* Only Safari on iPhones and iPads understands this. */
  @supports (-webkit-touch-callout: none) {
    .edge {
      display: block;
      position: fixed;
      inset-inline: 0;
      z-index: 0;
      pointer-events: none;
    }
    /* The sky at the top of the screen, through the haze. */
    .edge-top {
      top: 0;
      height: 3rem;
      background-color: rgb(197 218 244);
      mask-image: linear-gradient(#000, transparent);
      -webkit-mask-image: linear-gradient(#000, transparent);
    }
    /* The lawn at the bottom, under the haze. */
    .edge-bottom {
      bottom: 0;
      height: 5rem;
      background-color: rgb(230 235 226);
      mask-image: linear-gradient(transparent, #000);
      -webkit-mask-image: linear-gradient(transparent, #000);
    }
  }

  /* The haze behind the writing: strongest across the page's column and
     low on the screen, where the scene is darkest, and thinning gradually
     toward the sides and the sky, so it has no edge. */
  .haze {
    background-color: rgb(242 246 251);
    --across: linear-gradient(
      90deg,
      rgb(0 0 0 / 0.3),
      rgb(0 0 0 / 0.7) calc(50% - 36rem),
      #000 calc(50% - 24rem),
      #000 calc(50% + 24rem),
      rgb(0 0 0 / 0.7) calc(50% + 36rem),
      rgb(0 0 0 / 0.3)
    );
    --down: linear-gradient(
      180deg,
      rgb(0 0 0 / 0.3),
      rgb(0 0 0 / 0.42) 40%,
      rgb(0 0 0 / 0.84) 56%,
      rgb(0 0 0 / 0.86)
    );
    mask-image: var(--across), var(--down);
    mask-composite: intersect;
    -webkit-mask-image: var(--across), var(--down);
    -webkit-mask-composite: source-in;
  }
</style>
