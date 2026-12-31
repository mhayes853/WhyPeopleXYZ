<script lang="ts">
  import { onMount } from "svelte";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import { whileOnScreen } from "#lib/on-screen.ts";
  import CrystalLogo from "./CrystalLogo.svelte";
  import { fit, pixelRatio } from "./effects/canvas.ts";
  import { EVERY_FRAME, onFrame } from "./effects/frame-clock.ts";
  import { seededRandom } from "./effects/random.ts";
  import { RockSprites, type Lighting } from "./effects/rocks.ts";
  import {
    glowPainter,
    smallestSizeAtLeast,
    SPRITE_SHADER,
    SpriteRenderer,
    SpriteSheet,
    type Sprite,
  } from "./effects/sprites.ts";
  import { PreparedStage, type Stage } from "./effects/stage.ts";
  import { alone, enqueue, hurry } from "./effects/startup.ts";
  import { bakeNoise, TILED_NOISE } from "./effects/tiled-noise.ts";
  import LAYER from "./effects/shaders/layer.frag.glsl?raw";
  import SMOKE from "./effects/shaders/crystal-smoke.frag.glsl?raw";

  let { class: className = "" }: { class?: string } = $props();

  // Matches the still crystal's `h-[54%]`.
  const CRYSTAL_HEIGHT = 0.54;
  // The smoke is soft, so the full resolution wouldn't show.
  const SMOKE_PIXEL_RATIO = 0.5;
  const SMOKE_START_SECONDS = 30;
  const ROCK_COUNT = 26;
  const ROCK_SPRITES = 10;
  const MOTE_COUNT = 16;
  const SPRITE_SIZE = 96;
  // The stars twinkle too slowly to need placing on every frame.
  const TWINKLE_SECONDS = 0.1;
  const FLOAT_PERIOD_SECONDS = 7;
  const FLOAT_RISE = 0.015;
  const FLOAT_TILT_RADIANS = (1 * Math.PI) / 180;
  // Matches the backdrop's transition.
  const FADE_MS = 700;
  // Matches the drop shadows on the still crystal.
  const GLOWS = [
    { blur: 56, alpha: 0.3 },
    { blur: 20, alpha: 0.6 },
  ];

  const CRYSTAL_LIGHT: Lighting = {
    towardLight: [0.86, 0.12, 0.5],
    linearColor: [2.4, 1.35, 0.7],
    linearAmbient: [0.1, 0.06, 0.14],
  };

  const OUTDATED = -Infinity;

  let scene: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let backdrop: HTMLDivElement;
  let crystal: HTMLDivElement;
  let showFallback = $state(false);
  let revealed = $state(false);
  let canvasHasCrystal = $state(false);

  type Rock = {
    orbitRadius: number;
    angle: number;
    radiansPerSecond: number;
    lift: number;
    size: number;
    sprite: Sprite;
  };

  type Star = { x: number; y: number; radius: number; alpha: number; twinkle: number };

  type SceneSprites = {
    sheet: SpriteSheet;
    rocks: Sprite[];
    mote: Sprite;
    star: Sprite;
  };

  const fitCanvas = () =>
    fit(
      canvas,
      scene.clientWidth * pixelRatio(),
      scene.clientHeight * pixelRatio(),
    );

  onMount(() => {
    const sheet = new SpriteSheet(ROCK_SPRITES + 2, SPRITE_SIZE);
    const mote = sheet.add(
      glowPainter(SPRITE_SIZE, [
        [0, "rgb(255 226 150 / 0.95)"],
        [0.35, "rgb(255 186 90 / 0.5)"],
        [1, "rgb(255 150 60 / 0)"],
      ]),
    );
    const star = sheet.add(
      glowPainter(SPRITE_SIZE, [
        [0.95, "#fff"],
        [1, "rgb(255 255 255 / 0)"],
      ]),
    );
    const rocks = new RockSprites(
      sheet,
      ROCK_SPRITES,
      SPRITE_SIZE,
      4001,
      CRYSTAL_LIGHT,
    );

    const prepared = new PreparedStage(
      canvas,
      { alpha: false },
      {
        shaders: [SMOKE, TILED_NOISE, LAYER, SPRITE_SHADER],
        fitCanvas,
        meanwhile: rocks.paintSteps,
      },
    );
    let stop = () => {};
    const start = alone(() => {
      stop = startScene(prepared.stage, {
        sheet,
        rocks: rocks.sprites,
        mote,
        star,
      });
    });
    const setup = new AbortController();
    const done = enqueue("hidden", [...prepared.steps, start], setup.signal);
    const stopHurrying = whileOnScreen(scene, () => hurry(done));
    done.then((drawn) => {
      stopHurrying();
      if (drawn || setup.signal.aborted) return;
      showFallback = true;
      revealed = true;
    });
    return () => {
      setup.abort();
      stopHurrying();
      stop();
      prepared.dispose();
    };
  });

  const startScene = (stage: Stage, sprites: SceneSprites) => {
    const reducedMotion = prefersReducedMotion();
    const smoke = stage.pass(SMOKE);
    smoke.set({ uNoise: bakeNoise(stage) });
    const layer = stage.shader(LAYER);
    layer.set({ uLayer: smoke.texture, uOpacity: 1 });
    const renderer = new SpriteRenderer(stage);
    const sheet = renderer.load();
    sheet.upload(sprites.sheet.canvas);
    const starBatch = sheet.batch(200);
    const motesAndRocks = sheet.batch(MOTE_COUNT + ROCK_COUNT);
    const crystalSheet = renderer.load();
    const crystalBatch = crystalSheet.batch(1);

    const rand = seededRandom(17);
    const rocks: Rock[] = Array.from({ length: ROCK_COUNT }, () => {
      const orbitRadius = 0.4 + rand() * 0.58;
      const isSmall = rand() < 0.65;
      return {
        orbitRadius,
        angle: rand() * Math.PI * 2,
        radiansPerSecond: 0.035 * Math.pow(0.4 / orbitRadius, 1.5),
        lift: (rand() - 0.5) * 0.6 * orbitRadius,
        size: isSmall ? 0.06 + rand() * 0.05 : 0.11 + rand() * 0.09,
        sprite: sprites.rocks[Math.floor(rand() * ROCK_SPRITES)],
      };
    });

    let width = 0;
    let height = 0;
    let dpr = 1;
    let stars: Star[] = [];
    let starsPlacedAt = OUTDATED;
    let crystalImage: HTMLImageElement | undefined;
    const crystalSprite = document.createElement("canvas");
    let floatStart = 0;

    const paintCrystal = () => {
      if (!crystalImage) return;
      const crystalHeight = height * CRYSTAL_HEIGHT;
      const crystalWidth =
        (crystalHeight * crystalImage.naturalWidth) / crystalImage.naturalHeight;
      const widestGlow = GLOWS[0].blur;
      const pad = widestGlow * 2;
      crystalSprite.width = Math.ceil((crystalWidth + pad * 2) * dpr);
      crystalSprite.height = Math.ceil((crystalHeight + pad * 2) * dpr);
      // WebKit clips the shadow of an SVG image to the image's box, so the
      // crystal is drawn onto a canvas first and the glow cast from that.
      const shape = document.createElement("canvas");
      shape.width = Math.max(1, Math.round(crystalWidth * dpr));
      shape.height = Math.max(1, Math.round(crystalHeight * dpr));
      shape
        .getContext("2d")!
        .drawImage(crystalImage, 0, 0, shape.width, shape.height);
      const sprite = crystalSprite.getContext("2d")!;
      sprite.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const glow of GLOWS) {
        sprite.shadowColor = `rgba(255, 47, 79, ${glow.alpha})`;
        // A shadow ignores the transform.
        sprite.shadowBlur = glow.blur * dpr;
        sprite.drawImage(shape, pad, pad, crystalWidth, crystalHeight);
      }
      crystalSheet.upload(crystalSprite);
    };

    const resize = () => {
      width = scene.clientWidth;
      height = scene.clientHeight;
      dpr = pixelRatio();
      fitCanvas();
      renderer.setPixelRatio(dpr);
      paintCrystal();
      starsPlacedAt = OUTDATED;
      const starRand = seededRandom(3);
      stars = Array.from({ length: Math.round((width * height) / 2600) }, () => ({
        x: starRand() * width,
        y: starRand() * height,
        radius: 0.35 + Math.pow(starRand(), 3) * 1.1,
        alpha: 0.25 + starRand() * 0.6,
        twinkle: starRand() * Math.PI * 2,
      }));
    };

    const randomFrom = (a: number, b: number) => {
      const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    const placeStars = (seconds: number) => {
      if (Math.abs(seconds - starsPlacedAt) < TWINKLE_SECONDS) return;
      starsPlacedAt = seconds;
      starBatch.clear();
      for (const { x, y, radius, alpha, twinkle } of stars) {
        const size = radius * 2;
        starBatch.add(
          smallestSizeAtLeast(sprites.star, size * dpr),
          x,
          y,
          size,
          size,
          alpha * (0.7 + 0.3 * Math.sin(seconds * 1.3 + twinkle)),
        );
      }
    };

    const placeMotes = (seconds: number) => {
      const cx = width / 2;
      const cy = height / 2;
      const unit = height * CRYSTAL_HEIGHT;
      for (let i = 0; i < MOTE_COUNT; i++) {
        const age = seconds / (9 + (i % 5)) + i / MOTE_COUNT;
        const cycle = Math.floor(age);
        const life = age - cycle;
        const angle = randomFrom(i, cycle) * Math.PI * 2;
        const start = 0.25 + randomFrom(cycle, i) * 0.35;
        const distance = (start + life * 0.6) * unit;
        const size = (0.04 + randomFrom(i, cycle + 7) * 0.07) * unit;
        motesAndRocks.add(
          smallestSizeAtLeast(sprites.mote, size * dpr),
          cx + Math.cos(angle) * distance * 1.3,
          cy + Math.sin(angle) * distance - life * 0.15 * unit,
          size,
          size,
          Math.sin(life * Math.PI) * 0.75,
        );
      }

    };

    const placeRocks = (seconds: number) => {
      const cx = width / 2;
      const cy = height / 2;
      const unit = height * CRYSTAL_HEIGHT;
      for (const rock of rocks) {
        const angle = rock.angle + rock.radiansPerSecond * seconds;
        const depth = Math.sin(angle);
        const dx = Math.cos(angle) * rock.orbitRadius * width * 0.47;
        const x = cx + dx;
        const y =
          cy + (depth * rock.orbitRadius * 0.2 + rock.lift) * height - dx * 0.12;
        const size = rock.size * unit * (1 + depth * 0.25);
        const distance = Math.hypot(cx - x, cy - y) || 1;
        const smokeHaze = 0.78 + depth * 0.22;
        const litSideToCrystal = [
          (cx - x) / distance,
          (cy - y) / distance,
        ] as const;
        motesAndRocks.add(
          smallestSizeAtLeast(rock.sprite, size * dpr),
          x,
          y,
          size,
          size,
          smokeHaze,
          { turn: litSideToCrystal },
        );
      }
    };

    const placeCrystal = (seconds: number) => {
      crystalBatch.clear();
      if (!crystalImage) return;
      const bob = reducedMotion
        ? 0
        : Math.sin(((seconds - floatStart) / FLOAT_PERIOD_SECONDS) * Math.PI * 2);
      const angle = bob * FLOAT_TILT_RADIANS;
      crystalBatch.add(
        { x: 0, y: 0, width: crystalSprite.width, height: crystalSprite.height },
        width / 2,
        height / 2 + bob * FLOAT_RISE * height * CRYSTAL_HEIGHT,
        crystalSprite.width / dpr,
        crystalSprite.height / dpr,
        1,
        { turn: [Math.cos(angle), Math.sin(angle)] },
      );
    };

    const epoch = performance.now() / 1000 - SMOKE_START_SECONDS;
    const seconds = (now: number) =>
      reducedMotion ? SMOKE_START_SECONDS : now / 1000 - epoch;
    const render = (now = performance.now()) => {
      const time = seconds(now);
      placeStars(time);
      motesAndRocks.clear();
      placeMotes(time);
      placeRocks(time);
      placeCrystal(time);
      smoke.render(width * SMOKE_PIXEL_RATIO, height * SMOKE_PIXEL_RATIO, {
        uPixelRatio: SMOKE_PIXEL_RATIO,
        uTime: time,
        uCrystalCenter: [width / 2, height / 2],
        uCrystalHeight: height * CRYSTAL_HEIGHT,
      });
      layer.draw();
      for (const batch of [starBatch, motesAndRocks, crystalBatch]) {
        batch.draw({ blend: "over" });
      }
    };

    resize();
    render();

    // Reading the style first makes the fade run even when the scene has only
    // just been added to the page.
    void getComputedStyle(backdrop).opacity;
    revealed = true;
    const faded = new Promise((done) =>
      setTimeout(done, reducedMotion ? 0 : FADE_MS),
    );

    // The canvas takes the crystal over to float it, because a CSS animation
    // makes the browser update styles on every frame the canvas changes.
    let disposed = false;
    const svg = crystal.querySelector("svg");
    if (svg) {
      const url = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(svg)], {
          type: "image/svg+xml",
        }),
      );
      const image = new Image();
      image.src = url;
      Promise.all([image.decode(), faded])
        .then(() => {
          if (disposed) return;
          crystalImage = image;
          floatStart = seconds(performance.now());
          paintCrystal();
          render();
          canvasHasCrystal = true;
        })
        // The still crystal stays in place.
        .catch(() => {})
        .finally(() => URL.revokeObjectURL(url));
    }

    // It's the page's focus rather than a backdrop, so it draws on every frame
    // instead of on the background effects' ticks.
    const stop = whileOnScreen(scene, () => {
      if (!reducedMotion) return onFrame(render, EVERY_FRAME);
    });

    const sizing = new ResizeObserver(() => {
      resize();
      render();
    });
    sizing.observe(scene);

    return () => {
      disposed = true;
      stop();
      sizing.disconnect();
    };
  };
