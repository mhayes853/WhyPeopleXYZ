<!--
  @component
  The scene behind the home page: a slowly turning gas giant rising behind
  the portrait, circled by a belt of dust and orbiting rocks that stretches
  back across the page.

  The planet stays fixed in the viewport while the page, the nebula and the
  stars scroll past it, dimming a little once content scrolls over it so the
  text stays readable. It is placed where the element marked
  `data-burst-origin` (the portrait) sits when the page is scrolled to the
  top, measured on mount and whenever the layout changes. It is drawn with
  WebGL; without it, only the site's nebula and stars show. Both turn slowly
  enough that they redraw 20 times a second. They're set up through the
  startup queue (`startup.ts`), the planet's shaders and the rocks' sprites
  side by side, and fade in once both are ready.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { onFrame } from "#lib/components/effects/frame-clock.ts";
  import { fit } from "#lib/components/effects/gl.ts";
  import {
    createAsteroidBelt,
    preparePlanet,
    type PlanetGeometry,
    type PlanetRenderer,
  } from "#lib/components/effects/planet.ts";
  import { enqueue } from "#lib/components/effects/startup.ts";

  // A fixed starting point, so each visit opens the same way: the belt in
  // place and the planet's largest storm turning into view.
  const START = 250;
  // The planet is drawn at up to this many device pixels per CSS pixel.
  const PLANET_MAX_SCALE = 1.5;
  // How far the planet darkens once the page has scrolled most of a screen.
  const SCROLLED_BRIGHTNESS = 0.42;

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
  // Where the scene dims behind the text column, on wide screens.
  let sideStart = $state("0px");
  let sideEnd = $state("0px");

  onMount(() => {
    const target = document.querySelector<HTMLElement>("[data-burst-origin]");
    const belt = createAsteroidBelt(rockCanvas);
    if (!target || !belt) return;
    // Sized before its context is created; see `fit`.
    const box = backdrop.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, PLANET_MAX_SCALE);
    fit(
      planetCanvas,
      Math.round(box.width * scale),
      Math.round(box.height * scale),
    );
    const prepared = preparePlanet(planetCanvas);
    const setup = new AbortController();
    let stop = () => {};
    Promise.all([
      enqueue("visible", prepared.steps, setup.signal),
      enqueue("visible", belt.steps, setup.signal),
    ]).then(([planetReady, beltReady]) => {
      if (setup.signal.aborted) return;
      if (planetReady && beltReady && prepared.renderer) {
        stop = start(target, prepared.renderer, belt);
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
    target: HTMLElement,
    planet: PlanetRenderer,
    belt: NonNullable<ReturnType<typeof createAsteroidBelt>>,
  ) => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const epoch = performance.now() / 1000;
    let geometry: PlanetGeometry = { x: 0, y: 0, radius: 1 };
    let width = 0;
    let height = 0;
    let planetScale = 1;
    let rockScale = 1;

    const seconds = () =>
      START + (reducedMotion ? 0 : performance.now() / 1000 - epoch);

    const renderAll = () => {
      const t = seconds();
      planet.render(geometry, planetScale, t);
      belt.draw(geometry, width, height, rockScale, t);
    };

    const measure = () => {
      const outer = backdrop.getBoundingClientRect();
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

      if (outer.width !== width || outer.height !== height) {
        width = outer.width;
        height = outer.height;
        const dpr = window.devicePixelRatio || 1;
        planetScale = Math.min(dpr, PLANET_MAX_SCALE);
        rockScale = Math.min(dpr, 2);
        fit(
          planetCanvas,
          Math.round(width * planetScale),
          Math.round(height * planetScale),
        );
        rockCanvas.width = Math.round(width * rockScale);
        rockCanvas.height = Math.round(height * rockScale);
        belt.layout(width);
      }
      renderAll();
      ready = true;
    };

    // Darken the planet as the content below the hero scrolls over it. It
    // stays opaque, so stars don't show through it.
    const onScroll = () => {
      const progress = Math.min(1, window.scrollY / (window.innerHeight * 0.7));
      const brightness = 1 - (1 - SCROLLED_BRIGHTNESS) * progress;
      scene.style.filter = brightness < 1 ? `brightness(${brightness})` : "";
    };

    measure();
    onScroll();
    const stop = reducedMotion ? undefined : onFrame(renderAll, 1);

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(backdrop);
    resizeObserver.observe(target);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      stop?.();
      resizeObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  };
</script>

<div
  bind:this={backdrop}
  class="backdrop pointer-events-none fixed inset-0 z-0 overflow-hidden transition-opacity duration-1000"
  class:opacity-0={!ready}
  style:--fade-start={fadeStart}
  style:--fade-end={fadeEnd}
  style:--fade-floor={fadeFloor}
  style:--side-start={sideStart}
  style:--side-end={sideEnd}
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
        rgb(0 0 0 / 0.28) var(--side-start),
        #000 var(--side-end)
      );
    mask-composite: intersect;
  }
</style>
