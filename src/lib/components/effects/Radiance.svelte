<!--
  @component
  A golden burst covers the page while day and night trade places. The
  glow fades directly into the new scene, slowly at first if the scenery
  is still loading. Without WebGL only the soft veil plays.
-->
<script lang="ts">
  import { tick } from "svelte";
  import { onFrame } from "./frame-clock.ts";
  import { createFullscreenShader } from "./gl.ts";
  import { settled } from "./settle.ts";
  import FRAGMENT from "./shaders/radiance.frag.glsl?raw";

  const BURST = 900;
  const FADE = 1000;
  const SETTLE = 750;
  const SCALE = 0.5;

  let canvas: HTMLCanvasElement | undefined = $state();
  let active = $state(false);
  let burning = $state(false);
  let opacity = $state(0);

  const smooth = (t: number) => t * t * (3 - 2 * t);

  // Drive both halves from displayed frames. If shader setup stalls the
  // GPU, advance by at most 40 ms when frames resume.
  const animate = (duration: number, draw: (t: number) => void, speed = () => 1) =>
    new Promise<void>((resolve) => {
      let last = performance.now();
      let elapsed = 0;
      const stop = onFrame((now) => {
        elapsed += Math.max(0, Math.min(40, now - last)) * speed();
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

    canvas.width = Math.max(1, Math.round(innerWidth * SCALE));
    canvas.height = Math.max(1, Math.round(innerHeight * SCALE));
    const shader = createFullscreenShader(canvas, FRAGMENT, {
      alpha: true,
      premultipliedAlpha: true,
    });
    if (shader) {
      const { gl, uniform } = shader;
      gl.uniform2f(uniform("uResolution"), canvas.width, canvas.height);
    }

    await animate(BURST, (t) => {
      if (shader) {
        const { gl, uniform, draw } = shader;
        gl.uniform1f(uniform("uTime"), (t * BURST) / 1000);
        gl.uniform1f(uniform("uProgress"), t);
        draw();
      }
      // Blend into the veil over the second half of the burst.
      opacity = smooth(shader ? Math.max(0, 2 * t - 1) : t);
    });
    burning = false;
    shader?.dispose();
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
        const ramp = Math.max(0, Math.min(1, (performance.now() - readyAt) / 180));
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
