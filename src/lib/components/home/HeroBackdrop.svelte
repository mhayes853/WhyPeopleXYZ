<!--
  @component
  The full-width backdrop behind the top of the home page: a burst of golden
  light with slowly turning rays, violet nebula haze and a field of sparks
  streaming out of it.

  The burst is centered on the element marked `data-burst-origin` (the
  portrait), measured on mount and whenever the layout changes.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import EmberField from "../effects/EmberField.svelte";

  let backdrop: HTMLDivElement;
  // Server-rendered fallbacks, replaced once the portrait is measured.
  let originX = $state(0.7);
  let originY = $state(360);

  onMount(() => {
    const target = document.querySelector<HTMLElement>("[data-burst-origin]");
    if (!target) return;

    const measure = () => {
      const outer = backdrop.getBoundingClientRect();
      const inner = target.getBoundingClientRect();
      originX = inner.left - outer.left + inner.width / 2;
      originY = inner.top - outer.top + inner.height * 0.42;
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.documentElement);
    observer.observe(target);
    return () => observer.disconnect();
  });

  const bx = $derived(originX <= 1 ? `${originX * 100}%` : `${originX}px`);
  const by = $derived(`${originY}px`);
</script>

<div
  bind:this={backdrop}
  class="backdrop pointer-events-none absolute top-0 left-1/2 z-0 h-[62rem] w-screen -translate-x-1/2 overflow-hidden max-[860px]:h-[74rem]"
  style:--bx={bx}
  style:--by={by}
  aria-hidden="true"
>
  <div class="layer haze"></div>
  <div class="layer clouds"></div>
  <div class="nebula nebula-a"></div>
  <div class="nebula nebula-b"></div>
  <div class="nebula nebula-c"></div>
  <div class="rays rays-a"></div>
  <div class="rays rays-b"></div>
  <div class="layer core"></div>
  <EmberField class="absolute inset-0 size-full" {originX} {originY} />
</div>

<style>
  .backdrop {
    /* Fade the whole effect out before the content below. */
    mask-image: linear-gradient(180deg, #000 0%, #000 55%, transparent 100%);
  }

  .layer {
    position: absolute;
    inset: 0;
  }

  .haze {
    background:
      radial-gradient(
        70rem 46rem at var(--bx) var(--by),
        rgb(255 150 50 / 0.22),
        rgb(150 70 20 / 0.12) 45%,
        transparent 75%
      ),
      radial-gradient(
        120% 80% at 50% 0%,
        rgb(60 30 14 / 0.6),
        transparent 70%
      );
  }

  /* Smoky, fractal clouds lit by the burst. */
  .clouds {
    opacity: 0.55;
    mix-blend-mode: screen;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='900' height='900'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.0035 0.006' numOctaves='5' seed='7'/%3E%3CfeColorMatrix values='0 0 0 0 0.85 0 0 0 0 0.45 0 0 0 0 0.16 0 0 0 1.6 -0.72'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    background-size: 900px 900px;
    mask-image: radial-gradient(
      58rem 40rem at var(--bx) var(--by),
      #000 10%,
      transparent 80%
    );
  }

  .nebula {
    position: absolute;
    border-radius: 50%;
    filter: blur(70px);
    will-change: transform;
    animation: drift 26s ease-in-out infinite alternate;
  }

  .nebula-a {
    width: 46rem;
    height: 20rem;
    left: calc(var(--bx) - 44rem);
    top: calc(var(--by) - 4rem);
    background: radial-gradient(closest-side, rgb(124 58 237 / 0.42), transparent);
    transform: rotate(-18deg);
  }

  .nebula-b {
    width: 34rem;
    height: 16rem;
    left: calc(var(--bx) + 4rem);
    top: calc(var(--by) - 16rem);
    background: radial-gradient(closest-side, rgb(147 51 234 / 0.32), transparent);
    animation-duration: 32s;
    animation-delay: -8s;
  }

  .nebula-c {
    width: 40rem;
    height: 18rem;
    left: calc(var(--bx) - 10rem);
    top: calc(var(--by) + 10rem);
    background: radial-gradient(closest-side, rgb(255 110 40 / 0.22), transparent);
    animation-duration: 38s;
    animation-delay: -14s;
  }

  @keyframes drift {
    from {
      translate: -2rem 0.5rem;
      scale: 1;
    }
    to {
      translate: 2.5rem -1.5rem;
      scale: 1.12;
    }
  }

  /* Thin shafts of light radiating from the burst. */
  .rays {
    position: absolute;
    left: var(--bx);
    top: var(--by);
    width: 150rem;
    height: 150rem;
    margin: -75rem 0 0 -75rem;
    border-radius: 50%;
    mask-image: radial-gradient(circle, #000 0%, rgb(0 0 0 / 0.6) 12%, transparent 42%);
    mix-blend-mode: screen;
    will-change: transform;
  }

  .rays-a {
    background: repeating-conic-gradient(
      from 0deg,
      rgb(255 214 140 / 0) 0deg 5.2deg,
      rgb(255 214 140 / 0.12) 5.8deg,
      rgb(255 214 140 / 0) 6.6deg 9.5deg,
      rgb(255 170 80 / 0.08) 10.4deg,
      rgb(255 214 140 / 0) 11.2deg 13deg
    );
    animation: spin 150s linear infinite;
  }

  .rays-b {
    background: repeating-conic-gradient(
      from 7deg,
      rgb(255 236 200 / 0) 0deg 14deg,
      rgb(255 236 200 / 0.1) 15deg,
      rgb(255 236 200 / 0) 16.4deg 23deg
    );
    animation: spin 230s linear infinite reverse;
  }

  @keyframes spin {
    to {
      rotate: 360deg;
    }
  }

  /* The blinding center of the burst. */
  .core {
    background: radial-gradient(
      circle at var(--bx) var(--by),
      rgb(255 250 230 / 0.75) 0,
      rgb(255 226 150 / 0.5) 3rem,
      rgb(255 176 70 / 0.28) 9rem,
      rgb(255 120 40 / 0.12) 18rem,
      transparent 32rem
    );
    mix-blend-mode: screen;
    animation: bloom 2.4s cubic-bezier(0.2, 0.7, 0.1, 1) both;
  }

  @keyframes bloom {
    from {
      opacity: 0;
      filter: brightness(2.2);
    }
    to {
      opacity: 1;
      filter: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .nebula,
    .rays,
    .core {
      animation: none;
    }
  }
</style>
