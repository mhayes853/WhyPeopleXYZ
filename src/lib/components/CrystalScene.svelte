<!--
  @component
  The crystal, glowing in space: a violet plume of smoke rises from its top
  and amber smoke billows out from its middle, with rocks drifting around
  it, warm motes of light and stars. Used at the top of the About page and
  in the home page's crystal dialog.

  It fills its box; size it with `class`. It's all drawn on one WebGL canvas,
  on every frame so it moves smoothly, and only while the scene is on
  screen. The smoke is soft, so it's drawn at half resolution first. The
  stars, motes and rocks are sprites, drawn in batches on top of it, and so
  is the floating crystal.

  It's set up through the startup queue (`startup.ts`), after the page's
  backgrounds, so the home page can prepare its crystal dialog without
  holding anything up; once the scene is on screen, as when the dialog
  opens or on the About page, its setup moves to the front.

  The crystal is also in the markup, still, so it's in place from the
  first paint. The page's script, and this component's own stylesheet,
  load after that, so it's placed and lit with utility classes from the
  site's stylesheet instead. Once it's set up, the smoke, stars and
  rocks fade in around it together, and when that's done the canvas takes
  the crystal over and starts it floating. It isn't floated with CSS: a
  CSS animation makes the browser update styles on every frame the
  canvas changes, which costs more than drawing it.
  For people who prefer reduced motion it's drawn once and holds still.
  Without WebGL, the crystal stays still in front of a CSS glow.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import { whileOnScreen } from "#lib/on-screen.ts";
  import CrystalLogo from "./CrystalLogo.svelte";
  import { fit, pixelRatio } from "./effects/canvas.ts";
  import { onFrame } from "./effects/frame-clock.ts";
  import { random } from "./effects/random.ts";
  import { RockSprites, type Lighting } from "./effects/rocks.ts";
  import {
    paintGlow,
    sizeFor,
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

  // The crystal's height, as a fraction of the scene's. Matches the still
  // crystal's `h-[54%]`.
  const CRYSTAL_HEIGHT = 0.54;
  // The smoke is soft, so it's drawn at half the CSS resolution.
  const SMOKE_SCALE = 0.5;
  // A moment in the smoke's flow to start from, and to hold for reduced
  // motion.
  const START = 30;
  const ROCK_COUNT = 26;
  const ROCK_SPRITES = 10;
  const MOTE_COUNT = 16;
  // The size its sprites are painted at.
  const SPRITE_SIZE = 96;
  // The stars twinkle slowly, so they're placed again only this often, in
  // seconds.
  const TWINKLE_EVERY = 0.1;
  // The crystal's float: seconds per bob, and how far it moves and tilts.
  const FLOAT_PERIOD = 7;
  const FLOAT_RISE = 0.015;
  const FLOAT_TILT = (1 * Math.PI) / 180;
  // How long the scene takes to fade in around the crystal. Matches the
  // backdrop's transition.
  const FADE_MS = 700;
  // The crystal's red glow, as CSS blur lengths and strengths. Matches the
  // drop shadows on the still crystal.
  const GLOWS = [
    { blur: 56, alpha: 0.3 },
    { blur: 20, alpha: 0.6 },
  ];

  /**
   * The crystal lights the rocks: orange from the side facing it, with a
   * violet fill from the plume. Each sprite is lit from its right and
   * turned to face the crystal when drawn.
   */
  const CRYSTAL_LIGHT: Lighting = {
    direction: [0.86, 0.12, 0.5],
    color: [2.4, 1.35, 0.7],
    ambient: [0.1, 0.06, 0.14],
  };

  let scene: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let backdrop: HTMLDivElement;
  let crystal: HTMLDivElement;
  // Whether the canvas can't be drawn, and a CSS glow stands in for it.
  // Until the script runs, neither shows.
  let failed = $state(false);
  // Whether the canvas is fading in, or has.
  let revealed = $state(false);
  // Whether the canvas has taken over drawing the crystal.
  let crystalDrawn = $state(false);

  type Rock = {
    /** Distance out, as a fraction of the way to the scene's edge. */
    orbit: number;
    angle: number;
    /** Radians per second. */
    speed: number;
    /** Height above the ring, as a fraction of the scene's height. */
    lift: number;
    /** Size, as a fraction of the crystal's height. */
    size: number;
    sprite: Sprite;
  };

  type Star = { x: number; y: number; radius: number; alpha: number; twinkle: number };

  /** The scene's sprites, besides the crystal itself. */
  type Sprites = {
    sheet: SpriteSheet;
    rocks: Sprite[];
    mote: Sprite;
    star: Sprite;
  };

  /** Sizes the canvas to the scene. */
  const fitCanvas = () =>
    fit(
      canvas,
      scene.clientWidth * pixelRatio(),
      scene.clientHeight * pixelRatio(),
    );

  onMount(() => {
    const sheet = new SpriteSheet(ROCK_SPRITES + 2, SPRITE_SIZE);
    // Soft, warm discs of light for the motes, and white ones for the stars.
    const mote = sheet.add(
      paintGlow(SPRITE_SIZE, [
        [0, "rgb(255 226 150 / 0.95)"],
        [0.35, "rgb(255 186 90 / 0.5)"],
        [1, "rgb(255 150 60 / 0)"],
      ]),
    );
    const star = sheet.add(
      paintGlow(SPRITE_SIZE, [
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
        size: fitCanvas,
        meanwhile: rocks.steps,
      },
    );
    let stop = () => {};
    const start = alone(() => {
      stop = compose(prepared.stage, {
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
      failed = true;
      revealed = true;
    });
    return () => {
      setup.abort();
      stopHurrying();
      stop();
      prepared.dispose();
    };
  });

  /**
   * Draws the scene, fades it in around the still crystal, and keeps it
   * moving while it's on screen. Returns a function to stop it.
   */
  const compose = (stage: Stage, sprites: Sprites) => {
    const reducedMotion = prefersReducedMotion();
    const smoke = stage.pass(SMOKE);
    smoke.set({ uNoise: bakeNoise(stage) });
    const layer = stage.shader(LAYER);
    layer.set({ uLayer: smoke.texture, uOpacity: 1 });
    const renderer = new SpriteRenderer(stage);
    const sheet = renderer.load();
    sheet.upload(sprites.sheet.canvas);
    const starBatch = sheet.batch(200);
    const details = sheet.batch(MOTE_COUNT + ROCK_COUNT);
    const crystalSheet = renderer.load();
    const crystalBatch = crystalSheet.batch(1);

    const rand = random(17);
    const rocks: Rock[] = Array.from({ length: ROCK_COUNT }, () => {
      const orbit = 0.4 + rand() * 0.58;
      const roll = rand();
      return {
        orbit,
        angle: rand() * Math.PI * 2,
        speed: 0.035 * Math.pow(0.4 / orbit, 1.5),
        lift: (rand() - 0.5) * 0.6 * orbit,
        size: roll < 0.65 ? 0.06 + rand() * 0.05 : 0.11 + rand() * 0.09,
        sprite: sprites.rocks[Math.floor(rand() * ROCK_SPRITES)],
      };
    });

    let width = 0;
    let height = 0;
    let dpr = 1;
    let stars: Star[] = [];
    // When the stars were last placed.
    let starsAt = -Infinity;
    // The crystal with its glow, drawn at the scene's size once its image
    // has loaded, and the moment its float starts.
    let crystalImage: HTMLImageElement | undefined;
    const crystalSprite = document.createElement("canvas");
    let floatStart = 0;

    /** Draws the crystal and its glow onto `crystalSprite`, at size. */
    const paintCrystal = () => {
      if (!crystalImage) return;
      const crystalHeight = height * CRYSTAL_HEIGHT;
      const crystalWidth =
        (crystalHeight * crystalImage.naturalWidth) / crystalImage.naturalHeight;
      // Room for the wider glow to fade out.
      const pad = GLOWS[0].blur * 2;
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
      // A shadow's blur matches a CSS blur length, but ignores the
      // transform, so it's scaled here.
      for (const glow of GLOWS) {
        sprite.shadowColor = `rgba(255, 47, 79, ${glow.alpha})`;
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
      renderer.setScale(dpr);
      paintCrystal();
      starsAt = -Infinity;
      const starRand = random(3);
      stars = Array.from({ length: Math.round((width * height) / 2600) }, () => ({
        x: starRand() * width,
        y: starRand() * height,
        radius: 0.35 + Math.pow(starRand(), 3) * 1.1,
        alpha: 0.25 + starRand() * 0.6,
        twinkle: starRand() * Math.PI * 2,
      }));
    };

    /** A repeatable random number in [0, 1) from two integers. */
    const hash = (a: number, b: number) => {
      const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    /** Stars, twinkling gently. */
    const placeStars = (seconds: number) => {
      if (Math.abs(seconds - starsAt) < TWINKLE_EVERY) return;
      starsAt = seconds;
      starBatch.clear();
      for (const { x, y, radius, alpha, twinkle } of stars) {
        const size = radius * 2;
        starBatch.add(
          sizeFor(sprites.star, size * dpr),
          x,
          y,
          size,
          size,
          alpha * (0.7 + 0.3 * Math.sin(seconds * 1.3 + twinkle)),
        );
      }
    };

    const placeDetails = (seconds: number) => {
      const cx = width / 2;
      const cy = height / 2;
      const unit = height * CRYSTAL_HEIGHT;
      details.clear();

      // Motes of warm light, drifting out from the crystal and fading.
      for (let i = 0; i < MOTE_COUNT; i++) {
        const age = seconds / (9 + (i % 5)) + i / MOTE_COUNT;
        const cycle = Math.floor(age);
        const life = age - cycle;
        const angle = hash(i, cycle) * Math.PI * 2;
        const start = 0.25 + hash(cycle, i) * 0.35;
        const distance = (start + life * 0.6) * unit;
        const size = (0.04 + hash(i, cycle + 7) * 0.07) * unit;
        details.add(
          sizeFor(sprites.mote, size * dpr),
          cx + Math.cos(angle) * distance * 1.3,
          cy + Math.sin(angle) * distance - life * 0.15 * unit,
          size,
          size,
          Math.sin(life * Math.PI) * 0.75,
        );
      }

      // Rocks circling the crystal on a tilted ring, the near side lower
      // and larger.
      for (const rock of rocks) {
        const angle = rock.angle + rock.speed * seconds;
        const depth = Math.sin(angle);
        const dx = Math.cos(angle) * rock.orbit * width * 0.47;
        const x = cx + dx;
        const y =
          cy + (depth * rock.orbit * 0.2 + rock.lift) * height - dx * 0.12;
        const size = rock.size * unit * (1 + depth * 0.25);
        const distance = Math.hypot(cx - x, cy - y) || 1;
        details.add(
          sizeFor(rock.sprite, size * dpr),
          x,
          y,
          size,
          size,
          // Rocks further back are hazier in the smoke.
          0.78 + depth * 0.22,
          // Its lit side, on its right, faces the crystal.
          { turn: [(cx - x) / distance, (cy - y) / distance] },
        );
      }
    };

    /** The crystal, bobbing and tilting gently in front of it all. */
    const placeCrystal = (seconds: number) => {
      crystalBatch.clear();
      if (!crystalImage) return;
      const bob = reducedMotion
        ? 0
        : Math.sin(((seconds - floatStart) / FLOAT_PERIOD) * Math.PI * 2);
      const angle = bob * FLOAT_TILT;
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

    const epoch = performance.now() / 1000 - START;
    const seconds = (now: number) =>
      reducedMotion ? START : now / 1000 - epoch;
    const render = (now = performance.now()) => {
      const time = seconds(now);
      placeStars(time);
      placeDetails(time);
      placeCrystal(time);
      smoke.render(width * SMOKE_SCALE, height * SMOKE_SCALE, {
        uScale: SMOKE_SCALE,
        uTime: time,
        uCenter: [width / 2, height / 2],
        uUnit: height * CRYSTAL_HEIGHT,
      });
      layer.draw();
      for (const batch of [starBatch, details, crystalBatch]) {
        batch.draw({ blend: "over" });
      }
    };

    resize();
    render();

    // Fade the canvas in around the still crystal. Its style is read
    // first, so the fade runs even when the scene has only just been added
    // to the page.
    void getComputedStyle(backdrop).opacity;
    revealed = true;
    const faded = new Promise((done) =>
      setTimeout(done, reducedMotion ? 0 : FADE_MS),
    );

    // Load the crystal from its markup as an image, then, once the fade is
    // done, hand it over to the canvas. Its float starts from where the
    // still one sits.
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
          crystalDrawn = true;
        })
        // Leave the still crystal in place.
        .catch(() => {})
        .finally(() => URL.revokeObjectURL(url));
    }

    // Animate only while the scene is on screen. It's the page's focus
    // rather than a backdrop, so it draws on every frame instead of on the
    // background effects' 20 Hz ticks.
    const stop = whileOnScreen(scene, () => {
      if (!reducedMotion) return onFrame(render, 0);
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
    class:fallback={failed}
    class:opacity-0={!revealed}
  >
    <canvas
      bind:this={canvas}
      class="absolute inset-0 size-full"
      class:invisible={failed}
      aria-hidden="true"
    ></canvas>
  </div>
  <!-- Placed and lit with utilities, not this component's styles, which
       arrive after the first paint. The glow matches `GLOWS`. -->
  <div
    bind:this={crystal}
    class="absolute top-1/2 left-1/2 h-[54%] -translate-1/2 [filter:drop-shadow(0_0_1.25rem_rgb(255_47_79/0.6))_drop-shadow(0_0_3.5rem_rgb(255_47_79/0.3))]"
    class:invisible={crystalDrawn}
    aria-hidden="true"
  >
    <CrystalLogo class="block h-full w-auto" />
  </div>
</div>

<style>
  /* Without WebGL, a still glow in the smoke's colors. */
  .backdrop.fallback {
    background:
      radial-gradient(30% 45% at 50% 22%, rgb(150 40 200 / 0.55), transparent),
      radial-gradient(45% 45% at 50% 60%, rgb(240 140 50 / 0.45), transparent);
  }
</style>
