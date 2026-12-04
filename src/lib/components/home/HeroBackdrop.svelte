<!--
  @component
  The scene behind the top of the home page: a banded gas giant rising behind
  the portrait, circled by a belt of dust and slowly orbiting rocks that
  stretches back across the page.

  The planet is placed relative to the element marked `data-burst-origin`
  (the portrait), measured on mount and whenever the layout changes. It is
  drawn with WebGL; without it, only the site's nebula and stars show.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import {
    createAsteroidBelt,
    createPlanetRenderer,
    type PlanetGeometry,
  } from "#lib/components/effects/planet.ts";

  const PLANET_INTERVAL = 1000 / 15;
  const ROCK_INTERVAL = 1000 / 30;
  // A fixed starting point, so the belt starts in the same place each visit.
  const START = 600;

  let backdrop: HTMLDivElement;
  let planetCanvas: HTMLCanvasElement;
  let rockCanvas: HTMLCanvasElement;
  let ready = $state(false);
  // Where the scene fades out, above the content below the hero.
  let fadeStart = $state("50%");
  let fadeEnd = $state("100%");
  // Where the scene dims behind the text column, on wide screens.
  let sideStart = $state("0px");
  let sideEnd = $state("0px");

  onMount(() => {
    const target = document.querySelector<HTMLElement>("[data-burst-origin]");
    const planet = createPlanetRenderer(planetCanvas);
    const belt = createAsteroidBelt(rockCanvas);
    if (!target || !planet || !belt) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const epoch = performance.now() / 1000;
    let geometry: PlanetGeometry = { x: 0, y: 0, radius: 1 };
    let width = 0;
    let height = 0;
    let planetScale = 1;
    let rockScale = 1;
    let frame = 0;
    let lastPlanet = 0;
    let lastRocks = 0;
    let onScreen = true;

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
      const top = portrait.top - outer.top;
      const bottom = portrait.bottom - outer.top;
      const right = portrait.right - outer.left;

      if (outer.width > 860) {
        // A giant beside the text column, rising behind the portrait.
        geometry = {
          x: right + portrait.width * 0.02,
          y: top + portrait.height * 0.82,
          radius: portrait.height * 1.02,
        };
        fadeStart = `${bottom}px`;
        fadeEnd = `${bottom + portrait.height * 0.35}px`;
        // The belt recedes behind the text, so it stays easy to read.
        const limb = geometry.x - geometry.radius;
        sideStart = `${limb - 240}px`;
        sideEnd = `${limb}px`;
      } else {
        // Stacked: the planet frames the portrait from behind, its top just
        // clearing the header.
        geometry = {
          x: right - portrait.width * 0.25,
          y: top + portrait.height * 0.72,
          radius: portrait.height * 0.88,
        };
        fadeStart = `${bottom - portrait.height * 0.05}px`;
        fadeEnd = `${bottom + 70}px`;
        sideStart = sideEnd = "0px";
      }

      if (outer.width !== width || outer.height !== height) {
        width = outer.width;
        height = outer.height;
        const dpr = window.devicePixelRatio || 1;
        planetScale = Math.min(dpr, 1.5);
        rockScale = Math.min(dpr, 2);
        planetCanvas.width = Math.round(width * planetScale);
        planetCanvas.height = Math.round(height * planetScale);
        rockCanvas.width = Math.round(width * rockScale);
        rockCanvas.height = Math.round(height * rockScale);
        belt.layout(width);
      }
      renderAll();
      ready = true;
    };

    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      const t = seconds();
      if (time - lastRocks >= ROCK_INTERVAL) {
        lastRocks = time;
        belt.draw(geometry, width, height, rockScale, t);
      }
      if (time - lastPlanet >= PLANET_INTERVAL) {
        lastPlanet = time;
        planet.render(geometry, planetScale, t);
      }
    };

    const start = () => {
      if (reducedMotion || frame || document.hidden || !onScreen) return;
      frame = requestAnimationFrame(tick);
    };

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    measure();
    start();

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(backdrop);
    resizeObserver.observe(target);

    // Rest while the hero is scrolled out of view or the tab is hidden.
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) start();
      else stop();
    });
    intersectionObserver.observe(backdrop);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      planet.dispose();
    };
  });
</script>

<div
  bind:this={backdrop}
  class="backdrop pointer-events-none absolute top-0 left-1/2 z-0 h-[60rem] w-screen -translate-x-1/2 overflow-hidden transition-opacity duration-1000 max-[860px]:h-[72rem]"
  class:opacity-0={!ready}
  style:--fade-start={fadeStart}
  style:--fade-end={fadeEnd}
  style:--side-start={sideStart}
  style:--side-end={sideEnd}
  aria-hidden="true"
>
  <canvas bind:this={planetCanvas} class="absolute inset-0 size-full"></canvas>
  <canvas bind:this={rockCanvas} class="absolute inset-0 size-full"></canvas>
</div>

<style>
  .backdrop {
    /* Fade the scene out before the content below the hero. */
    mask-image:
      linear-gradient(180deg, #000 var(--fade-start), transparent var(--fade-end)),
      linear-gradient(
        90deg,
        rgb(0 0 0 / 0.28) var(--side-start),
        #000 var(--side-end)
      );
    mask-composite: intersect;
  }
</style>
