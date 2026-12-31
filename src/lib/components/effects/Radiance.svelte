<!--
  @component
  A golden burst covers the page while day and night trade places. The
  glow fades directly into the new scene, slowly at first if the scenery
  is still loading. Without WebGL only the soft veil plays.
-->
<script lang="ts">
  import { tick } from "svelte";
  import { onFrame } from "./frame-clock.ts";
  import { fit } from "./canvas.ts";
  import { openStage, type Shader } from "./stage.ts";
  import { settled } from "./settle.ts";
  import FRAGMENT from "./shaders/radiance.frag.glsl?raw";
  import { clamp, smooth } from "#lib/math.ts";

  const BURST = 900;
  const FADE = 1000;
  const SETTLE = 750;
  const SCALE = 0.5;

  let canvas: HTMLCanvasElement | undefined = $state();
  let active = $state(false);
  let burning = $state(false);
  let opacity = $state(0);

  // Drive both halves from displayed frames. If shader setup stalls the
  // GPU, advance by at most 40 ms when frames resume.
  const animate = (duration: number, draw: (t: number) => void, speed = () => 1) =>
    new Promise<void>((resolve) => {
      let last = performance.now();
      let elapsed = 0;
      const stop = onFrame((now) => {
        elapsed += clamp(now - last, 0, 40) * speed();
        last = now;
        const t = Math.min(1, elapsed / duration);
        draw(t);
        if (t === 1) {
          stop();
          resolve();
        }
      }, 0);
    });

  /** Cover the outgoing scene completely before switching themes. */
  export const cover = async () => {
    active = true;
    burning = true;
    opacity = 0;
    await tick();
    if (!canvas) return;

    fit(canvas, innerWidth * SCALE, innerHeight * SCALE);
    const opened = openStage(canvas, { alpha: true, premultipliedAlpha: true });
    let burst: Shader | undefined;
    try {
      burst = opened?.stage.shader(FRAGMENT);
    } catch (error) {
      // The veil still covers the change by itself.
      console.warn(error);
    }

    await animate(BURST, (t) => {
      burst?.set({ uTime: (t * BURST) / 1000, uProgress: t });
      burst?.draw();
      // Blend into the veil over the second half of the burst.
      opacity = smooth(burst ? Math.max(0, 2 * t - 1) : t);
    });
    burning = false;
    opened?.dispose();
  };

  /** Begin revealing immediately, easing up to full speed as the new
   * scenery becomes ready. A slow or missing effect can't hold the veil. */
  export const reveal = async () => {
    let readyAt = Infinity;
    void settled(SETTLE).then(() => {
      readyAt = performance.now();
    });
    await animate(
      FADE,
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