</script>

<div
  bind:this={scene}
  class={["scene relative isolate overflow-hidden bg-[#05040c]", className]}
>
  <div
    bind:this={backdrop}
    class="backdrop absolute inset-0 transition-opacity duration-700 ease-out motion-reduce:transition-none"
    class:fallback={showFallback}
    class:opacity-0={!revealed}
  >
    <canvas
      bind:this={canvas}
      class="absolute inset-0 size-full"
      class:invisible={showFallback}
      aria-hidden="true"
    ></canvas>
  </div>
  <!-- Styled with utilities, since this component's own styles arrive after the
       first paint. -->
  <div
    bind:this={crystal}
    class="absolute top-1/2 left-1/2 h-[54%] -translate-1/2 [filter:drop-shadow(0_0_1.25rem_rgb(255_47_79/0.6))_drop-shadow(0_0_3.5rem_rgb(255_47_79/0.3))]"
    class:invisible={canvasHasCrystal}
    aria-hidden="true"
  >
    <CrystalLogo class="block h-full w-auto" />
  </div>
</div>

<style>
  .backdrop.fallback {
    background:
      radial-gradient(30% 45% at 50% 22%, rgb(150 40 200 / 0.55), transparent),
      radial-gradient(45% 45% at 50% 60%, rgb(240 140 50 / 0.45), transparent);
  }
</style>
