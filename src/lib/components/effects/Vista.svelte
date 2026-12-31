<!--
  @component
  One view over the bay throughout the day. The lighting pass works in
  the original image's coordinates so that fog and light stay put as the
  view is cropped. The clouds, planet and breeze follow, with the wind
  worked out in a small texture first.

  It's one WebGL canvas. The view changes slowly and its photograph only has
  so much detail, so it's kept in a texture of its own and drawn again 10
  times a second. The tower and its rings are finer, and the rings faster,
  so they're drawn over it, at the screen's resolution, 20 times a second.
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
  import { fit, pixelRatio } from "./canvas.ts";
  import {
    bakePlanetSurface,
    PLANET_COLOR,
    SURFACE_FRAGMENT,
  } from "./planet.ts";
  import { holdUntil } from "./settle.ts";
  import { PreparedStage, type Box, type Pass, type Shader } from "./stage.ts";
  import { alone, enqueue } from "./startup.ts";
  import LAYER from "./shaders/layer.frag.glsl?raw";
  import BREEZE from "./shaders/vista-breeze.frag.glsl?raw";
  import LIGHT from "./shaders/vista-light.frag.glsl?raw";
  import NEEDLE from "./shaders/vista-needle.glsl?raw";
  import VIEW from "./shaders/vista.frag.glsl?raw";
  import TOWER from "./shaders/vista-tower.frag.glsl?raw";
  import RINGS from "./shaders/vista-rings.frag.glsl?raw";
  import { prefersReducedMotion } from "#lib/motion.ts";

  let { pathname }: { pathname: string } = $props();

  // Canvas pixels per CSS pixel, at most. The tower and its rings are the
  // only things with finer detail than the photograph, and any more doesn't
  // show on them.
  const SHARPEST = 1.5;
  // The most pixels the view is drawn with: about as many as the photograph
  // has. A large monitor scales them up.
  const VIEW_PIXELS = 1_600_000;
  // How often the view is drawn again while it stands still, in seconds. It's
  // every other tick of the 20 Hz clock, with some room for rounding.
  const VIEW_EVERY = 0.1 - 0.01;
  const WIND = 0.7;
  // Pixels of the photograph to each texel of wind, few enough for the
  // smallest ripples, about 12 pixels long.
  const BREEZE_TEXEL = 4;
  // How wide the tower's picture is, in screen heights, and its rings.
  const TOWER_WIDTH = 0.36 * 1.45;
  const RINGS_WIDTH = 0.18;
  const RINGS_ABOVE_HORIZON = 0.075;

  let image: HTMLImageElement;
  let canvas: HTMLCanvasElement;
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
    const VIEW_SHADER = PLANET_COLOR + VIEW;
    const TOWER_SHADER = NEEDLE + TOWER;
    const RINGS_SHADER = NEEDLE + RINGS;
    const shaders = [
      VIEW_SHADER,
      LIGHT,
      SURFACE_FRAGMENT,
      TOWER_SHADER,
      RINGS_SHADER,
      LAYER,
    ];
    // With zero wind the view never looks up the breeze.
    if (!reducedMotion) shaders.push(BREEZE);
    const prepared = new PreparedStage(
      canvas,
      { alpha: false },
      { shaders, size: () => fitCanvas() },
    );
    let lighting: Pass;
    let breeze: Pass | undefined;
    let view: Pass;
    let layer: Shader;
    let tower: Shader;
    let rings: Shader;

    const clouds = cloudClock();
    let cloudTime = 0;
    let drawnScroll = 0;
    let drawnPath = pathname;
    let width = 1;
    let height = 1;
    let pageHeight = 1;
    let mast = 0;
    let camera: ReturnType<typeof vistaCamera>;
    // What the view was last drawn from, and when.
    let viewCamera: typeof camera | undefined;
    let viewedAt = -Infinity;
    let blownAt = -Infinity;
    // The parts of the canvas that have the tower and the rings in them.
    let towerBox: Box;
    let ringsBox: Box;

    const placeCamera = () => {
      drawnScroll = reducedMotion ? 0 : window.scrollY;
      camera = vistaCamera(drawnScroll, width, height, pageHeight, mast);
    };

    const drawView = (time: number) => {
      viewedAt = time;
      // Scrolling needs a frame for each new position. The leaves can
      // still move at their usual ten frames a second.
      if (breeze && time - blownAt >= VIEW_EVERY) {
        blownAt = time;
        breeze.render(
          Math.ceil(image.naturalWidth / BREEZE_TEXEL),
          Math.ceil(image.naturalHeight / BREEZE_TEXEL),
          { uTime: time },
        );
      }
      // The camera changes only on scroll or resize.
      if (viewCamera !== camera) {
        viewCamera = camera;
        view.set({
          uHorizon: camera.horizon,
          uCrop: camera.crop,
          uTowerX: camera.needleX,
          uNeedleScale: camera.needleScale,
          uZoom: camera.zoom,
          uTravel: camera.travel,
        });
        const place = {
          uFoot: [
            camera.needleX * canvas.width,
            canvas.height * (1 - camera.horizon),
          ],
          uHeight: canvas.height * camera.needleScale,
        };
        tower.set(place);
        rings.set(place);
      }
      const scale = Math.min(
        pixelRatio(),
        Math.sqrt(VIEW_PIXELS / (width * height)),
      );
      view.render(width * scale, height * scale, {
        uCloudTime: cloudTime,
        uTime: time,
      });
    };

    /** Draws the scene, and first the view if it's due or `stale`. */
    const draw = (stale = false) => {
      const time = seconds();
      if (stale || viewCamera !== camera || time - viewedAt >= VIEW_EVERY) {
        drawView(time);
      }
      layer.draw();
      tower.draw({ blend: "over", box: towerBox });
      rings.set({ uTime: time });
      rings.draw({ blend: "over", box: ringsBox });
    };

    // The slider and clock change the lighting independently of motion.
    // Skip the expensive pass when the clock holds the same lighting.
    let painted: typeof light | undefined;
    const relight = () => {
      if (painted?.morning === light.morning && painted.evening === light.evening) {
        return;
      }
      painted = light;
      const uLight = [light.morning, light.evening];
      lighting.render(image.naturalWidth, image.naturalHeight, { uLight });
      tower.set({ uLight });
      view.set({
        uPlanet: 0.75 - 0.07 * light.morning - 0.18 * light.evening,
      });
      draw(true);
    };
    $effect(() => {
      if (status === "ready") relight();
    });

    const fitCanvas = () =>
      fit(canvas, width * pixelRatio(SHARPEST), height * pixelRatio(SHARPEST));

    const page = document.querySelector(".page");
    const resize = () => {
      ({ width, height } = canvas.getBoundingClientRect());
      // Use the same left margin on every page. Keep the rings in view
      // even when the page fills the screen.
      const box = page?.getBoundingClientRect();
      pageHeight = box?.height ?? height;
      mast = Math.max(box?.left ?? 0, RINGS_WIDTH * height) / (2 * width);
      placeCamera();
      // Make room for the rings through the whole trip. The leftmost
      // ring is at the top of the page, the rightmost at the bottom.
      const top = vistaCamera(0, width, height, pageHeight, mast);
      const bottom = vistaCamera(
        pageHeight - height,
        width,
        height,
        pageHeight,
        mast,
      );
      const travel = (bottom.needleX - top.needleX) * width;
      const ratio = pixelRatio(SHARPEST);
      const above = (across: number, horizon: number): Box => ({
        x: Math.floor((mast * width - (across * height) / 2) * ratio),
        y: 0,
        width: Math.ceil((across * height + travel) * ratio),
        height: Math.ceil(horizon * height * ratio),
      });
      towerBox = above(TOWER_WIDTH, top.horizon);
      ringsBox = above(RINGS_WIDTH, top.horizon - RINGS_ABOVE_HORIZON);
      if (status === "ready") {
        fitCanvas();
        draw(true);
      }
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    if (page) observer.observe(page);

    // Decode alongside shader compilation. The image itself remains the
    // fallback if the browser can't draw the WebGL scene.
    const steel = new Image();
    steel.src = elevator;
    const decode = Promise.all([image.decode(), steel.decode()]).then(
      () => true,
      () => false,
    );
    const bakePlanet = alone(() => {
      view = prepared.stage.pass(VIEW_SHADER);
      view.set(bakePlanetSurface(prepared.stage, 512));
    });
    const compose = alone(() => {
      const { stage } = prepared;
      const photograph = stage.texture();
      photograph.upload(image);
      // Premultiply before downsampling so fine cables keep their color.
      const structure = stage.texture({ premultiply: true, mipmaps: true });
      structure.upload(steel);
      lighting = stage.pass(LIGHT);
      lighting.set({ uOverlook: photograph.texture });
      view.set({
        uOverlook: photograph.texture,
        uView: lighting.texture,
        uWind: reducedMotion ? 0 : WIND,
      });
      if (!reducedMotion) {
        breeze = stage.pass(BREEZE);
        view.set({ uBreeze: breeze.texture });
      }
      layer = stage.shader(LAYER);
      layer.set({ uLayer: view.texture, uOpacity: 1 });
      tower = stage.shader(TOWER_SHADER);
      tower.set({ uElevator: structure.texture });
      rings = stage.shader(RINGS_SHADER);
      // The window may have changed since the canvas was sized.
      fitCanvas();
      relight();
    });

    let stop: (() => void) | undefined;
    const start = async () => {
      const opened = enqueue(
        "visible",
        [...prepared.steps, bakePlanet],
        signal,
      );
      const canDraw = (await opened) && (await decode) && !signal.aborted;
      const drawn = canDraw && (await enqueue("visible", [compose], signal));
      if (signal.aborted) return;
      status = drawn ? "ready" : "fallback";
      if (!drawn || reducedMotion) return;
      stop = onFrame(
        (now) => {
          const moved = window.scrollY - drawnScroll;
          if (moved !== 0) placeCamera();
          if (moved !== 0 || seconds() - viewedAt >= VIEW_EVERY) {
            // A restored position on navigation isn't a gust of wind.
            const gust = pathname === drawnPath ? moved : 0;
            drawnPath = pathname;
            cloudTime = clouds(now, gust / height);
          }
          draw();
        },
        () => (window.scrollY !== drawnScroll ? 0 : 1),
      );
    };
    holdUntil(start());

    return () => {
      setup.abort();
      observer.disconnect();
      stop?.();
      prepared.dispose();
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
