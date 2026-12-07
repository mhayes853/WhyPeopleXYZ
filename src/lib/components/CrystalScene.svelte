<!--
  @component
  The crystal, glowing in space: a violet plume of smoke rises from its top
  and amber smoke billows out from its middle, with rocks drifting around
  it, warm motes of light and stars. Used at the top of the About page and
  in the home page's crystal dialog.

  It fills its box; size it with `class`. The smoke is a WebGL shader drawn
  at half resolution; the stars, motes and rocks are drawn on a 2D canvas
  behind the crystal. Everything
  runs on the shared 20 Hz clock, and only while the scene is on screen.
  For people who prefer reduced motion it's drawn once and holds still.
  Without WebGL, a CSS glow stands in for the smoke.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import CrystalLogo from "./CrystalLogo.svelte";
  import { onFrame } from "./effects/frame-clock.ts";
  import { createFullscreenShader } from "./effects/gl.ts";
  import {
    paintRock,
    random,
    spriteSizes,
    type Lighting,
  } from "./effects/rocks.ts";
  import FRAGMENT from "./effects/shaders/crystal-smoke.frag.glsl?raw";

  let { class: className = "" }: { class?: string } = $props();

  // The crystal's height, as a fraction of the scene's. Matches `.crystal`.
  const CRYSTAL_HEIGHT = 0.54;
  // The smoke is soft, so it's drawn at half the CSS resolution.
  const SMOKE_SCALE = 0.5;
  // A moment in the smoke's flow to start from, and to hold for reduced
  // motion.
  const START = 30;
  const ROCK_COUNT = 26;
  const ROCK_SPRITES = 10;
  const MOTE_COUNT = 16;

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
  let detailCanvas: HTMLCanvasElement;
  let smokeReady = $state(false);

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

  onMount(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const shader = createFullscreenShader(smokeCanvas, FRAGMENT, {
      alpha: false,
    });
    smokeReady = !!shader;
    const ctx = detailCanvas.getContext("2d")!;

    const sprites = Array.from({ length: ROCK_SPRITES }, (_, i) =>
      spriteSizes(paintRock(96, 4001 + i * 7919, CRYSTAL_LIGHT)),
    );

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

    const resize = () => {
      width = scene.clientWidth;
      height = scene.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      smokeCanvas.width = Math.max(1, Math.round(width * SMOKE_SCALE));
      smokeCanvas.height = Math.max(1, Math.round(height * SMOKE_SCALE));
      detailCanvas.width = Math.max(1, Math.round(width * dpr));
      detailCanvas.height = Math.max(1, Math.round(height * dpr));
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

    const drawDetails = (seconds: number) => {
      const cx = width / 2;
      const cy = height / 2;
      const unit = height * CRYSTAL_HEIGHT;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Stars, twinkling gently.
      ctx.fillStyle = "#fff";
      for (const star of stars) {
        ctx.globalAlpha =
          star.alpha * (0.7 + 0.3 * Math.sin(seconds * 1.3 + star.twinkle));
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }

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
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(cy - y, cx - x));
        ctx.drawImage(sizes[level], -size / 2, -size / 2, size, size);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };

    const epoch = performance.now() / 1000 - START;
    const render = (now = performance.now()) => {
      const seconds = reducedMotion ? START : now / 1000 - epoch;
      drawSmoke(seconds);
      drawDetails(seconds);
    };

    resize();
    render();

    // Animate only while the scene is on screen.
    let stop: (() => void) | undefined;
    const visibility = new IntersectionObserver(([entry]) => {
      stop?.();
      stop = undefined;
      if (entry.isIntersecting && !reducedMotion) stop = onFrame(render, 1);
    });
    visibility.observe(scene);

    const sizing = new ResizeObserver(() => {
      resize();
      render();
    });
    sizing.observe(scene);

    return () => {
      stop?.();
      visibility.disconnect();
      sizing.disconnect();
      shader?.dispose();
    };
  });
</script>

<div
  bind:this={scene}
  class={["scene relative isolate overflow-hidden bg-[#05040c]", className]}
  class:fallback={!smokeReady}
>
  <canvas
    bind:this={smokeCanvas}
    class="absolute inset-0 size-full transition-opacity duration-700"
    class:opacity-0={!smokeReady}
    aria-hidden="true"
  ></canvas>
  <canvas
    bind:this={detailCanvas}
    class="absolute inset-0 size-full"
    aria-hidden="true"
  ></canvas>
  <div class="crystal absolute top-1/2 left-1/2 h-[54%]" aria-hidden="true">
    <CrystalLogo class="block h-full w-auto" />
    <span class="glint"></span>
  </div>
</div>

<style>
  /* Without WebGL, a still glow in the smoke's colors. */
  .scene.fallback {
    background:
      radial-gradient(30% 45% at 50% 22%, rgb(150 40 200 / 0.55), transparent),
      radial-gradient(45% 45% at 50% 60%, rgb(240 140 50 / 0.45), transparent),
      #05040c;
  }

  .crystal {
    translate: -50% -50%;
    filter: drop-shadow(0 0 1.25rem rgb(255 47 79 / 0.6))
      drop-shadow(0 0 3.5rem rgb(255 47 79 / 0.3));
    animation: float 7s ease-in-out infinite;
  }

  /* A cross-shaped glint of light at the crystal's heart. */
  .glint {
    position: absolute;
    inset: 0;
    background: radial-gradient(
      circle at 50% 47%,
      rgb(255 242 246) 0 2px,
      rgb(255 130 160 / 0.55) 7px,
      transparent 16px
    );
    transform-origin: 50% 47%;
    animation: glint 4.5s ease-in-out infinite;
  }

  .glint::before,
  .glint::after {
    content: "";
    position: absolute;
    left: 50%;
    top: 47%;
    translate: -50% -50%;
    border-radius: 999px;
    filter: blur(0.6px);
  }

  .glint::before {
    width: 80%;
    height: 3px;
    background: linear-gradient(
      90deg,
      transparent,
      rgb(255 190 205 / 0.85),
      transparent
    );
  }

  .glint::after {
    width: 3px;
    height: 40%;
    background: linear-gradient(
      transparent,
      rgb(255 190 205 / 0.8),
      transparent
    );
  }

  @keyframes float {
    0%,
    100% {
      transform: translateY(-1.5%) rotate(-1deg);
    }
    50% {
      transform: translateY(1.5%) rotate(1deg);
    }
  }

  @keyframes glint {
    0%,
    100% {
      opacity: 0.7;
      scale: 0.88;
    }
    50% {
      opacity: 1;
      scale: 1.06;
    }
  }
</style>
