<script lang="ts">
  import { onMount } from "svelte";
  import { clamp, mix, smooth } from "#lib/math.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import { fit, pixelRatio } from "./canvas.ts";
  import { EVERY_FRAME, onFrame, sceneClock } from "./frame-clock.ts";
  import {
    behindPortrait,
    besideArticle,
    type PlanetPlace,
  } from "./planet-place.ts";
  import { beltSprites, Planet, PLANET_SHADERS } from "./planet.ts";
  import { holdLightUntil } from "./settle.ts";
  import { SPRITE_SHADER, SpriteRenderer } from "./sprites.ts";
  import { PreparedStage, type Pass, type Shader } from "./stage.ts";
  import { Stars } from "./stars.ts";
  import { alone, enqueue } from "./startup.ts";
  import { bakeNoise, TILED_NOISE } from "./tiled-noise.ts";
  import LAYER from "./shaders/layer.frag.glsl?raw";
  import NEBULA from "./shaders/nebula.frag.glsl?raw";

  let {
    page,
    planet: planetPlace = page,
  }: {
    page: "home" | "article";
    planet?: "home" | "article" | null;
  } = $props();

  // Fixed, so each visit opens on the same sky, with the planet's largest storm
  // turning into view.
  const NEBULA_START_SECONDS = 40;
  const PLANET_START_SECONDS = 250;
  const PLANET_MAX_PIXEL_RATIO = 1.5;
  // The clouds are soft and drift only a pixel or two a second, so they don't
  // need the full resolution, or redrawing as often as the rest.
  const NEBULA_PIXEL_RATIO = 0.5;
  const NEBULA_PARALLAX = 0.06;
  // Drawn above and below the screen, for scrolling to slide the clouds into between
  // redraws.
  const NEBULA_MARGIN = 48;
  // Keeps a rounding error from putting a redraw off by a whole tick.
  const CLOCK_ROUNDING = 0.01;
  const NEBULA_REDRAW_SECONDS = 0.2 - CLOCK_ROUNDING;
  const PLANET_REDRAW_SECONDS = 0.05 - CLOCK_ROUNDING;
  const DIMMED_PLANET_REDRAW_SECONDS = 0.1 - CLOCK_ROUNDING;
  const PLANET_BRIGHTNESS_BEHIND_WRITING = 0.42;
  const PLANET_BRIGHTNESS_BESIDE_ARTICLE = 0.8;
  const NEBULA_FADE_SECONDS = 0.7;
  const PLANET_FADE_SECONDS = 1;

  const OUTDATED = -Infinity;

  const LOOKS = {
    home: { intensity: 1, density: 1, motes: 18 },
    article: { intensity: 0.6, density: 0.7, motes: 0 },
  };

  let canvas: HTMLCanvasElement;
  let onPageChange = $state<() => void>();

  $effect(() => {
    void [page, planetPlace];
    onPageChange?.();
  });

  const fitCanvas = () =>
    fit(
      canvas,
      canvas.clientWidth * pixelRatio(),
      canvas.clientHeight * pixelRatio(),
    );

  onMount(() => {
    const reducedMotion = prefersReducedMotion();
    const prepared = new PreparedStage(
      canvas,
      { alpha: true, premultipliedAlpha: true },
      { shaders: [NEBULA, TILED_NOISE, LAYER, SPRITE_SHADER], fitCanvas },
    );
    const setup = new AbortController();
    const { signal } = setup;
    const seconds = sceneClock(0, reducedMotion);

    let nebula: Pass;
    let layer: Shader;
    let renderer: SpriteRenderer;
    let stars: Stars;
    let planet: Planet | undefined;

    let width = 0;
    let height = 0;
    let scale = 1;
    let place: PlanetPlace | undefined;
    let drawnScroll = 0;
    let nebulaDrawnAt = OUTDATED;
    let planetDrawnAt = OUTDATED;
    let nebulaDrawnScroll = 0;

    let nebulaFadedIn = 0;
    let planetFadedIn = 0;
    let intensity = LOOKS[page].intensity;
    const fading = () =>
      nebulaFadedIn < 1 ||
      (planet && place && planetFadedIn < 1) ||
      intensity !== LOOKS[page].intensity;

    const fade = (elapsed: number) => {
      const step = reducedMotion ? 1 : elapsed / NEBULA_FADE_SECONDS;
      nebulaFadedIn = Math.min(1, nebulaFadedIn + step);
      if (planet && place) {
        planetFadedIn = reducedMotion
          ? 1
          : Math.min(1, planetFadedIn + elapsed / PLANET_FADE_SECONDS);
      }
      const goal = LOOKS[page].intensity;
      if (intensity !== goal) {
        intensity += clamp(goal - intensity, -step, step);
        nebulaDrawnAt = OUTDATED;
      }
    };

    const nebulaSlide = () =>
      reducedMotion ? 0 : (window.scrollY - nebulaDrawnScroll) * NEBULA_PARALLAX;

    const drawNebula = (time: number) => {
      nebulaDrawnAt = time;
      nebulaDrawnScroll = window.scrollY;
      nebula.render(
        width * NEBULA_PIXEL_RATIO,
        (height + NEBULA_MARGIN * 2) * NEBULA_PIXEL_RATIO,
        {
          uPixelRatio: NEBULA_PIXEL_RATIO,
          uTime: NEBULA_START_SECONDS + time,
          uOffset: nebulaDrawnScroll * NEBULA_PARALLAX - NEBULA_MARGIN,
          uIntensity: intensity,
        },
      );
    };

    const draw = () => {
      const time = seconds();
      // Halfway through the margin, so a fast scroll doesn't reach its edge.
      const marginRunsOut = Math.abs(nebulaSlide()) > NEBULA_MARGIN / 2;
      if (marginRunsOut || time - nebulaDrawnAt >= NEBULA_REDRAW_SECONDS) {
        drawNebula(time);
      }
      drawnScroll = window.scrollY;

      const { gl } = prepared.stage;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (planet && place) {
        const coveredByWriting =
          planetPlace === "home" ? clamp(drawnScroll / (height * 0.7)) : 0;
        const redrawSeconds =
          coveredByWriting < 1
            ? PLANET_REDRAW_SECONDS
            : DIMMED_PLANET_REDRAW_SECONDS;
        if (time - planetDrawnAt >= redrawSeconds) {
          planetDrawnAt = time;
          planet.turn(PLANET_START_SECONDS + time);
        }
        planet.draw({
          uDown: place.down,
          uAcross: place.across,
          uOpacity: smooth(planetFadedIn),
          uBrightness:
            planetPlace === "home"
              ? mix(1, PLANET_BRIGHTNESS_BEHIND_WRITING, coveredByWriting)
              : PLANET_BRIGHTNESS_BESIDE_ARTICLE,
        });
      }
      stars.draw(drawnScroll, scale);
      layer.set({ uOpacity: smooth(nebulaFadedIn) });
      layer.draw({
        blend: "under",
        box: {
          x: 0,
          y: (-NEBULA_MARGIN - nebulaSlide()) * scale,
          width: canvas.width,
          height: (height + NEBULA_MARGIN * 2) * scale,
        },
      });
    };

    const placePlanet = () => {
      const size = { width, height };
      place = undefined;
      if (planetPlace === "home") {
        const box = portrait()?.getBoundingClientRect();
        if (box) {
          const topWhenUnscrolled = box.top + window.scrollY;
          const { right, width, height } = box;
          place = behindPortrait(size, {
            top: topWhenUnscrolled,
            right,
            width,
            height,
          });
        }
      } else if (planetPlace) {
        const column = document.querySelector("article");
        place = besideArticle(
          size,
          column ? column.getBoundingClientRect().right : width / 2,
        );
      }
      if (!planet || !place) return;
      planet.place(place, width, height);
      planetDrawnAt = OUTDATED;
    };
    const portrait = () =>
      document.querySelector<HTMLElement>("[data-burst-origin]");

    const measure = () => {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        fitCanvas();
        scale = canvas.width / width;
        renderer.setPixelRatio(scale);
        stars.resize(width, height);
        nebulaDrawnAt = OUTDATED;
      }
      placePlanet();
      draw();
    };

    const compose = alone(() => {
      const { stage } = prepared;
      nebula = stage.pass(NEBULA);
      nebula.set({ uNoise: bakeNoise(stage) });
      layer = stage.shader(LAYER);
      layer.set({ uLayer: nebula.texture });
      renderer = new SpriteRenderer(stage);
      stars = new Stars(renderer);
    });

    let stop: (() => void) | undefined;
    const observer = new ResizeObserver(measure);

    let settingUpPlanet: Promise<unknown> | undefined;
    const showPage = () => {
      const { density, motes } = LOOKS[page];
      planetFadedIn = 0;
      observer.disconnect();
      observer.observe(canvas);
      const origin = planetPlace === "home" && portrait();
      if (origin) observer.observe(origin);
      if (reducedMotion) fade(0);
      measure();
      stars.fill(density, motes);
      draw();
      if (planetPlace) settingUpPlanet ??= setUpPlanet();
    };

    const setUpPlanet = async () => {
      const belt = beltSprites();
      const create = alone(() => {
        planet = new Planet(
          prepared.stage,
          renderer,
          belt,
          PLANET_MAX_PIXEL_RATIO,
        );
        if (reducedMotion) fade(0);
        measure();
      });
      const steps = [...prepared.prepare(PLANET_SHADERS, belt.paintSteps), create];
      await enqueue("visible", steps, signal);
    };

    // There's no loop to redraw the parallax when motion is reduced.
    const onScroll = () => draw();

    const start = async () => {
      const steps = [...prepared.steps, compose];
      if (!(await enqueue("visible", steps, signal)) || signal.aborted) return;
      showPage();
      onPageChange = showPage;
      if (reducedMotion) {
        window.addEventListener("scroll", onScroll, { passive: true });
      } else {
        let last = 0;
        stop = onFrame(
          (now) => {
            // Don't jump ahead after the tab has been hidden.
            const elapsed = Math.min(0.1, last ? (now - last) / 1000 : 0);
            last = now;
            stars.advance(elapsed);
            fade(elapsed);
            draw();
          },
          () =>
            stars.hasMeteor || fading() || window.scrollY !== drawnScroll
              ? EVERY_FRAME
              : 1,
        );
      }
      await settingUpPlanet;
    };
    holdLightUntil(start());

    return () => {
      setup.abort();
      stop?.();
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      prepared.dispose();
    };
  });
</script>

<!-- Sized by the largest the screen gets, so a phone's toolbar sliding away
     doesn't resize it. -->
<canvas
  bind:this={canvas}
  class="pointer-events-none fixed inset-x-0 top-0 z-0 h-lvh w-full"
  aria-hidden="true"
></canvas>
