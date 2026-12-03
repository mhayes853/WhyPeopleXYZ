<!--
  @component
  The portrait at the top of the home page, ringed by a slowly turning halo
  of golden circles, with the crystal logo resting on its corner.
-->
<script lang="ts">
  // Resized from a 1500x2000 photo for 2x and 3x screens; it's displayed in
  // a box up to 340px wide.
  import portrait680Avif from "../../assets/portrait-680.avif";
  import portrait1020Avif from "../../assets/portrait-1020.avif";
  import portrait1020Jpg from "../../assets/portrait-1020.jpg";
  import CrystalLogo from "../CrystalLogo.svelte";

  // Tick marks around the outer ring, every 6 degrees with longer ones every 30.
  const ticks = Array.from({ length: 60 }, (_, i) => i * 6);
  const orbs = [45, 135, 225, 315];
</script>

<div
  class="relative mx-auto w-[min(100%,21.25rem)] max-[720px]:w-[min(78%,18rem)]"
  data-burst-origin
>
  <svg
    class="halo pointer-events-none absolute top-[42%] left-1/2 z-0 w-[158%] -translate-x-1/2 -translate-y-1/2 overflow-visible max-[720px]:w-[140%]"
    viewBox="-100 -100 200 200"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="halo-gold" x1="0" y1="-1" x2="0" y2="1">
        <stop offset="0" stop-color="#fff1c9" />
        <stop offset="0.5" stop-color="#ffc062" />
        <stop offset="1" stop-color="#ff8a3a" />
      </linearGradient>
    </defs>
    <g class="ring ring-outer" fill="none" stroke="url(#halo-gold)">
      <!-- Keeps the bounding box centered on the origin, so the ring spins in place. -->
      <circle r="92" stroke="none" />
      <circle r="92" stroke-width="0.25" opacity="0.55" />
      {#each ticks as angle (angle)}
        <line
          y1={angle % 30 === 0 ? -86.5 : -89}
          y2="-92"
          stroke-width={angle % 30 === 0 ? 0.5 : 0.25}
          opacity={angle % 30 === 0 ? 0.8 : 0.45}
          transform="rotate({angle})"
        />
      {/each}
    </g>
    <g class="ring ring-middle" fill="none" stroke="url(#halo-gold)">
      <!-- Keeps the bounding box centered on the origin, so the ring spins in place. -->
      <circle r="92" stroke="none" />
      <circle r="78" stroke-width="0.35" stroke-dasharray="0.6 2.4" opacity="0.7" />
      <circle r="72" stroke-width="0.2" opacity="0.4" />
      {#each orbs as angle (angle)}
        <g transform="rotate({angle}) translate(0 -72)">
          <circle r="3.2" stroke-width="0.35" opacity="0.85" />
          <circle r="1.3" fill="#ffe2a6" stroke="none" opacity="0.9" />
        </g>
      {/each}
    </g>
    <g class="ring ring-inner" fill="none" stroke="url(#halo-gold)">
      <!-- Keeps the bounding box centered on the origin, so the ring spins in place. -->
      <circle r="92" stroke="none" />
      <path
        d="M 0 -62 A 62 62 0 0 1 53.7 31 M -53.7 31 A 62 62 0 0 1 -20 -58.7"
        stroke-width="0.45"
        opacity="0.75"
      />
      <circle r="58" stroke-width="0.18" opacity="0.35" />
    </g>
  </svg>

  <div
    class="portrait relative z-2 rotate-3 overflow-hidden rounded-[1.75rem] bg-surface"
  >
    <picture class="block aspect-[3/4] w-full">
      <source
        type="image/avif"
        srcset="{portrait680Avif} 680w, {portrait1020Avif} 1020w"
        sizes="(max-width: 720px) 78vw, 340px"
      />
      <img
        class="block size-full object-cover"
        src={portrait1020Jpg}
        width="1020"
        height="1360"
        alt="Matthew Hayes in a black cloak, standing beside a weathered summit marker on a mountaintop under a blue sky"
        fetchpriority="high"
      />
    </picture>
    <div
      class="pointer-events-none absolute inset-0 rounded-[inherit] bg-[linear-gradient(160deg,rgb(255_220_150/0.18),transparent_35%,transparent_70%,rgb(255_120_40/0.2))] mix-blend-screen"
    ></div>
  </div>

  <div
    class="absolute -bottom-6 -left-7 z-3 -rotate-8 max-[720px]:-bottom-5 max-[720px]:-left-5"
    aria-hidden="true"
  >
    <CrystalLogo
      class="h-auto w-[4.75rem] drop-shadow-[0_0_1.75rem_rgba(255,47,79,0.75)] max-[720px]:w-[3.75rem]"
    />
  </div>
</div>

<style>
  .portrait {
    box-shadow:
      0 0 0 1px rgb(255 214 150 / 0.35),
      0 0 40px rgb(255 170 60 / 0.35),
      0 0 120px rgb(255 120 40 / 0.25),
      0 40px 80px -30px rgb(0 0 0 / 0.9);
  }

  .halo {
    filter: drop-shadow(0 0 4px rgb(255 190 90 / 0.6));
    animation: halo-in 1.6s cubic-bezier(0.2, 0.7, 0.1, 1) 0.2s both;
  }

  .ring {
    transform-box: fill-box;
    transform-origin: center;
  }

  .ring-outer {
    animation: spin 120s linear infinite;
  }

  .ring-middle {
    animation: spin 80s linear infinite reverse;
  }

  .ring-inner {
    animation: spin 45s linear infinite;
  }

  @keyframes spin {
    to {
      rotate: 360deg;
    }
  }

  @keyframes halo-in {
    from {
      opacity: 0;
      scale: 0.85;
    }
    to {
      opacity: 1;
      scale: 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .halo,
    .ring {
      animation: none;
    }
  }
</style>
