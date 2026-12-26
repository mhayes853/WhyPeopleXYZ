<!--
  @component
  One view over the bay throughout the day. The lighting pass works in
  the original image's coordinates so that fog and light stay put as the
  view is cropped. The clouds, planet and breeze share the full canvas,
  with the wind worked out in a small texture first.
  The rings have a smaller, faster canvas.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { scrollY } from "svelte/reactivity/window";
  import overlook from "#lib/assets/overlook.webp";
  import elevator from "#lib/assets/elevator.webp";
  import { daylight, fixedDaylight } from "./daylight.ts";
  import { cloudClock, vistaCamera } from "./vista.ts";
  import { sceneTime } from "./scene-time.svelte.ts";
  import { onFrame, sceneClock } from "./frame-clock.ts";
  import { fit, prepareFullscreenShader, type Pass } from "./gl.ts";
  import {
    bindPlanetSurface,
    PLANET_COLOR,
    SURFACE_FRAGMENT,
  } from "./planet.ts";
  import { holdUntil } from "./settle.ts";
  import { alone, enqueue } from "./startup.ts";
  import BREEZE from "./shaders/vista-breeze.frag.glsl?raw";
  import LIGHT from "./shaders/vista-light.frag.glsl?raw";
  import NEEDLE from "./shaders/vista-needle.glsl?raw";
  import VIEW from "./shaders/vista.frag.glsl?raw";
  import RINGS from "./shaders/vista-rings.frag.glsl?raw";

  let { pathname }: { pathname: string } = $props();

  const NARROW = 720;
  const WIND = 0.7;
  // Pixels of the photograph to each texel of wind, few enough for the
  // smallest ripples, about 12 pixels long.
  const BREEZE_TEXEL = 4;
  const RINGS_WIDTH = 0.18;
  const RINGS_ABOVE_HORIZON = 0.075;

  let image: HTMLImageElement;
  let canvas: HTMLCanvasElement;
  let ringsCanvas: HTMLCanvasElement;
  let status = $state<"loading" | "ready" | "fallback">("loading");
  let camera = $state.raw(vistaCamera(0, 1, 1, 0));
  const stacked = new MediaQuery("(max-width: 860px)");
  let introBottom = $state(0);
  const clearHeight = $derived(
    introBottom && Math.max(0, introBottom - (scrollY.current ?? 0)),
  );
  const light = $derived(
    sceneTime.automatic ? daylight(sceneTime.now) : fixedDaylight(sceneTime.minutes),
  );
  const haze = $derived(
    [
      247 - 2 * light.morning + 8 * light.evening,
      246 + light.morning + light.evening,
      251 + 4 * light.morning - 12 * light.evening,
    ].join(" "),
  );

  // Let the lighter wash scroll away with the portrait or article title.
  // Find the new boundary on each navigation, including between articles.
  $effect(() => {
    const home = pathname === "/";
    if (home && !stacked.current) return;
    // The reading time sticks to the viewport, so measure the first
    // element after it instead. Watch the article for title reflows.
    const boundary = document.querySelector(
      home ? "[data-burst-origin]" : "article > .article-reading-time + *",
    );
    if (!boundary) return;
    const observer = new ResizeObserver(() => {
      const box = boundary.getBoundingClientRect();
      introBottom = (home ? box.bottom : box.top) + window.scrollY;
    });
    observer.observe(boundary.closest("article") ?? boundary);
    return () => {
      observer.disconnect();
      introBottom = 0;
    };
  });

  onMount(sceneTime.followClock);
  onMount(() => {
    const setup = new AbortController();
    const { signal } = setup;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const seconds = sceneClock(60, reducedMotion);
    const view = prepareFullscreenShader(
      canvas,
      PLANET_COLOR + NEEDLE + VIEW,
      { alpha: false },
      { extras: [LIGHT, BREEZE, SURFACE_FRAGMENT] },
    );
    const rings = prepareFullscreenShader(ringsCanvas, NEEDLE + RINGS, {
      alpha: true,
      premultipliedAlpha: true,
    });
    let lighting: Pass | null = null;
    let breeze: Pass | null = null;

    const clouds = cloudClock();
    let cloudTime = 0;
    let drawnScroll = 0;
    let drawnPath = pathname;
    let width = 1;
    let height = 1;
    let pageHeight = 1;
    let mast = 0;
    let lastBreeze = -Infinity;

    const placeCamera = () => {
      drawnScroll = reducedMotion ? 0 : window.scrollY;
      camera = vistaCamera(drawnScroll, height, pageHeight, mast);
    };

    const drawView = () => {
      const { gl, uniform, draw } = view.shader!;
      const time = seconds();
      // Scrolling needs a frame for each new position. The leaves can
      // still move at their usual ten frames a second.
      if (time - lastBreeze >= 0.09) {
        breeze!.render(
          Math.ceil(image.naturalWidth / BREEZE_TEXEL),
          Math.ceil(image.naturalHeight / BREEZE_TEXEL),
          (uniform) => gl.uniform1f(uniform("uTime"), time),
        );
        lastBreeze = time;
      }
      gl.uniform2f(uniform("uResolution"), canvas.width, canvas.height);
      gl.uniform1f(uniform("uHorizon"), camera.horizon);
      gl.uniform1f(uniform("uTowerX"), camera.needleX);
      gl.uniform1f(uniform("uNeedleScale"), camera.needleScale);
      gl.uniform1f(uniform("uZoom"), camera.zoom);
      gl.uniform1f(uniform("uTravel"), camera.travel);
      gl.uniform1f(uniform("uCloudTime"), cloudTime);
      gl.uniform2f(uniform("uLight"), light.morning, light.evening);
      gl.uniform1f(uniform("uTime"), time);
      gl.uniform1f(
        uniform("uPlanet"),
        0.75 - 0.07 * light.morning - 0.18 * light.evening,
      );
      draw();
    };

    // The slider and clock change the lighting independently of motion.
    // Skip the expensive pass when the clock holds the same lighting.
    let painted: typeof light | undefined;
    const relight = () => {
      if (painted?.morning === light.morning && painted.evening === light.evening) {
        return;
      }
      const { gl } = view.shader!;
      lighting!.render(image.naturalWidth, image.naturalHeight, (uniform) => {
        gl.uniform1i(uniform("uOverlook"), 0);
        gl.uniform2f(uniform("uLight"), light.morning, light.evening);
      });
      painted = light;
      drawView();
    };
    $effect(() => {
      if (status === "ready") relight();
    });

    let ratio = 1;
    let left = 0;
    let ringCamera: typeof camera;
    const drawRings = () => {
      if (!rings.shader) return;
      ringCamera = camera;
      const { gl, uniform, draw } = rings.shader;
      gl.uniform1f(uniform("uTime"), seconds());
      gl.uniform2f(
        uniform("uFoot"),
        (camera.needleX * width - left) * ratio,
        ringsCanvas.height - camera.horizon * height * ratio,
      );
      gl.uniform1f(uniform("uHeight"), height * ratio * camera.needleScale);
      draw();
    };

    const page = document.querySelector(".page");
    const resize = () => {
      ({ width, height } = canvas.getBoundingClientRect());
      // The landscape has about 1.6 megapixels of detail. Give narrow
      // screens extra resolution without scaling up a large monitor.
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const scale = Math.min(dpr, Math.sqrt(1_600_000 / (width * height)));
      fit(canvas, width * scale, height * scale);
      // Use the same left margin on every page. Keep the rings in view
      // even when the page fills the screen.
      const box = page?.getBoundingClientRect();
      pageHeight = box?.height ?? height;
      mast = Math.max(box?.left ?? 0, RINGS_WIDTH * height) / (2 * width);
      placeCamera();
      // Size the small canvas once for the whole trip. The leftmost
      // ring is at the top of the page, the rightmost at the bottom.
      const top = vistaCamera(0, height, pageHeight, mast);
      const bottom = vistaCamera(pageHeight - height, height, pageHeight, mast);
      const travel = (bottom.needleX - top.needleX) * width;
      ratio = width < NARROW ? Math.min(dpr, 1.5) : dpr;
      left = Math.round(mast * width - (RINGS_WIDTH * height) / 2);
      fit(
        ringsCanvas,
        (RINGS_WIDTH * height + travel) * ratio,
        (top.horizon - RINGS_ABOVE_HORIZON) * height * ratio,
      );
      ringsCanvas.style.left = `${left}px`;
      ringsCanvas.style.width = `${ringsCanvas.width / ratio}px`;
      ringsCanvas.style.height = `${ringsCanvas.height / ratio}px`;
      if (status === "ready") {
        drawView();
        drawRings();
      }
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    if (page) observer.observe(page);

    // Decode alongside shader compilation. The image itself remains the
    // fallback if the browser can't draw the WebGL scene.
    const tower = new Image();
    tower.src = elevator;
    const decode = Promise.all([image.decode(), tower.decode()]).then(
      () => true,
      () => false,
    );
    const bakePlanet = alone(() => {
      if (!bindPlanetSurface(view.shader!, 512, 2)) return "fail";
    });
    const upload = alone(() => {
      const { gl, uniform, pass } = view.shader!;
      lighting = pass(LIGHT);
      breeze = pass(BREEZE);
      const texture = gl.createTexture();
      const structure = gl.createTexture();
      if (!lighting || !breeze || !texture || !structure) return "fail";
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.uniform1i(uniform("uOverlook"), 0);
      gl.uniform1f(uniform("uWind"), reducedMotion ? 0 : WIND);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, lighting.texture);
      gl.uniform1i(uniform("uView"), 1);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, breeze.texture);
      gl.uniform1i(uniform("uBreeze"), 3);
      // Premultiply before downsampling so fine cables keep their color.
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, structure);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tower);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR,
      );
      gl.uniform1i(uniform("uElevator"), 4);
      relight();
    });

    let stopView: (() => void) | undefined;
    let stopRings: (() => void) | undefined;
    const start = async () => {
      const prepared = enqueue("visible", [...view.steps, bakePlanet], signal);
      const ringsReady = enqueue("visible", rings.steps, signal);
      const canDraw = (await prepared) && (await decode) && !signal.aborted;
      const drawn = canDraw && (await enqueue("visible", [upload], signal));
      if (signal.aborted) return;
      if (!drawn) {
        status = "fallback";
        return;
      }
      status = "ready";
      if (!reducedMotion) {
        stopView = onFrame(
          (now) => {
            // A restored position on navigation isn't a gust of wind.
            const delta =
              pathname === drawnPath ? window.scrollY - drawnScroll : 0;
            drawnPath = pathname;
            cloudTime = clouds(now, delta / height);
            if (window.scrollY !== drawnScroll) placeCamera();
            drawView();
          },
          () => (window.scrollY !== drawnScroll ? 0 : 2),
        );
      }
      if (!(await ringsReady) || signal.aborted) return;
      drawRings();
      if (!reducedMotion) {
        // The view runs first. Follow every camera change on the same
        // frame, then go back to the rings' usual 20 Hz.
        stopRings = onFrame(drawRings, () => (ringCamera !== camera ? 0 : 1));
      }
    };
    holdUntil(start());

    return () => {
      setup.abort();
      observer.disconnect();
      stopView?.();
      stopRings?.();
      view.dispose();
      rings.dispose();
    };
  });
