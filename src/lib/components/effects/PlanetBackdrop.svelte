<!--
  @component
  A slowly turning gas giant in the night sky, circled by a belt of dust
  and orbiting rocks that stretches back across the page.

  The planet stays fixed in the viewport while the page, the nebula and the
  stars scroll past it. On the home page it rises behind the portrait (the
  element marked `data-burst-origin`), placed where the portrait sits when
  the page is scrolled to the top, and dims a little once content scrolls
  over it so the text stays readable. On an article it rises from the lower
  right, beside the column of writing, and stays dim behind the writing.
  It's placed on mount and whenever the layout changes. It is drawn with
  WebGL; without it, only the site's nebula and stars show. Both turn slowly
  enough that they redraw 20 times a second, or 10 while dimmed behind the
  home page's writing. They're set up through the
  startup queue (`startup.ts`), the planet's shaders and the rocks' sprites
  side by side, and fade in once both are ready.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { onFrame, sceneClock } from "./frame-clock.ts";
  import { fit } from "./canvas.ts";
  import {
    createAsteroidBelt,
    preparePlanet,
    type PlanetGeometry,
    type PlanetRenderer,
  } from "./planet.ts";
  import { enqueue } from "./startup.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";

  let { layout = "home" }: { layout?: "home" | "article" } = $props();

  // A fixed starting point, so each visit opens the same way: the belt in
  // place and the planet's largest storm turning into view.
  const START = 250;
  // The planet is drawn at up to this many device pixels per CSS pixel.
  const PLANET_MAX_SCALE = 1.5;
  // How far the planet darkens once the page has scrolled most of a screen.
  const SCROLLED_BRIGHTNESS = 0.42;
  // How many ticks of the 20 Hz clock pass between redraws once it's as dim
  // as it gets. In that time the planet's face turns by about a pixel, and
  // the rocks drift by less than half of one.
  const SCROLLED_CADENCE = 2;
  // How bright it is beside an article, which is read alongside it.
  const ARTICLE_BRIGHTNESS = 0.8;

  let backdrop: HTMLDivElement;
  let scene: HTMLDivElement;
  let planetCanvas: HTMLCanvasElement;
  let rockCanvas: HTMLCanvasElement;
  let ready = $state(false);
  // A long, gentle falloff toward the bottom of the screen, so the content
  // below the hero reads clearly without the planet looking cut off.
  let fadeStart = $state("50%");
  let fadeEnd = $state("100%");
  let fadeFloor = $state(1);
  // Where the scene dims behind the text column, and how far.
  let sideStart = $state("0px");
  let sideEnd = $state("0px");
  let sideFloor = $state(0.28);

  onMount(() => {
    const target =
      layout === "home"
        ? document.querySelector<HTMLElement>("[data-burst-origin]")
        : null;
    const belt = createAsteroidBelt(rockCanvas);
    if ((layout === "home" && !target) || !belt) return;
    // Sized before its context is created; see `fit`.
    const box = backdrop.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, PLANET_MAX_SCALE);
    fit(planetCanvas, box.width * scale, box.height * scale);
    const prepared = preparePlanet(planetCanvas);
    const setup = new AbortController();
    let stop = () => {};
    Promise.all([
      enqueue("visible", prepared.steps, setup.signal),
      enqueue("visible", belt.steps, setup.signal),
    ]).then(([planetReady, beltReady]) => {
      if (planetReady && beltReady) {
        stop = start(target, prepared.renderer!, belt);
      }
    });
    return () => {
      setup.abort();
      stop();
      prepared.dispose();
    };
  });

  /** Places the scene and sets it turning. Returns a function to stop it. */
  const start = (
    target: HTMLElement | null,
    planet: PlanetRenderer,
    belt: NonNullable<ReturnType<typeof createAsteroidBelt>>,
  ) => {
    const reducedMotion = prefersReducedMotion();
    const seconds = sceneClock(START, reducedMotion);
    let geometry: PlanetGeometry = { x: 0, y: 0, radius: 1 };
    let width = 0;
    let height = 0;
    let planetScale = 1;
    let rockScale = 1;

    const renderAll = () => {
      const t = seconds();
      planet.render(geometry, planetScale, t);
      belt.draw(geometry, width, height, rockScale, t);
    };

    /** Beside the column of writing, low on the right. */
    const placeBesideArticle = (outer: DOMRect) => {
      // Moving between articles swaps the element, so it's found each time.
      const column = document.querySelector("article")?.getBoundingClientRect();
      const columnRight = column ? column.right : outer.width / 2;
      if (outer.width > 860) {
        const radius = outer.height * 0.62;
        geometry = {
          x: Math.max(columnRight + radius * 0.75, outer.width - radius * 0.32),
          y: outer.height * 0.92,
          radius,
        };
        sideStart = `${columnRight - 40}px`;
        sideEnd = `${columnRight + 140}px`;
        sideFloor = 0.22;
      } else {
        // Behind the writing, so just a dim crescent in the corner.
        const radius = outer.width * 0.55;
        geometry = {
          x: outer.width * 0.92,
          y: outer.height * 0.95,
          radius,
        };
        sideStart = sideEnd = `${outer.width}px`;
        sideFloor = 0.3;
      }
      fadeStart = "0px";
      fadeEnd = "100%";
      fadeFloor = 1;
    };

    /** Rising behind the portrait. */
    const placeBehindPortrait = (outer: DOMRect, target: HTMLElement) => {
      const portrait = target.getBoundingClientRect();
      // Where the portrait sits in the viewport with the page at the top.
      const top = portrait.top + window.scrollY;
      const bottom = portrait.bottom + window.scrollY;
      const right = portrait.right;

      if (outer.width > 860) {
        // A giant beside the text column, rising behind the portrait.
        geometry = {
          x: right + portrait.width * 0.02,
          y: top + portrait.height * 0.82,
          radius: portrait.height * 1.02,
        };
        fadeStart = `${bottom - portrait.height * 0.1}px`;
        fadeEnd = `${Math.max(bottom + portrait.height * 0.6, outer.height)}px`;
        fadeFloor = 0.5;
        // The belt recedes behind the text, so it stays easy to read.
        const limb = geometry.x - geometry.radius;
        sideStart = `${limb - 200}px`;
        sideEnd = `${limb + 70}px`;
        sideFloor = 0.28;
      } else {
        // Stacked: the planet frames the portrait from behind, its top just
        // clearing the header.
        geometry = {
          x: right - portrait.width * 0.25,
          y: top + portrait.height * 0.72,
          radius: portrait.height * 0.88,
        };
        fadeStart = `${bottom - portrait.height * 0.15}px`;
        fadeEnd = `${bottom + portrait.height * 0.6}px`;
        fadeFloor = 0.3;
        sideStart = sideEnd = "0px";
      }
    };

    const measure = () => {
      const outer = backdrop.getBoundingClientRect();
      if (target) placeBehindPortrait(outer, target);
      else placeBesideArticle(outer);

      if (outer.width !== width || outer.height !== height) {
        width = outer.width;
        height = outer.height;
        const dpr = window.devicePixelRatio || 1;
        planetScale = Math.min(dpr, PLANET_MAX_SCALE);
        // On phones keep the full-screen sprite layer at the same scale
        // as the planet. The soft rocks don't need a denser backing store.
        rockScale = width <= 860 ? planetScale : Math.min(dpr, 2);
        fit(planetCanvas, width * planetScale, height * planetScale);
        rockCanvas.width = Math.round(width * rockScale);
        rockCanvas.height = Math.round(height * rockScale);
        belt.layout(width);
      }
      renderAll();
      ready = true;
    };

    // Darken the planet as the content below the hero scrolls over it. It
    // stays opaque, so stars don't show through it.
    let cadence = 1;
    const onScroll = () => {
      const progress = Math.min(1, window.scrollY / (window.innerHeight * 0.7));
      cadence = progress < 1 ? 1 : SCROLLED_CADENCE;
      const brightness = 1 - (1 - SCROLLED_BRIGHTNESS) * progress;
      scene.style.filter = brightness < 1 ? `brightness(${brightness})` : "";
    };

    measure();
    const stop = reducedMotion ? undefined : onFrame(renderAll, () => cadence);

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(backdrop);
    if (target) {
      resizeObserver.observe(target);
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    } else {
      scene.style.filter = `brightness(${ARTICLE_BRIGHTNESS})`;
    }

    return () => {
      stop?.();
      resizeObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  };
</script>

<div
  bind:this={backdrop}
  class="backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden transition-opacity duration-1000"
  class:opacity-0={!ready}
  style:--fade-start={fadeStart}
  style:--fade-end={fadeEnd}
  style:--fade-floor={fadeFloor}
  style:--side-start={sideStart}
  style:--side-end={sideEnd}
  style:--side-floor={sideFloor}
  aria-hidden="true"
>
  <div bind:this={scene} class="absolute inset-0">
    <canvas bind:this={planetCanvas} class="absolute inset-0 size-full"></canvas>
    <canvas bind:this={rockCanvas} class="absolute inset-0 size-full"></canvas>
  </div>
</div>

<style>
  .backdrop {
    /* Dim the scene gently below the portrait, and behind the text column. */
    mask-image:
      linear-gradient(
        180deg,
        #000 var(--fade-start),
        rgb(0 0 0 / var(--fade-floor)) var(--fade-end)
      ),
      linear-gradient(
        90deg,
        rgb(0 0 0 / var(--side-floor)) var(--side-start),
        #000 var(--side-end)
      );
    mask-composite: intersect;
  }
</style>
