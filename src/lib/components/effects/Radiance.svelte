<!--
  @component
  The passage between night and day, from space to the daytime view and
  back. `cover()` opens a burst of golden light in the middle of the screen
  that swells until everything is white, and resolves then, so the look can
  change out of sight. `reveal()` then fades the white away over the new
  look.

  The burst is drawn by a WebGL shader on a canvas that exists only while it
  plays. Without WebGL the screen simply fades to white.
-->
<script lang="ts">
  import { tick } from "svelte";
  import { onFrame } from "./frame-clock.ts";
  import { createFullscreenShader } from "./gl.ts";
  import { settled } from "./settle.ts";
  import FRAGMENT from "./shaders/radiance.frag.glsl?raw";

  // How long each part takes, in milliseconds. The white lasts at least
  // WHITE, and up to SETTLE more while the new background finishes
  // drawing and the frames come smoothly again.
  const BURST = 950;
  const WHITE = 120;
  const SETTLE = 1000;
  const FADE = 900;
  // The burst is drawn at this fraction of the CSS resolution.
  const SCALE = 0.6;

  let canvas: HTMLCanvasElement | undefined = $state();
  let active = $state(false);
  let burning = $state(false);
  // How opaque the white over everything is, once the burst is spent.
  let veil = $state(0);
  // Bumped by each call, so an older one stops once a newer one starts.
  let run = 0;

  // Runs `step` each frame with progress from 0 to 1. A frame that comes
  // late moves it on by at most MAX_STEP, so a hitch slows the animation
  // for a moment instead of making it jump.
  const MAX_STEP = 40;
  const animate = (duration: number, step: (t: number) => void) =>
    new Promise<void>((resolve) => {
      let last = performance.now();
      let elapsed = 0;
      const stop = onFrame((now) => {
        elapsed += Math.min(MAX_STEP, now - last);
        last = now;
        const t = Math.min(1, elapsed / duration);
        step(t);
        if (t >= 1) {
          stop();
          resolve();
        }
      }, 0);
    });

  const wait = (duration: number) => animate(duration, () => {});

  // Resolves after a few frames in a row arrive on time, or at `timeout`.
  const smoothFrames = (timeout: number) =>
    new Promise<void>((resolve) => {
      const start = performance.now();
      let last = start;
      let streak = 0;
      const stop = onFrame((now) => {
        streak = now - last < 25 ? streak + 1 : 0;
        last = now;
        if (streak >= 4 || now - start > timeout) {
          stop();
          resolve();
        }
      }, 0);
    });

  /** Fills the screen with light; resolves once it's all white. */
  export const cover = async () => {
    const id = ++run;
    if (active && veil === 1) return;
    active = true;
    burning = true;
    veil = 0;
    await tick();
    if (!canvas) return;

    canvas.width = Math.max(1, Math.round(innerWidth * SCALE));
    canvas.height = Math.max(1, Math.round(innerHeight * SCALE));
    const shader = createFullscreenShader(canvas, FRAGMENT, {
      alpha: true,
      premultipliedAlpha: true,
    });
    const start = performance.now();
    await animate(BURST, (t) => {
      if (id !== run) return;
      if (shader) {
        const { gl, uniform, draw } = shader;
        gl.uniform2f(uniform("uResolution"), canvas!.width, canvas!.height);
        gl.uniform1f(uniform("uTime"), (performance.now() - start) / 1000);
        // Slow to begin, then rushing to white.
        gl.uniform1f(uniform("uProgress"), t * t * (1.6 - 0.6 * t));
        draw();
      }
      // The white veil comes up at the very end, or alone without WebGL.
      veil = shader ? Math.max(0, (t - 0.9) / 0.1) : t;
    });
    shader?.dispose();
    if (id !== run) return;
    veil = 1;
    burning = false;
  };

  /** Fades the white away over the page. */
  export const reveal = async () => {
    const id = run;
    if (!active) return;
    const start = performance.now();
    await Promise.all([wait(WHITE), settled(SETTLE)]);
    await smoothFrames(Math.max(0, SETTLE - (performance.now() - start)));
    if (id !== run) return;
    await animate(FADE, (t) => {
      if (id === run) veil = 1 - t * t * (3 - 2 * t);
    });
    if (id !== run) return;
    active = false;
  };
</script>

{#if active}
  <div class="fixed inset-0 z-[1000]" aria-hidden="true">
    {#if burning}
      <canvas bind:this={canvas} class="absolute inset-0 size-full"></canvas>
    {/if}
    <div
      class="absolute inset-0"
      style:opacity={veil}
      style:background-color="rgb(255 252 245)"
    ></div>
  </div>
{/if}
