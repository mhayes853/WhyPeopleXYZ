<!--
  @component
  The full-width deep-space backdrop behind the top of the home page:
  drifting violet and blue nebulae, a flare of starlight breaking from behind
  the portrait, and a pair of distant planets.

  The flare is anchored to the element marked `data-burst-origin` (the
  portrait), measured on mount and whenever the layout changes.
-->
<script lang="ts">
  import { onMount } from "svelte";

  let backdrop: HTMLDivElement;
  // Server-rendered fallbacks, replaced once the portrait is measured.
  let flareX = $state("82%");
  let flareY = $state("150px");

  onMount(() => {
    const target = document.querySelector<HTMLElement>("[data-burst-origin]");
    if (!target) return;

    const measure = () => {
      const outer = backdrop.getBoundingClientRect();
      const inner = target.getBoundingClientRect();
      // Breaking out just past the portrait's top-right corner.
      flareX = `${inner.right - outer.left - inner.width * 0.02}px`;
      flareY = `${inner.top - outer.top + inner.height * 0.03}px`;
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.documentElement);
    observer.observe(target);
    return () => observer.disconnect();
  });
</script>

<div
  bind:this={backdrop}
  class="backdrop pointer-events-none absolute top-0 left-1/2 z-0 h-[60rem] w-screen -translate-x-1/2 overflow-hidden max-[860px]:h-[72rem]"
  style:--fx={flareX}
  style:--fy={flareY}
  aria-hidden="true"
>
  <div class="nebula-field"></div>
  <div class="cloud cloud-violet"></div>
  <div class="cloud cloud-blue"></div>
  <div class="cloud cloud-magenta"></div>
  <div class="cloud cloud-teal"></div>
  <div class="dust"></div>

  <!-- A distant ringed giant, lit from the flare's side. -->
  <svg class="planet giant" viewBox="-160 -100 320 200">
    <defs>
      <linearGradient id="giant-bands" x1="0" y1="-1" x2="0.15" y2="1">
        <stop offset="0" stop-color="#d9c3a0" />
        <stop offset="0.18" stop-color="#b8966c" />
        <stop offset="0.26" stop-color="#e3d2b2" />
        <stop offset="0.38" stop-color="#a98559" />
        <stop offset="0.47" stop-color="#d5bf98" />
        <stop offset="0.6" stop-color="#c2a27a" />
        <stop offset="0.72" stop-color="#e0cdab" />
        <stop offset="0.85" stop-color="#9d7a52" />
        <stop offset="1" stop-color="#c8ab83" />
      </linearGradient>
      <radialGradient id="giant-shade" cx="0.72" cy="0.3" r="0.95">
        <stop offset="0" stop-color="#fff6e0" stop-opacity="0.35" />
        <stop offset="0.4" stop-color="#000" stop-opacity="0" />
        <stop offset="0.78" stop-color="#02030a" stop-opacity="0.85" />
        <stop offset="1" stop-color="#02030a" stop-opacity="0.97" />
      </radialGradient>
      <radialGradient id="ring-fill" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0.6" stop-color="#e8d6b4" stop-opacity="0" />
        <stop offset="0.66" stop-color="#e8d6b4" stop-opacity="0.55" />
        <stop offset="0.74" stop-color="#cdb48c" stop-opacity="0.25" />
        <stop offset="0.78" stop-color="#e8d6b4" stop-opacity="0.5" />
        <stop offset="0.9" stop-color="#b89c74" stop-opacity="0.18" />
        <stop offset="1" stop-color="#b89c74" stop-opacity="0" />
      </radialGradient>
      <clipPath id="ring-front">
        <rect x="-160" y="0" width="320" height="100" />
      </clipPath>
    </defs>
    <g transform="rotate(-16)">
      <ellipse rx="150" ry="34" fill="url(#ring-fill)" />
      <circle r="58" fill="url(#giant-bands)" />
      <circle r="58" fill="url(#giant-shade)" />
      <ellipse rx="150" ry="34" fill="url(#ring-fill)" clip-path="url(#ring-front)" />
    </g>
  </svg>

  <!-- A small rust-red world. -->
  <svg class="planet red" viewBox="-50 -50 100 100">
    <defs>
      <radialGradient id="red-surface" cx="0.35" cy="0.38" r="0.7">
        <stop offset="0" stop-color="#f0a07a" />
        <stop offset="0.45" stop-color="#c25a38" />
        <stop offset="1" stop-color="#5a1d10" />
      </radialGradient>
      <radialGradient id="red-shade" cx="0.25" cy="0.3" r="0.9">
        <stop offset="0.45" stop-color="#000" stop-opacity="0" />
        <stop offset="1" stop-color="#02030a" stop-opacity="0.9" />
      </radialGradient>
    </defs>
    <circle r="46" fill="url(#red-surface)" />
    <circle r="46" fill="url(#red-shade)" />
  </svg>

  <!-- The flare: a blinding point of starlight with long diffraction spikes. -->
  <div class="flare">
    <div class="flare-bloom"></div>
    <div class="flare-spike flare-spike-h"></div>
    <div class="flare-spike flare-spike-v"></div>
    <div class="flare-spike flare-spike-d1"></div>
    <div class="flare-spike flare-spike-d2"></div>
    <div class="flare-ring"></div>
    <div class="flare-core"></div>
  </div>