</script>

<div
  class="pointer-events-none fixed inset-x-0 top-0 z-0 h-lvh overflow-hidden transition-opacity duration-700 motion-reduce:transition-none"
  class:opacity-0={status === "loading"}
  style:--haze={haze}
  style:--needle-x="{camera.needleX * 100}%"
  aria-hidden="true"
>
  <img
    bind:this={image}
    src={overlook}
    alt=""
    class="absolute bottom-0 h-[108%] w-full object-cover"
    class:hidden={status !== "fallback"}
    style:filter={`sepia(${0.5 * light.evening}) saturate(${1 + 0.35 * light.evening - 0.4 * light.morning})`}
  />
  <canvas
    bind:this={canvas}
    class="absolute inset-0 size-full"
    class:invisible={status === "fallback"}
  ></canvas>
  <canvas
    bind:this={ringsCanvas}
    class="absolute top-0"
  ></canvas>
  <div
    class="haze absolute inset-0"
    class:reading={pathname !== "/"}
    class:intro={clearHeight > 0}
    style:--intro-bottom="{clearHeight}px"
  ></div>
  <div class="header-haze absolute inset-x-0 top-0"></div>
  <div
    class="needle-haze absolute inset-0"
    style:--horizon="{camera.horizon * 100}%"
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

  /* Fade the scene behind the writing where the rings reach into the
     page. The homepage uses the full layout, articles a narrower column. */
  .haze {
    --column: 31rem;
    --mask: linear-gradient(
      90deg,
      transparent calc(50% - var(--column) - 11rem),
      #000 calc(50% - var(--column)),
      #000 calc(50% + var(--column)),
      transparent calc(50% + var(--column) + 11rem)
    );
    mask-image: var(--mask);
    -webkit-mask-image: var(--mask);
    /* Keep the open sky clear on the homepage. Only the part of the
       tower that overlaps the text column needs the extra haze. */
    background:
      radial-gradient(
        17lvh 36lvh at var(--needle-x) 22%,
        rgb(var(--haze) / 0.7) 35%,
        transparent
      ),
      linear-gradient(
        rgb(var(--haze) / 0.44),
        rgb(var(--haze) / 0.28) 29%,
        rgb(var(--haze) / 0.51) 45%,
        rgb(var(--haze) / 0.76) 50%,
        rgb(var(--haze) / 0.86) 58%,
        rgb(var(--haze) / 0.89) 74%,
        rgb(var(--haze) / 0.79)
      );
  }

  .haze.intro {
    --fade: linear-gradient(
      rgb(0 0 0 / 0.2) calc(var(--intro-bottom) - 9rem),
      #000 var(--intro-bottom)
    );
    mask-image: var(--mask), var(--fade);
    mask-composite: intersect;
    -webkit-mask-image: var(--mask), var(--fade);
    -webkit-mask-composite: source-in;
  }

  .haze.reading {
    --column: 22rem;
    background: linear-gradient(
      rgb(var(--haze) / 0.8),
      rgb(var(--haze) / 0.86) 45%,
      rgb(var(--haze) / 0.89) 74%,
      rgb(var(--haze) / 0.79)
    );
  }

  /* The header extends beyond the reading column, across the mast. */
  .header-haze {
    height: 6rem;
    background: linear-gradient(
      rgb(var(--haze) / 0.55) 50%,
      transparent
    );
  }

  /* More of the same haze around the needle, from the top of the screen
     down to its deck at the horizon: thickest over the mast and rings,
     and feathered out well past them so it has no edge. It's sized by the
     screen's height, as the needle is. */
  .needle-haze {
    opacity: 0.35;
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
