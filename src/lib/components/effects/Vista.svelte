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
  import { scrollY } from "svelte/reactivity/window";
  import overlook from "#lib/assets/overlook.webp";
  import elevator from "#lib/assets/elevator.webp";
  import { daylight, fixedDaylight } from "./daylight.ts";
  import { cloudClock, vistaCamera } from "./vista.ts";
  import { sceneTime } from "./scene-time.svelte.ts";
  import { onFrame, sceneClock } from "./frame-clock.ts";
  import { fit } from "./canvas.ts";
  import { prepareFullscreenShader, type Pass } from "./gl.ts";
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
  import { prefersReducedMotion } from "#lib/motion.ts";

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
  let intro = $state.raw<{ top: number; end: number; timeline: number }>();
  // Only the offset changes during a scroll. Stop updating the mask
  // altogether once the timeline fills the viewport.
  const offset = $derived(intro && Math.min(scrollY.current ?? 0, intro.timeline));
  const light = $derived(
    sceneTime.automatic ? daylight(sceneTime.now) : fixedDaylight(sceneTime.minutes),
  );

  // The homepage starts with writing beside (or below) the portrait.
  // As it scrolls out, open up the soft focus to the whole timeline.
  $effect(() => {
    if (pathname !== "/") return;
    const copy = document.querySelector("[data-intro]");
    const timeline = document.querySelector(".timeline");
    if (!copy || !timeline) return;
    const observer = new ResizeObserver(() => {
      const box = copy.getBoundingClientRect();
      intro = {
        top: box.top + window.scrollY,
        // The filter and the page share a center, but not a width.
        end: box.right - canvas.clientWidth / 2,
        timeline: timeline.getBoundingClientRect().top + window.scrollY,
      };
    });
    observer.observe(copy);
    // Once the page hits its max width, only its position changes.
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      intro = undefined;
    };
  });

  onMount(sceneTime.followClock);
  onMount(() => {
    const setup = new AbortController();
    const { signal } = setup;
    const reducedMotion = prefersReducedMotion();
    const seconds = sceneClock(60, reducedMotion);
    const extras = [LIGHT, SURFACE_FRAGMENT];
    if (!reducedMotion) extras.push(BREEZE);
    const view = prepareFullscreenShader(
      canvas,
      PLANET_COLOR + NEEDLE + VIEW,
      { alpha: false },
      { extras },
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
    let camera: ReturnType<typeof vistaCamera>;

    const placeCamera = () => {
      drawnScroll = reducedMotion ? 0 : window.scrollY;
      camera = vistaCamera(drawnScroll, height, pageHeight, mast);
    };

    let viewCamera: typeof camera;
    const drawView = () => {
      const { gl, uniform, draw } = view.shader!;
      const time = seconds();
      // Scrolling needs a frame for each new position. The leaves can
      // still move at their usual ten frames a second.
      if (breeze && time - lastBreeze >= 0.09) {
        breeze.render(
          Math.ceil(image.naturalWidth / BREEZE_TEXEL),
          Math.ceil(image.naturalHeight / BREEZE_TEXEL),
          (uniform) => gl.uniform1f(uniform("uTime"), time),
        );
        lastBreeze = time;
      }
      // The camera changes only on scroll or resize. Between those
      // frames the two canvases only need their clocks updated.
      if (viewCamera !== camera) {
        viewCamera = camera;
        gl.uniform2f(uniform("uResolution"), canvas.width, canvas.height);
        gl.uniform1f(uniform("uHorizon"), camera.horizon);
        gl.uniform1f(uniform("uTowerX"), camera.needleX);
        gl.uniform1f(uniform("uNeedleScale"), camera.needleScale);
        gl.uniform1f(uniform("uZoom"), camera.zoom);
        gl.uniform1f(uniform("uTravel"), camera.travel);
      }
      gl.uniform1f(uniform("uCloudTime"), cloudTime);
      gl.uniform1f(uniform("uTime"), time);
      draw();
    };

    // The slider and clock change the lighting independently of motion.
    // Skip the expensive pass when the clock holds the same lighting.
    let painted: typeof light | undefined;
    const relight = () => {
      if (painted?.morning === light.morning && painted.evening === light.evening) {
        return;
      }
      const { gl, uniform } = view.shader!;
      lighting!.render(image.naturalWidth, image.naturalHeight, (uniform) => {
        gl.uniform1i(uniform("uOverlook"), 0);
        gl.uniform2f(uniform("uLight"), light.morning, light.evening);
      });
      gl.uniform2f(uniform("uLight"), light.morning, light.evening);
      gl.uniform1f(
        uniform("uPlanet"),
        0.75 - 0.07 * light.morning - 0.18 * light.evening,
      );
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
      const { gl, uniform, draw } = rings.shader;
      if (ringCamera !== camera) {
        ringCamera = camera;
        gl.uniform2f(
          uniform("uFoot"),
          (camera.needleX * width - left) * ratio,
          ringsCanvas.height - camera.horizon * height * ratio,
        );
        gl.uniform1f(uniform("uHeight"), height * ratio * camera.needleScale);
      }
      gl.uniform1f(uniform("uTime"), seconds());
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
      const texture = gl.createTexture();
      const structure = gl.createTexture();
      if (!lighting || !texture || !structure) return "fail";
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
      // With zero wind the shader never samples the breeze texture.
      if (!reducedMotion) {
        breeze = pass(BREEZE);
        if (!breeze) return "fail";
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, breeze.texture);
        gl.uniform1i(uniform("uBreeze"), 3);
      }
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
    class="focus absolute inset-0"
    class:reading={pathname !== "/"}
    class:intro={intro && offset !== intro.timeline}
    style:--intro-top={intro && `${intro.top}px`}
    style:--intro-end={intro && `${intro.end}px`}
    style:--timeline-top={intro && `${intro.timeline}px`}
    style:--offset={offset !== undefined ? `${offset}px` : null}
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

  /* Filter the scene as a whole, including the rings and the still-image
     fallback. Lift the shadows after blurring so dark ink stays legible
     even over the trees at dusk. Leave the view sharp in the margins. */
  .focus {
    --column: 31rem;
    /* Keep the filter surface inside the mask's outer edges, even
       when the monitor is much wider than the page. */
    --edge: calc(var(--column) + 12rem);
    max-width: calc(2 * var(--edge));
    margin-inline: auto;
    --across: linear-gradient(
      90deg,
      transparent calc(50% - var(--edge)),
      #000 calc(50% - var(--column)),
      #000 calc(50% + var(--column)),
      transparent calc(50% + var(--edge))
    );
    --sky: linear-gradient(rgb(0 0 0 / 0.84) 20%, #000 44%);
    /* Map black to about 61% and white to 100%, keeping the pale
       colors near the horizon instead of clipping them to white. */
    --lens: blur(16px) saturate(1.35) contrast(0.24) brightness(1.61);
    -webkit-backdrop-filter: var(--lens);
    backdrop-filter: var(--lens);
    mask-image: var(--across), var(--sky);
    mask-composite: intersect;
  }

  .focus.reading {
    --column: 22rem;
  }

  @media (max-width: 44rem) {
    /* Even the narrower article mask is solid across the screen. */
    .focus {
      mask-image: var(--sky);
    }
  }

  .focus.intro {
    --top: calc(var(--intro-top) - var(--offset));
    --right: calc(50% + var(--intro-end));
    --timeline-y: calc(var(--timeline-top) - var(--offset));
    /* The name can take more detail than the body copy. Let the clouds
       show through here, then soften them as the text moves up. */
    --sky: linear-gradient(
      rgb(0 0 0 / 0.52) min(var(--top), 12%),
      rgb(0 0 0 / 0.84) clamp(20%, var(--top) + 11rem, 31%),
      #000 44%
    );
    --copy: linear-gradient(
      90deg,
      #000 var(--right),
      transparent calc(var(--right) + 13rem)
    );
    --timeline: linear-gradient(
      transparent calc(var(--timeline-y) - 8rem),
      #000 var(--timeline-y)
    );
    /* Soften the union of the narrow intro and the wide timeline. */
    mask-image: var(--across), var(--sky), var(--copy), var(--timeline);
    mask-composite: intersect, intersect, add;
  }

  @media (max-width: 860px) {
    .focus.intro {
      /* The portrait takes the whole row above the writing. */
      mask-image:
        var(--sky),
        linear-gradient(
          transparent calc(var(--top) - 6rem),
          #000 var(--top)
        );
      mask-composite: intersect;
    }
  }

  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    .focus {
      background: rgb(233 240 248 / 0.8);
    }
  }
</style>
