<!--
  @component
  The sky behind the whole site by night: dark violet and blue nebulae with
  lanes of dust, slowly churning, a field of stars, and on most pages a gas
  giant circled by a belt of dust and orbiting rocks.

  On the home page the planet rises behind the portrait (the element marked
  `data-burst-origin`), placed where the portrait sits when the page is
  scrolled to the top, and dims a little once content scrolls over it so the
  text stays readable. On an article it rises from the lower right, beside the
  column of writing, and stays dim behind the writing. The home page also has
  a brighter sky, more stars, and motes of light.

  It's one WebGL canvas that stays as the visitor moves between pages. It's
  drawn from front to back, so the planet can be dimmed on its own before the
  stars and clouds are drawn behind it:
  - The planet and its rocks turn slowly, so they're redrawn 20 times a
    second, or 10 once they're dimmed behind the home page's writing.
  - The stars drift only a few pixels a second, so 20 times is enough for
    them too, except while a shooting star is crossing.
  - The clouds are soft and drift only a pixel or two a second, so they're
    kept in a texture at half the resolution and redrawn 5 times a second.
    Scrolling moves them a little: the texture extends past the screen, and
    slides between redraws.
  While the page scrolls it's drawn on every frame, from what it already has.

  It's set up through the startup queue (`startup.ts`): the stars and clouds
  first, and then the planet, which fades in once its surface is baked and its
  rocks are painted. Without WebGL the body's CSS background shows. For people
  who prefer reduced motion everything holds still.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { clamp, mix, smooth } from "#lib/math.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import { fit, pixelRatio } from "./canvas.ts";
  import { onFrame, sceneClock } from "./frame-clock.ts";
  import {
    behindPortrait,
    besideArticle,
    type PlanetPlace,
  } from "./planet-place.ts";
  import {
    createPlanet,
    paintBelt,
    PLANET_SHADERS,
    type Planet,
  } from "./planet.ts";
  import { holdUntil } from "./settle.ts";
  import { createSpriteRenderer, SPRITE_SHADER } from "./sprites.ts";
  import { PreparedStage, type Pass, type Shader } from "./stage.ts";
  import { createStars } from "./stars.ts";
  import { alone, enqueue } from "./startup.ts";
  import { bakeNoise, TILED_NOISE } from "./tiled-noise.ts";
  import LAYER from "./shaders/layer.frag.glsl?raw";
  import NEBULA from "./shaders/nebula.frag.glsl?raw";

  let {
    page,
    planet: planetPlace = page,
  }: {
    /** The kind of page it's behind. */
    page: "home" | "article";
    /** Which of them to place the planet for, or `null` to leave it out. */
    planet?: "home" | "article" | null;
  } = $props();

  // Fixed starting points, so each visit opens the same way: the sky with the
  // same character, the belt in place, and the planet's largest storm
  // turning into view.
  const NEBULA_START = 40;
  const PLANET_START = 250;
  // The planet's face is drawn at up to this many pixels per CSS pixel.
  const PLANET_SHARPNESS = 1.5;
  // The clouds are drawn at a fraction of the CSS resolution.
  const NEBULA_SCALE = 0.5;
  // The clouds move at this fraction of the page's scrolling speed, and this
  // much of them is drawn above and below the screen to slide into, in CSS
  // pixels.
  const PARALLAX = 0.06;
  const MARGIN = 48;
  // Seconds between redraws, on the 20 Hz clock, with some room for rounding.
  const ROUNDING = 0.01;
  const NEBULA_EVERY = 0.2 - ROUNDING;
  const PLANET_EVERY = 0.05 - ROUNDING;
  const DIMMED_PLANET_EVERY = 0.1 - ROUNDING;
  // How far the planet darkens once the page has scrolled most of a screen.
  const SCROLLED_BRIGHTNESS = 0.42;
  // How bright it is beside an article, which is read alongside it.
  const ARTICLE_BRIGHTNESS = 0.8;
  // How long the clouds and the planet take to fade in, in seconds.
  const NEBULA_FADE = 0.7;
  const PLANET_FADE = 1;

  const LOOKS = {
    home: { intensity: 1, density: 1, motes: 18 },
    article: { intensity: 0.6, density: 0.7, motes: 0 },
  };

  let canvas: HTMLCanvasElement;
  let changePage = $state<() => void>();

  $effect(() => {
    void [page, planetPlace];
    changePage?.();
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
      { shaders: [NEBULA, TILED_NOISE, LAYER, SPRITE_SHADER], size: fitCanvas },
    );
    const setup = new AbortController();
    const { signal } = setup;
    const seconds = sceneClock(0, reducedMotion);

    let nebula: Pass;
    let layer: Shader;
    let renderer: ReturnType<typeof createSpriteRenderer>;
    let stars: ReturnType<typeof createStars>;
    let planet: Planet | undefined;

    let width = 0;
    let height = 0;
    let scale = 1;
    let place: PlanetPlace | undefined;
    let drawnScroll = 0;
    // When the clouds and the planet were last drawn, on the scene's clock,
    // or -Infinity if they have to be drawn again.
    let nebulaAt = -Infinity;
    let planetAt = -Infinity;
    // Where the page was when the clouds were drawn.
    let nebulaScroll = 0;

    // How far each has faded in, from 0 to 1.
    let nebulaShown = 0;
    let planetShown = 0;
    let intensity = LOOKS[page].intensity;
    const fading = () =>
      nebulaShown < 1 ||
      (planet && place && planetShown < 1) ||
      intensity !== LOOKS[page].intensity;

    const fade = (elapsed: number) => {
      const step = reducedMotion ? 1 : elapsed / NEBULA_FADE;
      nebulaShown = Math.min(1, nebulaShown + step);
      if (planet && place) {
        planetShown = reducedMotion
          ? 1
          : Math.min(1, planetShown + elapsed / PLANET_FADE);
      }
      const goal = LOOKS[page].intensity;
      if (intensity !== goal) {
        intensity += clamp(goal - intensity, -step, step);
        nebulaAt = -Infinity;
      }
    };

    /** How far the clouds have slid since they were drawn, in CSS pixels. */
    const slide = () =>
      reducedMotion ? 0 : (window.scrollY - nebulaScroll) * PARALLAX;

    const drawNebula = (time: number) => {
      nebulaAt = time;
      nebulaScroll = window.scrollY;
      nebula.render(
        width * NEBULA_SCALE,
        (height + MARGIN * 2) * NEBULA_SCALE,
        {
          uScale: NEBULA_SCALE,
          uTime: NEBULA_START + time,
          uOffset: nebulaScroll * PARALLAX - MARGIN,
          uIntensity: intensity,
        },
      );
    };

    const draw = () => {
      const time = seconds();
      // Once they've slid through half their margin, the clouds are drawn
      // again, so a fast scroll doesn't reach the edge.
      if (time - nebulaAt >= NEBULA_EVERY || Math.abs(slide()) > MARGIN / 2) {
        drawNebula(time);
      }
      drawnScroll = window.scrollY;

      const { gl } = prepared.stage;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (planet && place) {
        // The home page's writing scrolls over it.
        const covered =
          planetPlace === "home" ? clamp(drawnScroll / (height * 0.7)) : 0;
        const every = covered < 1 ? PLANET_EVERY : DIMMED_PLANET_EVERY;
        if (time - planetAt >= every) {
          planetAt = time;
          planet.turn(PLANET_START + time);
        }
        planet.draw({
          uDown: place.down,
          uAcross: place.across,
          uOpacity: smooth(planetShown),
          uBrightness:
            planetPlace === "home"
              ? mix(1, SCROLLED_BRIGHTNESS, covered)
              : ARTICLE_BRIGHTNESS,
        });
      }
      stars.draw(drawnScroll, scale);
      layer.set({ uOpacity: smooth(nebulaShown) });
      layer.draw({
        blend: "under",
        box: {
          x: 0,
          y: (-MARGIN - slide()) * scale,
          width: canvas.width,
          height: (height + MARGIN * 2) * scale,
        },
      });
    };

    /** Finds where the planet goes on this page. */
    const placePlanet = () => {
      const size = { width, height };
      place = undefined;
      if (planetPlace === "home") {
        const box = portrait()?.getBoundingClientRect();
        if (box) {
          // Where it sits in the viewport with the page at the top.
          const top = box.top + window.scrollY;
          const { right, width, height } = box;
          place = behindPortrait(size, { top, right, width, height });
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
      planetAt = -Infinity;
    };
    const portrait = () =>
      document.querySelector<HTMLElement>("[data-burst-origin]");

    const measure = () => {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        fitCanvas();
        scale = canvas.width / width;
        renderer.setScale(scale);
        stars.resize(width, height);
        nebulaAt = -Infinity;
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
      renderer = createSpriteRenderer(stage);
      stars = createStars(renderer);
    });

    let stop: (() => void) | undefined;
    const observer = new ResizeObserver(measure);

    /** Follows the page, and gets the planet ready if it has one. */
    let settingUpPlanet: Promise<unknown> | undefined;
    const turnTo = () => {
      const { density, motes } = LOOKS[page];
      planetShown = 0;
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
      const belt = paintBelt();
      const create = alone(() => {
        planet = createPlanet(prepared.stage, renderer, belt, PLANET_SHARPNESS);
        if (reducedMotion) fade(0);
        measure();
      });
      const steps = [...prepared.prepare(PLANET_SHADERS, belt.steps), create];
      await enqueue("visible", steps, signal);
    };

    // With motion reduced there's no loop, so redraw for the parallax.
    const onScroll = () => draw();

    const start = async () => {
      const steps = [...prepared.steps, compose];
      if (!(await enqueue("visible", steps, signal)) || signal.aborted) return;
      turnTo();
      changePage = turnTo;
      if (reducedMotion) {
        window.addEventListener("scroll", onScroll, { passive: true });
      } else {
        let last = 0;
        stop = onFrame(
          (now) => {
            // Don't jump ahead after the tab has been hidden.
            const elapsed = Math.min(0.1, last ? (now - last) / 1000 : 0);
            last = now;
            stars.pass(elapsed);
            fade(elapsed);
            draw();
          },
          () =>
            stars.shooting || fading() || window.scrollY !== drawnScroll ? 0 : 1,
        );
      }
      await settingUpPlanet;
    };
    holdUntil(start());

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
