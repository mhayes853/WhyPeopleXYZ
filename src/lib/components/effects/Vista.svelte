<script lang="ts">
  import { onMount } from "svelte";
  import { scrollY } from "svelte/reactivity/window";
  import overlook from "#lib/assets/overlook.webp";
  import elevator from "#lib/assets/elevator.webp";
  import { daylight, fixedDaylight } from "./daylight.ts";
  import { cloudClock, vistaCamera } from "./vista.ts";
  import { sceneTime } from "./scene-time.svelte.ts";
  import { EVERY_FRAME, onFrame, sceneClock } from "./frame-clock.ts";
  import { fit, pixelRatio } from "./canvas.ts";
  import {
    bakePlanetSurface,
    PLANET_COLOR,
    SURFACE_FRAGMENT,
  } from "./planet.ts";
  import { holdLightUntil } from "./settle.ts";
  import { PreparedStage, type PixelBox, type Pass, type Shader } from "./stage.ts";
  import { alone, enqueue } from "./startup.ts";
  import LAYER from "./shaders/layer.frag.glsl?raw";
  import BREEZE from "./shaders/vista-breeze.frag.glsl?raw";
  import LIGHT from "./shaders/vista-light.frag.glsl?raw";
  import NEEDLE from "./shaders/vista-needle.glsl?raw";
  import WIND_SCALES from "./shaders/vista-wind.glsl?raw";
  import VIEW from "./shaders/vista.frag.glsl?raw";
  import TOWER from "./shaders/vista-tower.frag.glsl?raw";
  import RINGS from "./shaders/vista-rings.frag.glsl?raw";
  import { prefersReducedMotion } from "#lib/motion.ts";

  let { pathname }: { pathname: string } = $props();

  // Only the tower and its rings are finer than the photograph, and any more
  // detail doesn't show on them.
  const MAX_PIXEL_RATIO = 1.5;
  // About as many as the photograph has.
  const VIEW_MAX_PIXELS = 1_600_000;
  // Keeps a rounding error from putting a redraw off by a whole tick.
  const CLOCK_ROUNDING = 0.01;
  const VIEW_REDRAW_SECONDS = 0.1 - CLOCK_ROUNDING;
  const OUTDATED = -Infinity;
  const WIND = 0.7;
  // Few enough for the smallest ripples, about 12 pixels long.
  const PHOTO_PIXELS_PER_BREEZE_TEXEL = 4;
  const TOWER_WIDTH_IN_SCREENS = 0.36 * 1.45;
  const RINGS_WIDTH_IN_SCREENS = 0.18;
  const RINGS_ABOVE_HORIZON = 0.075;

  let image: HTMLImageElement;
  let canvas: HTMLCanvasElement;
  let status = $state<"loading" | "ready" | "fallback">("loading");
  let intro = $state.raw<{ top: number; end: number; timeline: number }>();
  // Only the offset changes during a scroll, and nothing does once the timeline
  // fills the viewport.
  const offset = $derived(intro && Math.min(scrollY.current ?? 0, intro.timeline));
  const light = $derived(
    sceneTime.automatic ? daylight(sceneTime.now) : fixedDaylight(sceneTime.minutes),
  );
  const hasIntro = $derived(Boolean(intro && offset !== intro.timeline));

  // Shadows are lifted after blurring so dark ink stays legible even over the
  // trees at dusk. `--edge` keeps the filter surface inside the mask's outer
  // edges on a wide monitor, and the filter maps black to ~61% and white to
  // 100% so pale horizon colors aren't clipped to white.
  const focusBase = [
    "absolute inset-0 mx-auto max-w-[calc(2*var(--edge))] [--edge:calc(var(--column)+12rem)]",
    "[--across:linear-gradient(90deg,transparent_calc(50%-var(--edge)),#000_calc(50%-var(--column)),#000_calc(50%+var(--column)),transparent_calc(50%+var(--edge)))]",
    "[backdrop-filter:blur(16px)_saturate(1.35)_contrast(0.24)_brightness(1.61)]",
    "supports-[not_((backdrop-filter:blur(1px))_or_(-webkit-backdrop-filter:blur(1px)))]:bg-[rgb(233_240_248/0.8)]",
  ];
  // Even the narrower article mask is solid across narrow screens.
  const focusDefaultMask =
    "[--sky:linear-gradient(rgb(0_0_0/0.84)_20%,#000_44%)] [mask-image:var(--across),var(--sky)] mask-intersect max-[44rem]:[mask-image:var(--sky)]";
  // The name can take more detail than the body copy, so the clouds show
  // through at the top.
  const focusIntroMask = [
    "[--top:calc(var(--intro-top)-var(--offset))] [--right:calc(50%+var(--intro-end))] [--timeline-y:calc(var(--timeline-top)-var(--offset))]",
    "[--sky:linear-gradient(rgb(0_0_0/0.52)_min(var(--top),12%),rgb(0_0_0/0.84)_clamp(20%,var(--top)+11rem,31%),#000_44%)]",
    "[--copy:linear-gradient(90deg,#000_var(--right),transparent_calc(var(--right)+13rem))]",
    "[--timeline:linear-gradient(transparent_calc(var(--timeline-y)-8rem),#000_var(--timeline-y))]",
    "[mask-image:var(--across),var(--sky),var(--copy),var(--timeline)] [mask-composite:intersect,intersect,add]",
    "max-[860px]:[mask-image:var(--sky),linear-gradient(transparent_calc(var(--top)-6rem),#000_var(--top))] max-[860px]:mask-intersect",
  ];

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
    const VIEW_SHADER = PLANET_COLOR + WIND_SCALES + VIEW;
    const BREEZE_SHADER = WIND_SCALES + BREEZE;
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
    if (!reducedMotion) shaders.push(BREEZE_SHADER);
    const prepared = new PreparedStage(
      canvas,
      { alpha: false },
      { shaders, fitCanvas: () => fitCanvas() },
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
    let viewCamera: typeof camera | undefined;
    let viewDrawnAt = OUTDATED;
    let breezeDrawnAt = OUTDATED;
    let towerBox: PixelBox;
    let ringsBox: PixelBox;

    const placeCamera = () => {
      drawnScroll = reducedMotion ? 0 : window.scrollY;
      camera = vistaCamera(drawnScroll, width, height, pageHeight, mast);
    };

    const drawView = (time: number) => {
      viewDrawnAt = time;
      // Scrolling needs a frame for each new position, but the leaves can keep to
      // their usual pace.
      if (breeze && time - breezeDrawnAt >= VIEW_REDRAW_SECONDS) {
        breezeDrawnAt = time;
        breeze.render(
          Math.ceil(image.naturalWidth / PHOTO_PIXELS_PER_BREEZE_TEXEL),
          Math.ceil(image.naturalHeight / PHOTO_PIXELS_PER_BREEZE_TEXEL),
          { uTime: time },
        );
      }
      if (viewCamera !== camera) {
        viewCamera = camera;
        view.set({
          uHorizon: camera.horizon,
          uVisibleFraction: camera.visibleFraction,
          uTowerX: camera.needleX,
          uNeedleScale: camera.needleScale,
          uZoom: camera.zoom,
          uTravel: camera.travel,
        });
        const place = {
          uNeedleFoot: [
            camera.needleX * canvas.width,
            canvas.height * (1 - camera.horizon),
          ],
          uPixelsPerScreenHeight: canvas.height * camera.needleScale,
        };
        tower.set(place);
        rings.set(place);
      }
      const scale = Math.min(
        pixelRatio(),
        Math.sqrt(VIEW_MAX_PIXELS / (width * height)),
      );
      view.render(width * scale, height * scale, {
        uCloudTime: cloudTime,
        uTime: time,
      });
    };

    const draw = (viewOutdated = false) => {
      const time = seconds();
      const viewDue = time - viewDrawnAt >= VIEW_REDRAW_SECONDS;
      if (viewOutdated || viewDue || viewCamera !== camera) {
        drawView(time);
      }
      layer.draw();
      tower.draw({ blend: "over", box: towerBox });
      rings.set({ uTime: time });
      rings.draw({ blend: "over", box: ringsBox });
    };

    let drawnLight: typeof light | undefined;
    const relight = () => {
      // The clock ticks without always changing the light, and this pass is
      // expensive.
      if (drawnLight?.morning === light.morning && drawnLight.evening === light.evening) {
        return;
      }
      drawnLight = light;
      const timeOfDay = { uMorning: light.morning, uEvening: light.evening };
      lighting.render(image.naturalWidth, image.naturalHeight, timeOfDay);
      tower.set(timeOfDay);
      view.set({
        uPlanet: 0.75 - 0.07 * light.morning - 0.18 * light.evening,
      });
      draw(true);
    };
    $effect(() => {
      if (status === "ready") relight();
    });

    const fitCanvas = () => {
      const ratio = pixelRatio(MAX_PIXEL_RATIO);
      fit(canvas, width * ratio, height * ratio);
    };

    const page = document.querySelector(".page");
    const resize = () => {
      ({ width, height } = canvas.getBoundingClientRect());
      // The rings have to stay in view even when the page fills the screen.
      const box = page?.getBoundingClientRect();
      pageHeight = box?.height ?? height;
      mast = Math.max(box?.left ?? 0, RINGS_WIDTH_IN_SCREENS * height) / (2 * width);
      placeCamera();
      const top = vistaCamera(0, width, height, pageHeight, mast);
      const bottom = vistaCamera(
        pageHeight - height,
        width,
        height,
        pageHeight,
        mast,
      );
      const travel = (bottom.needleX - top.needleX) * width;
      const ratio = pixelRatio(MAX_PIXEL_RATIO);
      const fromTopToHorizon = (widthInScreens: number, horizon: number): PixelBox => ({
        x: Math.floor((mast * width - (widthInScreens * height) / 2) * ratio),
        y: 0,
        width: Math.ceil((widthInScreens * height + travel) * ratio),
        height: Math.ceil(horizon * height * ratio),
      });
      towerBox = fromTopToHorizon(TOWER_WIDTH_IN_SCREENS, top.horizon);
      ringsBox = fromTopToHorizon(
        RINGS_WIDTH_IN_SCREENS,
        top.horizon - RINGS_ABOVE_HORIZON,
      );
      if (status === "ready") {
        fitCanvas();
        draw(true);
      }
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    if (page) observer.observe(page);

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
      // Premultiplied before downsampling so fine cables keep their color.
      const structure = stage.texture({ premultiplyAlpha: true, mipmaps: true });
      structure.upload(steel);
      lighting = stage.pass(LIGHT);
      lighting.set({ uOverlook: photograph.texture });
      view.set({
        uOverlook: photograph.texture,
        uView: lighting.texture,
        uWind: reducedMotion ? 0 : WIND,
      });
      if (!reducedMotion) {
        breeze = stage.pass(BREEZE_SHADER);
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
          if (moved !== 0 || seconds() - viewDrawnAt >= VIEW_REDRAW_SECONDS) {
            // A restored position on navigation isn't a gust of wind.
            const gust = pathname === drawnPath ? moved : 0;
            drawnPath = pathname;
            cloudTime = clouds(now, gust / height);
          }
          draw();
        },
        () => (window.scrollY !== drawnScroll ? EVERY_FRAME : 1),
      );
    };
    holdLightUntil(start());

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
    class={[
      focusBase,
      pathname !== "/" ? "[--column:22rem]" : "[--column:31rem]",
      hasIntro ? focusIntroMask : focusDefaultMask,
    ]}
    style:--intro-top={intro && `${intro.top}px`}
    style:--intro-end={intro && `${intro.end}px`}
    style:--timeline-top={intro && `${intro.timeline}px`}
    style:--offset={offset !== undefined ? `${offset}px` : null}
  ></div>
</div>

<div
  class="pointer-events-none fixed inset-x-0 top-0 z-0 hidden h-12 bg-[rgb(189_200_227)] mask-[linear-gradient(#000,transparent)] ios:block"
  aria-hidden="true"
></div>
