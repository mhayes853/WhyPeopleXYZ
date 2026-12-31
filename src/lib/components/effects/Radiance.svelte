<script lang="ts">
  import { tick } from "svelte";
  import { EVERY_FRAME, onFrame } from "./frame-clock.ts";
  import { fit } from "./canvas.ts";
  import { Stage, type Shader } from "./stage.ts";
  import { settled } from "./settle.ts";
  import FRAGMENT from "./shaders/radiance.frag.glsl?raw";
  import { clamp, smooth } from "#lib/math.ts";

  const BURST_MS = 900;
  const FADE_MS = 1000;
  const SETTLE_TIMEOUT_MS = 750;
  const LONGEST_STEP_MS = 40;
  const PIXEL_RATIO = 0.5;

  let canvas: HTMLCanvasElement | undefined = $state();
  let active = $state(false);
  let burning = $state(false);
  let opacity = $state(0);

  // Driven by displayed frames, so that if shader setup stalls the GPU the
  // animation resumes where it was instead of skipping ahead.
  const animate = (duration: number, draw: (t: number) => void, speed = () => 1) =>
    new Promise<void>((resolve) => {
      let last = performance.now();
      let elapsed = 0;
      const stop = onFrame((now) => {
        elapsed += clamp(now - last, 0, LONGEST_STEP_MS) * speed();
        last = now;
        const t = Math.min(1, elapsed / duration);
        draw(t);
        if (t === 1) {
          stop();
          resolve();
        }
      }, EVERY_FRAME);
    });

  export const coverScene = async () => {
    active = true;
    burning = true;
    opacity = 0;
    await tick();
    if (!canvas) return;

    fit(canvas, innerWidth * PIXEL_RATIO, innerHeight * PIXEL_RATIO);
    const stage = Stage.openSync(canvas, { alpha: true, premultipliedAlpha: true });
    let burst: Shader | undefined;
    try {
      burst = stage?.shader(FRAGMENT);
    } catch (error) {
      // The veil still covers the change by itself.
      console.warn(error);
    }

    await animate(BURST_MS, (t) => {
      burst?.set({ uTime: (t * BURST_MS) / 1000, uProgress: t });
      burst?.draw();
      const secondHalf = Math.max(0, 2 * t - 1);
      opacity = smooth(burst ? secondHalf : t);
    });
    burning = false;
    stage?.dispose();
  };

  // A slow or missing effect can't hold the veil, so it starts lifting at once,
  // and only speeds up when the new scenery is ready.
  export const revealScene = async () => {
    let readyAt = Infinity;
    void settled(SETTLE_TIMEOUT_MS).then(() => {
      readyAt = performance.now();
    });
    await animate(
      FADE_MS,
      (t) => (opacity = 1 - smooth(t)),
      () => {
        const ramp = clamp((performance.now() - readyAt) / 180);
        return 0.45 + 0.55 * smooth(ramp);
      },
    );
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
      style:opacity
      style:background="radial-gradient(ellipse, #fffefa, #fff5e6)"
    ></div>
  </div>
{/if}
