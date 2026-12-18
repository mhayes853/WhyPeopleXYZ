<!--
  @component
  The view behind every page by day, painted like a game's open world: a
  sunny lawn on a hilltop with an iron railing running off to the right
  and leafy trees behind it, looking down over a city of towers that fades
  into blue haze out to the sea, where a space needle rises into the sky
  with rings orbiting its mast. The same planet as at night hangs beyond
  the moving clouds, fading into the haze at the horizon.
  A soft haze, like sun glare, lifts the scene behind the column of
  writing, most of all low down where the trees and railing are dark, so
  the writing reads straight over it without a backing, while the scene
  stays vivid toward the sides. The haze gathers a little thicker around
  the needle, whose bright mast and moving rings stand right behind the
  writing, so lines that pass over it stay calm to read.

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

  The sky and the rings are set up through the startup queue
  (`startup.ts`), so the page keeps moving while their shaders are
  prepared, and the view fades in once the sky is ready. The ground's
  worker starts once the sky has its context.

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
  import { onFrame, sceneClock } from "./frame-clock.ts";
  import {
    createFullscreenShader,
    fit,
    prepareFullscreenShader,
    type FullscreenShader,
    type Pass,
  } from "./gl.ts";
  import {
    bindPlanetSurface,
    PLANET_COLOR,
    SURFACE_FRAGMENT,
  } from "./planet.ts";
  import { holdUntil } from "./settle.ts";
  import { alone, enqueue } from "./startup.ts";
  import LAND from "./shaders/vista-land.frag.glsl?raw";
  import SKY from "./shaders/vista-sky.frag.glsl?raw";
  import HEAPS from "./shaders/vista-heaps.frag.glsl?raw";
  import RINGS from "./shaders/vista-rings.frag.glsl?raw";
  import NOISE from "./shaders/tiled-noise.frag.glsl?raw";
  import LandWorker from "./vista-land.worker.ts?worker";
  import type { LandRequest, LandResponse } from "./vista-land.worker.ts";

  // How far down the screen the horizon is.
  const HORIZON = 0.46;
  // Keep the needle to the left of the planet, between the navigation
  // and the logo on narrow screens.
  const TOWER_X = 0.55;
  const NARROW_TOWER_X = 0.24;
  const NARROW = 720;
  // The sky is drawn at this fraction of the CSS resolution.
  const SKY_SCALE = 0.5;
  // The ground is drawn at up to this many device pixels per CSS pixel.
  const MAX_DPR = 2;
  // A little atmospheric softness on the still landscape, in CSS pixels.
  const LAND_BLUR = 0.95;
  const NOISE_SIZE = 512;
  // The sky is drawn down to this far below the horizon, as a fraction of
  // the screen's height; the ground hides it below there.
  const SKY_BELOW_HORIZON = 0.01;
  // Three stacked domes reach at most 0.21 above the horizon, in
  // screen heights. Allow a margin, matching vista-sky.frag.glsl. They drift
  // and change slowly, so they're redrawn only this often, in seconds.
  const HEAPS_TOP = 0.25;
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
  // Where the needle stands across the screen, for the haze around it.
  let needleX = $state(TOWER_X);

  onMount(() => {
    const landContext = landCanvas.getContext("2d");
    if (!landContext) return;

    // Set by the startup queue once they're ready.
    let sky: FullscreenShader | null = null;
    let heaps: Pass | null = null;
    let rings: FullscreenShader | null = null;
    const preparedSky = prepareFullscreenShader(
      skyCanvas,
      PLANET_COLOR + SKY,
      { alpha: false },
      { extras: [NOISE, HEAPS, SURFACE_FRAGMENT] },
    );
    const preparedRings = prepareFullscreenShader(ringsCanvas, RINGS, {
      alpha: true,
      premultipliedAlpha: true,
    });
    // A smaller map suffices for the half-resolution sky. Leave units 0
    // and 1 for the clouds and restore the active unit before baking noise.
    const bakePlanet = alone(() => {
      const shader = preparedSky.shader!;
      if (!bindPlanetSurface(shader, 512, 2)) return "fail";
      shader.gl.activeTexture(shader.gl.TEXTURE0);
    });
    // The sky's noise and the heaps' texture, as an `alone` step.
    const skyTextures = alone(() => {
      const shader = preparedSky.shader!;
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
    const seconds = sceneClock(60, reducedMotion);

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
    let ringHeight = 1;
    let foot = { x: 0, y: 0 };
    const renderRings = (seconds: number) => {
      if (!rings) return;
      const { gl, uniform, draw } = rings;
      gl.uniform1f(uniform("uTime"), seconds);
      gl.uniform2f(uniform("uFoot"), foot.x, foot.y);
      gl.uniform1f(uniform("uHeight"), ringHeight);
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
      // Soften the still image once, leaving the sky and writing alone.
      // Older browsers without canvas filters can soften this layer in CSS.
      if ("filter" in landContext) {
        landContext.filter = `blur(${LAND_BLUR * (picture.width / width)}px)`;
      } else {
        landCanvas.style.filter = `blur(${LAND_BLUR}px)`;
      }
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
      // Cache the original just as the worker does, so revisiting the
      // scene never applies the blur twice.
      createImageBitmap(scratch).then(keep, () => {});
      land.dispose();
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
        skyScreen.height * (HORIZON + SKY_BELOW_HORIZON),
      );
      skyCanvas.style.height = `${(skyCanvas.height / skyScreen.height) * 100}%`;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      wanted = {
        width: Math.max(1, Math.round(width * dpr)),
        height: Math.max(1, Math.round(height * dpr)),
      };
      towerX = width < NARROW ? NARROW_TOWER_X : TOWER_X;
      needleX = towerX;
      // Keep the static mast sharp, but redraw fewer pixels on phones.
      // Project its position into the rings' own coordinate system.
      const ratio = width < NARROW ? Math.min(dpr, 1.5) : dpr;
      ringHeight = height * ratio;
      const left = Math.round(towerX * width - (RINGS_WIDTH * height) / 2);
      fit(
        ringsCanvas,
        RINGS_WIDTH * ringHeight,
        (HORIZON - RINGS_ABOVE_HORIZON) * ringHeight,
      );
      ringsCanvas.style.left = `${left}px`;
      ringsCanvas.style.width = `${ringsCanvas.width / ratio}px`;
      ringsCanvas.style.height = `${ringsCanvas.height / ratio}px`;
      foot = {
        x: (towerX * width - left) * ratio,
        y: ringsCanvas.height - HORIZON * ringHeight,
      };
      return true;
    };
    const renderMotion = () => {
      const t = seconds();
      renderSky(t);
      renderRings(t);
    };
    const resize = () => {
      if (!size()) return;
      renderLand();
      renderMotion();
    };
    // Sized before their contexts are created; see `fit`.
    size();

    const setup = new AbortController();
    const observer = new ResizeObserver(resize);
    let stop: (() => void) | undefined;
    const [openSky, ...prepareSky] = preparedSky.steps;
    // Starts the ground in its worker once the sky has its context. It
    // waits for the rings' context too, since the queue opens every
    // context before other steps, and creating one would otherwise wait
    // while the GPU process prepares the ground's shader.
    const startLand = () => {
      renderLand();
      observer.observe(landCanvas);
    };
    enqueue(
      "visible",
      [openSky, startLand, ...prepareSky, bakePlanet, skyTextures],
      setup.signal,
    ).then((done) => {
      if (!done) {
        // No sky, so no view: the body's CSS background shows.
        worker?.terminate();
        worker = null;
        landShown();
        return;
      }
      renderSky(seconds());
      ready = true;
      if (!reducedMotion) stop = onFrame(renderMotion, 1);
    });
    enqueue("visible", preparedRings.steps, setup.signal).then((done) => {
      if (!done) return;
      rings = preparedRings.shader;
      renderRings(seconds());
    });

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
  <div
    class="needle-haze absolute inset-0 transition-opacity duration-500"
    class:opacity-0={!landReady}
    style:--needle-x="{needleX * 100}%"
    style:--horizon="{HORIZON * 100}%"
  ></div>
</div>

<!-- Blend the sky into the iOS status bar. The bottom edge is shared
     by both themes in the root layout. -->
<div class="edge-top" aria-hidden="true"></div>

<style>
  .edge-top {
    display: none;
  }
  @supports (-webkit-touch-callout: none) {
    .edge-top {
      display: block;
      position: fixed;
      inset-inline: 0;
      top: 0;
      z-index: 0;
      pointer-events: none;
      height: 3rem;
      background-color: var(--sky-edge);
      mask-image: linear-gradient(#000, transparent);
      -webkit-mask-image: linear-gradient(#000, transparent);
    }
  }

  /* The haze behind the writing: strongest across the page's column and
     low on the screen, where the scene is darkest, and thinning gradually
     toward the sides and the sky, so it has no edge. */
  .haze {
    background-color: rgb(247 246 251);
    --across: linear-gradient(
      90deg,
      rgb(0 0 0 / 0.14),
      rgb(0 0 0 / 0.62) calc(50% - 36rem),
      #000 calc(50% - 24rem),
      #000 calc(50% + 24rem),
      rgb(0 0 0 / 0.62) calc(50% + 36rem),
      rgb(0 0 0 / 0.14)
    );
    --down: linear-gradient(
      180deg,
      rgb(0 0 0 / 0.5),
      rgb(0 0 0 / 0.36) 32%,
      rgb(0 0 0 / 0.65) 46%,
      rgb(0 0 0 / 0.84) 56%,
      rgb(0 0 0 / 0.86)
    );
    mask-image: var(--across), var(--down);
    mask-composite: intersect;
    -webkit-mask-image: var(--across), var(--down);
    -webkit-mask-composite: source-in;
  }

  /* More of the same haze around the needle, from the top of the screen
     down to its deck at the horizon: thickest over the mast and rings,
     and feathered out well past them so it has no edge. It's sized by the
     screen's height, as the needle is. */
  .needle-haze {
    --haze: 247 246 251;
    background: radial-gradient(
      20lvh calc(var(--horizon) * 0.88) at var(--needle-x)
        calc(var(--horizon) * 0.48),
      rgb(var(--haze) / 0.46),
      rgb(var(--haze) / 0.42) 30%,
      rgb(var(--haze) / 0.3) 52%,
      rgb(var(--haze) / 0.14) 74%,
      rgb(var(--haze) / 0.04) 90%,
      transparent
    );
  }
</style>