</div>

<style>
  .backdrop {
    /* Fade the whole effect out before the content below. */
    mask-image: linear-gradient(180deg, #000 0%, #000 50%, transparent 100%);
  }

  .nebula-field {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(
        60rem 34rem at var(--fx) var(--fy),
        rgb(90 70 200 / 0.28),
        rgb(40 30 110 / 0.14) 45%,
        transparent 75%
      ),
      radial-gradient(
        50rem 30rem at 10% 30%,
        rgb(30 70 160 / 0.22),
        transparent 70%
      );
  }

  .cloud {
    position: absolute;
    border-radius: 50%;
    filter: blur(60px);
    mix-blend-mode: screen;
    will-change: transform;
    animation: drift 34s ease-in-out infinite alternate;
  }

  .cloud-violet {
    width: 52rem;
    height: 22rem;
    left: calc(var(--fx) - 40rem);
    top: calc(var(--fy) + 4rem);
    background: radial-gradient(closest-side, rgb(124 82 255 / 0.42), transparent);
    rotate: -14deg;
  }

  .cloud-blue {
    width: 40rem;
    height: 18rem;
    left: -8rem;
    top: 6rem;
    background: radial-gradient(closest-side, rgb(50 110 230 / 0.34), transparent);
    rotate: 10deg;
    animation-duration: 42s;
    animation-delay: -12s;
  }

  .cloud-magenta {
    width: 34rem;
    height: 16rem;
    left: calc(var(--fx) - 6rem);
    top: calc(var(--fy) - 12rem);
    background: radial-gradient(closest-side, rgb(200 80 220 / 0.26), transparent);
    rotate: 22deg;
    animation-duration: 38s;
    animation-delay: -20s;
  }

  .cloud-teal {
    width: 30rem;
    height: 14rem;
    left: calc(var(--fx) - 22rem);
    top: calc(var(--fy) + 22rem);
    background: radial-gradient(closest-side, rgb(40 190 220 / 0.2), transparent);
    animation-duration: 46s;
    animation-delay: -6s;
  }

  @keyframes drift {
    from {
      translate: -2.5rem 0.5rem;
      scale: 1;
    }
    to {
      translate: 3rem -1.5rem;
      scale: 1.12;
    }
  }

  /* Fine filaments of interstellar dust through the nebula. */
  .dust {
    position: absolute;
    inset: 0;
    opacity: 0.5;
    mix-blend-mode: screen;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1000' height='1000'%3E%3Cfilter id='n' x='0' y='0' width='100%25' height='100%25'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.0028 0.0055' numOctaves='5' seed='11'/%3E%3CfeColorMatrix values='0 0 0 0 0.42 0 0 0 0 0.36 0 0 0 0 0.95 0 0 0 1.7 -0.78'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    /* One stretched tile: fractal noise doesn't repeat seamlessly. */
    background-size: cover;
    background-repeat: no-repeat;
    background-position: center;
    mask-image: radial-gradient(
      64rem 40rem at var(--fx) var(--fy),
      #000 15%,
      transparent 80%
    );
  }

  .planet {
    position: absolute;
    overflow: visible;
  }

  /* The giant sits in the left margin, its center just past the content
     column, so its rings never cross the text. */
  .giant {
    width: 26rem;
    left: calc(50% - 46rem - 13rem);
    top: 26rem;
    opacity: 0.9;
    filter: drop-shadow(0 0 30px rgb(120 140 255 / 0.12));
  }

  .red {
    width: 2.6rem;
    right: max(3%, calc(50% - 41rem));
    top: 31rem;
    filter: drop-shadow(0 0 10px rgb(255 120 80 / 0.25));
  }

  @media (max-width: 860px) {
    .giant {
      width: 15rem;
      left: -9.5rem;
      top: 3.5rem;
      opacity: 0.6;
    }

    .red {
      width: 1.8rem;
      top: 27rem;
      right: 5%;
    }
  }

  .flare {
    position: absolute;
    left: var(--fx);
    top: var(--fy);
    width: 0;
    height: 0;
    z-index: 1;
  }

  .flare > div {
    position: absolute;
    left: 0;
    top: 0;
    translate: -50% -50%;
    mix-blend-mode: screen;
  }

  .flare-bloom {
    width: 44rem;
    height: 44rem;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      rgb(255 244 214 / 0.55) 0,
      rgb(255 214 140 / 0.3) 4%,
      rgb(170 150 255 / 0.16) 18%,
      rgb(90 80 220 / 0.08) 36%,
      transparent 60%
    );
    animation: breathe 7s ease-in-out infinite;
  }

  .flare-core {
    width: 3.5rem;
    height: 3.5rem;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      #fff 0,
      #fff 18%,
      rgb(255 236 190 / 0.9) 32%,
      rgb(255 210 130 / 0.35) 60%,
      transparent 72%
    );
    filter: blur(1px);
    animation: flicker 4.5s ease-in-out infinite;
  }

  .flare-spike {
    border-radius: 50%;
    background: radial-gradient(
      closest-side,
      rgb(255 255 255 / 0.95),
      rgb(255 230 180 / 0.5) 18%,
      rgb(200 190 255 / 0.12) 60%,
      transparent
    );
    animation: breathe 7s ease-in-out infinite;
  }

  .flare-spike-h {
    width: 64rem;
    height: 0.4rem;
  }

  .flare-spike-v {
    width: 0.35rem;
    height: 34rem;
  }

  .flare-spike-d1,
  .flare-spike-d2 {
    width: 14rem;
    height: 0.2rem;
    opacity: 0.6;
  }

  .flare-spike-d1 {
    rotate: 45deg;
  }

  .flare-spike-d2 {
    rotate: -45deg;
  }

  /* A faint lens halo around the flare. */
  .flare-ring {
    width: 12rem;
    height: 12rem;
    border-radius: 50%;
    border: 1px solid rgb(200 190 255 / 0.12);
    box-shadow:
      0 0 24px rgb(160 150 255 / 0.12),
      inset 0 0 24px rgb(160 150 255 / 0.1);
  }

  @keyframes breathe {
    0%,
    100% {
      opacity: 0.85;
      scale: 1;
    }
    50% {
      opacity: 1;
      scale: 1.06;
    }
  }

  @keyframes flicker {
    0%,
    100% {
      opacity: 0.92;
    }
    45% {
      opacity: 1;
    }
    55% {
      opacity: 0.8;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .cloud,
    .flare > div {
      animation: none;
    }
  }
</style>
