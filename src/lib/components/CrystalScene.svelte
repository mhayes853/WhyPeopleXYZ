<!--
  @component
  The crystal, glowing in space: a violet plume of smoke rises from its top
  and amber smoke billows out from its middle, with rocks drifting around
  it, warm motes of light and stars. Used at the top of the About page and
  in the home page's crystal dialog.

  It fills its box; size it with `class`. The smoke is a WebGL shader drawn
  at half resolution, reading noise baked once into a texture. The motes,
  rocks and the floating crystal are drawn on a 2D canvas, and redraw with
  the smoke on every frame so they move smoothly. The stars twinkle too
  slowly to need that, so they have their own canvas, redrawn 10 times a
  second. It all runs only while the scene is on screen.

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
  canvases change, which costs more than drawing it.
  For people who prefer reduced motion it's drawn once and holds still.
  Without WebGL, a CSS glow stands in for the smoke.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import CrystalLogo from "./CrystalLogo.svelte";
  import { onFrame } from "./effects/frame-clock.ts";
  import {
    fit,
    prepareFullscreenShader,
    type FullscreenShader,
  } from "./effects/gl.ts";
  import {
    paintRock,
    random,
    spriteSizes,
    type Lighting,
  } from "./effects/rocks.ts";
  import { alone, enqueue, hurry, type Step } from "./effects/startup.ts";
  import NOISE from "./effects/shaders/tiled-noise.frag.glsl?raw";
  import FRAGMENT from "./effects/shaders/crystal-smoke.frag.glsl?raw";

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
  // The baked noise's size. It tiles, so each side is a power of two.
  const NOISE_SIZE = 512;
  // The crystal's float: seconds per bob, and how far it moves and tilts.
  const FLOAT_PERIOD = 7;
  const FLOAT_RISE = 0.015;
  const FLOAT_TILT = (1 * Math.PI) / 180;
  // The crystal's red glow, as CSS blur lengths and strengths. Matches the
  // drop shadows on the still crystal.
  // How long the scene takes to fade in around the crystal. Matches the
  // backdrop's transition.
  const FADE_MS = 700;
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
  let smokeCanvas: HTMLCanvasElement;
  let starCanvas: HTMLCanvasElement;
  let detailCanvas: HTMLCanvasElement;
  let backdrop: HTMLDivElement;
  let crystal: HTMLDivElement;
  // Whether the smoke has failed, and a CSS glow stands in for it. Until
  // the script runs, neither shows.
  let smokeFailed = $state(false);
  // Whether the canvases are fading in, or have.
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
    sprite: number;
  };

  type Star = { x: number; y: number; radius: number; alpha: number; twinkle: number };

  /** Sizes the smoke's canvas for a scene `width` x `height`. */
  const fitSmoke = (width: number, height: number) =>
    fit(
      smokeCanvas,
      Math.max(1, Math.round(width * SMOKE_SCALE)),
      Math.max(1, Math.round(height * SMOKE_SCALE)),
    );

  onMount(() => {
    fitSmoke(scene.clientWidth, scene.clientHeight);
    const prepared = prepareFullscreenShader(
      smokeCanvas,
      FRAGMENT,
      { alpha: false },
      [NOISE],
    );
    const bakeNoise = alone(() => {
      const shader = prepared.shader;
      if (!shader) return "fail";
      const { gl, uniform, bake } = shader;
      const noise = bake(NOISE, NOISE_SIZE, NOISE_SIZE, { tile: true });
      if (!noise) return "fail";
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, noise);
      gl.uniform1i(uniform("uNoise"), 0);
    });
    const sprites: HTMLCanvasElement[][] = [];
    const paintSprites: Step[] = Array.from(
      { length: ROCK_SPRITES },
      (_, i) => () => {
        sprites[i] = spriteSizes(paintRock(96, 4001 + i * 7919, CRYSTAL_LIGHT));
      },
    );

    const setup = new AbortController();
    const smokeSetup = enqueue(
      "hidden",
      [...prepared.steps, bakeNoise],
      setup.signal,
    );
    const spritesSetup = enqueue("hidden", paintSprites, setup.signal);
    const onScreen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) hurry(smokeSetup, spritesSetup);
    });
    onScreen.observe(scene);

    let stop = () => {};
    Promise.all([smokeSetup, spritesSetup]).then(([smokeDone, spritesDone]) => {
      onScreen.disconnect();
      if (setup.signal.aborted || !spritesDone) return;
      stop = start(smokeDone ? prepared.shader : null, sprites);
    });
    return () => {
      setup.abort();
      onScreen.disconnect();
      stop();
      prepared.dispose();
    };
  });

  /**
   * Draws the scene, fades it in around the still crystal, and keeps it
   * moving while it's on screen. Without `shader`, a CSS glow stands in for
   * the smoke. Returns a function to stop it.
   */
  const start = (
    shader: FullscreenShader | null,
    sprites: HTMLCanvasElement[][],
  ) => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    smokeFailed = !shader;
    const starCtx = starCanvas.getContext("2d")!;
    const ctx = detailCanvas.getContext("2d")!;

    // A soft, warm disc of light for the motes.
    const mote = document.createElement("canvas");
    mote.width = mote.height = 64;
    {
      const ctx = mote.getContext("2d")!;
      const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      glow.addColorStop(0, "rgb(255 226 150 / 0.95)");
      glow.addColorStop(0.35, "rgb(255 186 90 / 0.5)");
      glow.addColorStop(1, "rgb(255 150 60 / 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 64, 64);
    }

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
        sprite: Math.floor(rand() * ROCK_SPRITES),
      };
    });

    let width = 0;
    let height = 0;
    let dpr = 1;
    let stars: Star[] = [];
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
    };

    const resize = () => {
      width = scene.clientWidth;
      height = scene.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      fitSmoke(width, height);
      for (const canvas of [starCanvas, detailCanvas]) {
        canvas.width = Math.max(1, Math.round(width * dpr));
        canvas.height = Math.max(1, Math.round(height * dpr));
      }
      paintCrystal();
      const starRand = random(3);
      stars = Array.from({ length: Math.round((width * height) / 2600) }, () => ({
        x: starRand() * width,
        y: starRand() * height,
        radius: 0.35 + Math.pow(starRand(), 3) * 1.1,
        alpha: 0.25 + starRand() * 0.6,
        twinkle: starRand() * Math.PI * 2,
      }));
    };

    const drawSmoke = (seconds: number) => {
      if (!shader) return;
      const { gl, uniform, draw } = shader;
      gl.uniform2f(
        uniform("uResolution"),
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
      );
      gl.uniform1f(uniform("uScale"), SMOKE_SCALE);
      gl.uniform1f(uniform("uTime"), seconds);
      gl.uniform2f(uniform("uCenter"), width / 2, height / 2);
      gl.uniform1f(uniform("uUnit"), height * CRYSTAL_HEIGHT);
      draw();
    };

    /** A repeatable random number in [0, 1) from two integers. */
    const hash = (a: number, b: number) => {
      const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    /** Stars, twinkling gently. */
    const drawStars = (seconds: number) => {
      starCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      starCtx.clearRect(0, 0, width, height);
      starCtx.fillStyle = "#fff";
      for (const star of stars) {
        starCtx.globalAlpha =
          star.alpha * (0.7 + 0.3 * Math.sin(seconds * 1.3 + star.twinkle));
        starCtx.beginPath();
        starCtx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        starCtx.fill();
      }
    };

    const drawDetails = (seconds: number) => {
      const cx = width / 2;
      const cy = height / 2;
      const unit = height * CRYSTAL_HEIGHT;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Motes of warm light, drifting out from the crystal and fading.
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < MOTE_COUNT; i++) {
        const life = (seconds / (9 + (i % 5)) + i / MOTE_COUNT) % 1;
        const cycle = Math.floor(seconds / (9 + (i % 5)) + i / MOTE_COUNT);
        const angle = hash(i, cycle) * Math.PI * 2;
        const start = 0.25 + hash(cycle, i) * 0.35;
        const distance = (start + life * 0.6) * unit;
        const size = (0.04 + hash(i, cycle + 7) * 0.07) * unit;
        ctx.globalAlpha = Math.sin(life * Math.PI) * 0.75;
        ctx.drawImage(
          mote,
          cx + Math.cos(angle) * distance * 1.3 - size / 2,
          cy + Math.sin(angle) * distance - size / 2 - life * 0.15 * unit,
          size,
          size,
        );
      }
      ctx.globalCompositeOperation = "source-over";

      // Rocks circling the crystal on a tilted ring, the near side lower
      // and larger. Each is turned so its lit side faces the crystal.
      for (const rock of rocks) {
        const angle = rock.angle + rock.speed * seconds;
        const depth = Math.sin(angle);
        const dx = Math.cos(angle) * rock.orbit * width * 0.47;
        const x = cx + dx;
        const y =
          cy + (depth * rock.orbit * 0.2 + rock.lift) * height - dx * 0.12;
        const size = rock.size * unit * (1 + depth * 0.25);
        const sizes = sprites[rock.sprite];
        let level = 0;
        while (level < sizes.length - 1 && sizes[level].width < size * dpr) {
          level++;
        }
        // Rocks further back are hazier in the smoke.
        ctx.globalAlpha = 0.78 + depth * 0.22;
        // Turned to face the crystal: the sprite's x axis points at it.
        const distance = Math.hypot(cx - x, cy - y) || 1;
        const cos = ((cx - x) / distance) * dpr;
        const sin = ((cy - y) / distance) * dpr;
        ctx.setTransform(cos, sin, -sin, cos, x * dpr, y * dpr);
        ctx.drawImage(sizes[level], -size / 2, -size / 2, size, size);
      }
      ctx.globalAlpha = 1;

      // The crystal, bobbing and tilting gently in front of it all.
      if (crystalImage) {
        const bob = reducedMotion
          ? 0
          : Math.sin(((seconds - floatStart) / FLOAT_PERIOD) * Math.PI * 2);
        const angle = bob * FLOAT_TILT;
        const cos = Math.cos(angle) * dpr;
        const sin = Math.sin(angle) * dpr;
        ctx.setTransform(
          cos,
          sin,
          -sin,
          cos,
          cx * dpr,
          (cy + bob * FLOAT_RISE * unit) * dpr,
        );
        const spriteWidth = crystalSprite.width / dpr;
        const spriteHeight = crystalSprite.height / dpr;
        ctx.drawImage(
          crystalSprite,
          -spriteWidth / 2,
          -spriteHeight / 2,
          spriteWidth,
          spriteHeight,
        );
      }
    };

    const epoch = performance.now() / 1000 - START;
    const seconds = (now: number) =>
      reducedMotion ? START : now / 1000 - epoch;
    const render = (now = performance.now()) => {
      drawSmoke(seconds(now));
      drawDetails(seconds(now));
    };
    const renderStars = (now = performance.now()) => drawStars(seconds(now));

    resize();
    render();
    renderStars();

    // Fade the canvases in around the still crystal. Its style is read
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
    // rather than a backdrop, so the smoke, motes and rocks draw on every
    // frame instead of on the background effects' 20 Hz ticks. The stars
    // draw on every other tick.
    let stops: (() => void)[] = [];
    const stop = () => {
      for (const end of stops) end();
      stops = [];
    };
    const visibility = new IntersectionObserver(([entry]) => {
      stop();
      if (entry.isIntersecting && !reducedMotion) {
        stops = [onFrame(render, 0), onFrame(renderStars, 2)];
      }
    });
    visibility.observe(scene);

    const sizing = new ResizeObserver(() => {
      resize();
      render();
      renderStars();
    });
    sizing.observe(scene);

    return () => {
      disposed = true;
      stop();
      visibility.disconnect();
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
    class:fallback={smokeFailed}
    class:opacity-0={!revealed}
  >
    <canvas
      bind:this={smokeCanvas}
      class="absolute inset-0 size-full"
      class:invisible={smokeFailed}
      aria-hidden="true"
    ></canvas>
    <canvas
      bind:this={starCanvas}
      class="absolute inset-0 size-full"
      aria-hidden="true"
    ></canvas>
    <canvas
      bind:this={detailCanvas}
      class="absolute inset-0 size-full"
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
